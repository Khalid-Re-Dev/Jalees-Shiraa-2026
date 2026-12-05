import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { guidedSession, exercises } from './guided-majlis.ts'
import type { Mentor, Input } from './guided-majlis.ts'
import { Failure } from './pipeline.ts'

type GuidedState={session?:ReturnType<typeof guidedSession>;parentEpoch:string;generation:string}
export function makeGuidedState(epoch:string):GuidedState {
  return {parentEpoch:epoch,generation:randomUUID()}
}
type GuidedScope={owner:string;epoch:string;guided:GuidedState;signal?:AbortSignal;verifyDelivery?:()=>Promise<void>}

/** Preserve the original single-operator local adapter. */
export function registerGuidedMajlis(app:FastifyInstance,authorize:(req:FastifyRequest)=>void,owner:string,epoch:()=>string){
  const guided=makeGuidedState(epoch())
  registerScopedGuidedMajlis(app,req=>{authorize(req);return {owner,epoch:epoch(),guided}})
}

export function registerScopedGuidedMajlis(app:FastifyInstance,resolveScope:(req:FastifyRequest)=>GuidedScope){
  const prefix='/__jalees/majlis'
  const token={type:'string',minLength:1,maxLength:80}
  const revision={type:'integer',minimum:0}
  const body=(properties:Record<string,unknown>)=>({body:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}})
  function check(req:FastifyRequest,expected?:string){
    const scope=resolveScope(req)
    const state=scope.guided
    if(state.parentEpoch!==scope.epoch){state.session=undefined;state.parentEpoch=scope.epoch;state.generation=randomUUID()}
    if(expected!==undefined && expected!==state.generation)throw new Failure(409)
    return scope
  }
  app.get(prefix,async req=>{const {guided}=check(req);return {epoch:guided.generation,objectives:Object.fromEntries(Object.entries(exercises).map(([mentor,e])=>[mentor,e.objective])),current:guided.session?.snapshot()??null}})
  app.post<{Body:{epoch:string;mentor:Mentor;level?:'foundation'|'advanced'}}>(prefix+'/start',{schema:{body:{type:'object',additionalProperties:false,required:['epoch','mentor'],properties:{epoch:token,mentor:{enum:Object.keys(exercises)},level:{enum:['foundation','advanced']}}}}},async req=>{
    const {guided,owner}=check(req,req.body.epoch)
    if(guided.session)throw new Failure(409)
    guided.session=guidedSession(owner,req.body.mentor,req.body.level)
    return guided.session.snapshot()
  })
  app.post<{Body:Input & {epoch:string}}>(prefix+'/turn',{schema:body({epoch:token,session:token,revision,id:token,
    action:{enum:['ready','respond','hint']},text:{type:'string',maxLength:1000},evidence:{type:'string',maxLength:500}})},async(req,reply)=>{
    const {guided,owner,signal,verifyDelivery}=check(req,req.body.epoch)
    const session=guided.session
    if(!session)throw new Failure(409)
    const controller=new AbortController()
    const cancel=()=>controller.abort(new Failure(408))
    reply.raw.once('close',cancel)
    try{
      const result=await session.turn(owner,req.body,signal?AbortSignal.any([signal,controller.signal]):controller.signal)
      if(verifyDelivery)await verifyDelivery()
      if(signal){
        const current=resolveScope(req)
        if(current.owner!==owner || current.guided!==guided || current.signal?.aborted)throw new Failure(403)
      }
      return result
    }finally{reply.raw.off('close',cancel)}
  })
  app.post<{Body:{epoch:string;session:string;revision:number}}>(prefix+'/reset',{schema:body({epoch:token,session:token,revision})},async req=>{
    const {guided}=check(req,req.body.epoch)
    const current=guided.session?.snapshot()
    if(guided.session?.isBusy() || !current || current.session!==req.body.session || current.revision!==req.body.revision)throw new Failure(409)
    guided.session=undefined
    guided.generation=randomUUID()
    return {epoch:guided.generation,current:null}
  })
}
