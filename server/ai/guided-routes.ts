import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { guidedSession, exercises } from './guided-majlis.ts'
import type { Mentor, Input } from './guided-majlis.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import { Failure } from './pipeline.ts'
import { durableTurn, guardedOpen } from './checkpoint-repository.ts'
import type { Checkpoint, CheckpointRepository } from './checkpoint-repository.ts'
import type { Identity } from './identity.ts'

type GuidedState={session?:ReturnType<typeof guidedSession>;parentEpoch:string;generation:string;checkpoint?:Checkpoint;busy?:boolean;openUncertain?:boolean}
export function makeGuidedState(epoch:string):GuidedState {
  return {parentEpoch:epoch,generation:randomUUID()}
}
type GuidedScope={owner:string;epoch:string;guided:GuidedState;signal?:AbortSignal;verifyDelivery?:()=>Promise<void>;persistence?:{repository:CheckpointRepository;actor:Identity;verify:()=>Promise<void>}}

/** Preserve the original single-operator local adapter. */
export function registerGuidedMajlis(app:FastifyInstance,authorize:(req:FastifyRequest)=>void,owner:string,epoch:()=>string){
  const guided=makeGuidedState(epoch())
  registerScopedGuidedMajlis(app,req=>{authorize(req);return {owner,epoch:epoch(),guided}})
}

export function registerScopedGuidedMajlis(app:FastifyInstance,resolveScope:(req:FastifyRequest)=>GuidedScope,syntheticAssessmentTransport?:CompletionTransport,inputGuard?:Parameters<typeof guidedSession>[4],profile:'standard'|'local-trial'='standard',liveBudget?:()=>{remaining:number;stopped:boolean},openEducation=false){
  const prefix='/__jalees/majlis'
  const token={type:'string',minLength:1,maxLength:80}
  const revision={type:'integer',minimum:0}
  const body=(properties:Record<string,unknown>)=>({body:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}})
  function check(req:FastifyRequest,expected?:string){
    const scope=resolveScope(req)
    const state=scope.guided
    if(state.parentEpoch!==scope.epoch){state.session=undefined;state.checkpoint=undefined;state.openUncertain=false;state.parentEpoch=scope.epoch;state.generation=randomUUID()}
    if(expected!==undefined && expected!==state.generation)throw new Failure(409)
    return scope
  }
  app.get(prefix,async req=>{const {guided}=check(req);return {epoch:guided.generation,objectives:Object.fromEntries(Object.entries(exercises).map(([mentor,e])=>[mentor,e.objective])),current:guided.session?.snapshot()??null,...(inputGuard&&!openEducation?{fixtureMode:true}:{}),...(openEducation?{openEducation:true}:{}),...(liveBudget?{liveBudget:liveBudget()}:{}),...(guided.openUncertain?{openUncertain:true}:{})}})
  app.post<{Body:{epoch:string;mentor:Mentor;level?:'foundation'|'advanced'}}>(prefix+'/start',{schema:{body:{type:'object',additionalProperties:false,required:['epoch','mentor'],properties:{epoch:token,mentor:{enum:Object.keys(exercises)},level:{enum:['foundation','advanced']}}}}},async req=>{
    const {guided,owner,persistence,signal}=check(req,req.body.epoch)
    if(guided.session || guided.busy || guided.openUncertain)throw new Failure(409)
    if(syntheticAssessmentTransport&&persistence)throw new Failure(403)
    if(inputGuard&&!openEducation&&req.body.level==='advanced')throw new Failure(403)
    const next=guidedSession(owner,req.body.mentor,req.body.level,syntheticAssessmentTransport,inputGuard,profile,openEducation)
    if(persistence){
      guided.busy=true
      try{
        const level=req.body.level??'foundation'
        await persistence.verify();signal?.throwIfAborted()
        const checkpoint=await guardedOpen(guided,persistence.repository,persistence.actor,{kind:'majlis',mentor:req.body.mentor,exercise:exercises[req.body.mentor].id+'-v1',level})
        // A known successful open must not be repeated if delivery auth fails.
        guided.openUncertain=true
        await persistence.verify();signal?.throwIfAborted()
        guided.checkpoint=checkpoint
        guided.session=next
        guided.openUncertain=false
      }finally{guided.busy=false}
    }else guided.session=next
    return next.snapshot()
  })
  app.post<{Body:Input & {epoch:string}}>(prefix+'/turn',{schema:body({epoch:token,session:token,revision,id:token,
    action:{enum:['ready','respond','hint']},text:{type:'string',maxLength:1000},evidence:{type:'string',maxLength:500}})},async(req,reply)=>{
    const {guided,owner,signal,verifyDelivery,persistence}=check(req,req.body.epoch)
    const session=guided.session
    if(!session || guided.busy)throw new Failure(409)
    const controller=new AbortController()
    const cancel=()=>controller.abort(new Failure(408))
    reply.raw.once('close',cancel)
    let ownsBusy=false
    try{
      const combined=signal?AbortSignal.any([signal,controller.signal]):controller.signal
      let result
      if(persistence){
        if(!guided.checkpoint || req.body.session!==session.snapshot().session)throw new Failure(409)
        guided.busy=true;ownsBusy=true
        result=await durableTurn({repository:persistence.repository,actor:persistence.actor,checkpoint:guided.checkpoint,
            revision:req.body.revision,request:req.body.id,payload:[req.body.action,req.body.text,req.body.evidence],
            signal:combined,verify:persistence.verify,liveRevision:()=>session.snapshot().revision,
            work:persist=>session.turn(owner,req.body,combined,persist),
            replay:()=>session.turn(owner,req.body,combined),saved:c=>{guided.checkpoint=c}})
      }else result=await session.turn(owner,req.body,combined)
      if(verifyDelivery)await verifyDelivery()
      if(signal){
        const current=resolveScope(req)
        if(current.owner!==owner || current.guided!==guided || guided.session!==session || guided.generation!==req.body.epoch || current.signal?.aborted)throw new Failure(403)
      }
      return result
    }finally{if(ownsBusy)guided.busy=false;reply.raw.off('close',cancel)}
  })
  app.post<{Body:{epoch:string;session:string;revision:number}}>(prefix+'/reset',{schema:body({epoch:token,session:token,revision})},async req=>{
    const {guided}=check(req,req.body.epoch)
    const current=guided.session?.snapshot()
    if(guided.busy || guided.session?.isBusy() || !current || current.session!==req.body.session || current.revision!==req.body.revision)throw new Failure(409)
    // Reset the live conversation; retain its coarse archived checkpoint until explicit deletion or expiry.
    guided.session=undefined
    guided.checkpoint=undefined
    guided.generation=randomUUID()
    return {epoch:guided.generation,current:null}
  })
}
