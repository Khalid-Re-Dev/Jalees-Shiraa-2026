import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { guidedSession, exercises } from './guided-majlis.ts'
import type { Mentor, Input } from './guided-majlis.ts'
import { Failure } from './pipeline.ts'

export function registerGuidedMajlis(app:FastifyInstance,authorize:(req:FastifyRequest)=>void,owner:string,epoch:()=>string){
  let session:ReturnType<typeof guidedSession>|undefined
  let parentEpoch=epoch()
  let generation=randomUUID()
  const prefix='/__jalees/majlis'
  const token={type:'string',minLength:1,maxLength:80}
  const revision={type:'integer',minimum:0}
  const body=(properties:Record<string,unknown>)=>({body:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}})
  function check(req:FastifyRequest,expected?:string){
    authorize(req)
    if(parentEpoch!==epoch()){session=undefined;parentEpoch=epoch();generation=randomUUID()}
    if(expected!==undefined && expected!==generation)throw new Failure(409)
  }
  app.get(prefix,async req=>{check(req);return {epoch:generation,objectives:Object.fromEntries(Object.entries(exercises).map(([mentor,e])=>[mentor,e.objective])),current:session?.snapshot()??null}})
  app.post<{Body:{epoch:string;mentor:Mentor;level?:'foundation'|'advanced'}}>(prefix+'/start',{schema:{body:{type:'object',additionalProperties:false,required:['epoch','mentor'],properties:{epoch:token,mentor:{enum:Object.keys(exercises)},level:{enum:['foundation','advanced']}}}}},async req=>{
    check(req,req.body.epoch)
    if(session)throw new Failure(409)
    session=guidedSession(owner,req.body.mentor,req.body.level)
    return session.snapshot()
  })
  app.post<{Body:Input & {epoch:string}}>(prefix+'/turn',{schema:body({epoch:token,session:token,revision,id:token,
    action:{enum:['ready','respond','hint']},text:{type:'string',maxLength:1000},evidence:{type:'string',maxLength:500}})},async(req,reply)=>{
    check(req,req.body.epoch)
    if(!session)throw new Failure(409)
    const controller=new AbortController()
    const cancel=()=>controller.abort(new Failure(408))
    reply.raw.once('close',cancel)
    try{return await session.turn(owner,req.body,controller.signal)}finally{reply.raw.off('close',cancel)}
  })
  app.post<{Body:{epoch:string;session:string;revision:number}}>(prefix+'/reset',{schema:body({epoch:token,session:token,revision})},async req=>{
    check(req,req.body.epoch)
    const current=session?.snapshot()
    if(session?.isBusy() || !current || current.session!==req.body.session || current.revision!==req.body.revision)throw new Failure(409)
    session=undefined
    generation=randomUUID()
    return {epoch:generation,current:null}
  })
}
