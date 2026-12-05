import { createHmac } from 'node:crypto'
import { Failure } from './pipeline.ts'
import type { Identity } from './identity.ts'

export type Stage='rapport'|'prior'|'observation'|'analysis'|'scaffold'|'inference'|'feedback'|'reflection'
type Mentor='al-jurjani'|'al-jahiz'|'ibn-tabataba'
export type CheckpointStart={kind:'general'}|{kind:'majlis';mentor:Mentor;exercise:string;level:'foundation'|'advanced'}
export type Projection={stage:Stage|null;attempts:number;hints:number;complete:boolean}
export type CheckpointRef={id:string;epoch:string;revision:number}
export type Checkpoint=CheckpointRef & Projection & {kind:'general'|'majlis';mentor:Mentor|null;exercise:string|null;level:'foundation'|'advanced'|null;expiresAt:string}
export type Command=
  | {op:'list'|'sweep'}
  | ({op:'open'} & CheckpointStart)
  | ({op:'begin';request:string;digest:string} & CheckpointRef)
  | ({op:'commit';lease:string} & CheckpointRef & Projection)
  | ({op:'cancel';lease:string} & CheckpointRef)
  | ({op:'reset'|'delete'} & CheckpointRef)
type Query=(sql:string,values:readonly unknown[])=>Promise<{rows:readonly {result:unknown}[]}>
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const stages:readonly Stage[]=['rapport','prior','observation','analysis','scaffold','inference','feedback','reflection']
const mentors:readonly Mentor[]=['al-jurjani','al-jahiz','ibn-tabataba']
const versions={'al-jurjani':'qa-order-v1','al-jahiz':'qa-audience-v1','ibn-tabataba':'qa-image-v1'}
const record=(v:unknown):Record<string,unknown>=>{
  if(!v||typeof v!=='object'||Array.isArray(v))throw new Failure(503)
  return v as Record<string,unknown>
}
const isUuid=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v)
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=160
const validRef=(r:CheckpointRef)=>isUuid(r.id)&&isUuid(r.epoch)&&integer(r.revision)
function decode(value:unknown,actor:Identity):Checkpoint{
  const r=record(value)
  if(!isUuid(r.id)||!isUuid(r.epoch)||!integer(r.revision)||r.owner_id!==actor.subject||
      !integer(r.attempts)||!integer(r.hints_used)||r.attempts>r.revision||r.hints_used>r.revision||
      !['active','completed'].includes(String(r.lifecycle))||typeof r.expires_at!=='string'||!Number.isFinite(Date.parse(r.expires_at)))throw new Failure(503)
  const common={id:r.id,epoch:r.epoch,revision:r.revision,attempts:r.attempts,hints:r.hints_used,complete:r.lifecycle==='completed',expiresAt:r.expires_at}
  if(r.kind==='general'&&r.stage===null&&r.mentor===null&&r.exercise_version===null&&r.level===null&&r.attempts===0&&r.hints_used===0)
    return {...common,kind:'general',stage:null,mentor:null,exercise:null,level:null}
  if(r.kind==='majlis'&&mentors.includes(r.mentor as Mentor)&&stages.includes(r.stage as Stage)&&
     r.exercise_version===versions[r.mentor as Mentor]&&(r.level==='foundation'||r.level==='advanced'))
    return {...common,kind:'majlis',stage:r.stage as Stage,mentor:r.mentor as Mentor,exercise:r.exercise_version as string,level:r.level}
  throw new Failure(503)
}
export function checkpointRef(c:CheckpointRef):CheckpointRef{return {id:c.id,epoch:c.epoch,revision:c.revision}}

/** Narrow parameterized transport; no connection credentials, arbitrary SQL or browser role. */
export function createCheckpointRepository(query:Query,fingerprintKey:Uint8Array,clock:()=>number=Date.now){
  if(fingerprintKey.byteLength!==32)throw Error('A dedicated 32-byte checkpoint fingerprint key is required')
  const key=Buffer.from(fingerprintKey)
  async function execute(actor:Identity,command:Command):Promise<unknown>{
    if(!isUuid(actor.subject)||!isUuid(actor.sessionId)||!Number.isSafeInteger(actor.expiresAt)||actor.expiresAt<=clock())throw new Failure(403)
    if('id' in command&&!validRef(command))throw new Failure(409)
    try{
      const reply=await query('select jalees_private.runtime_checkpoint($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb) as result',
        [actor.subject,actor.sessionId,new Date(actor.expiresAt).toISOString(),JSON.stringify(command)])
      if(reply.rows.length!==1)throw new Failure(503)
      return reply.rows[0].result
    }catch(e){
      const code=e&&typeof e==='object'&&'code' in e?e.code:undefined
      throw new Failure(code==='42501'?403:code==='40001'?409:code==='54000'?429:code==='22023'?400:503)
    }
  }
  function fingerprint(ref:CheckpointRef,payload:readonly unknown[]){
    return createHmac('sha256',key).update(JSON.stringify([checkpointRef(ref),payload])).digest('hex')
  }
  async function open(actor:Identity,start:CheckpointStart){
    const c=decode(await execute(actor,{op:'open',...start}),actor)
    if(c.revision!==0||c.kind!==start.kind||(start.kind==='majlis'&&(c.mentor!==start.mentor||c.exercise!==start.exercise||c.level!==start.level||c.stage!=='rapport')))throw new Failure(503)
    return c
  }
  async function list(actor:Identity){
    const rows=await execute(actor,{op:'list'})
    if(!Array.isArray(rows)||rows.length>16)throw new Failure(503)
    return rows.map(row=>decode(row,actor))
  }
  async function begin(actor:Identity,ref:CheckpointRef,request:string,payload:readonly unknown[]){
    if(!/^[A-Za-z0-9_-]{1,80}$/.test(request))throw new Failure(400)
    const r=record(await execute(actor,{op:'begin',...checkpointRef(ref),request,digest:fingerprint(ref,payload)}))
    if(r.kind==='acquired'&&isUuid(r.lease))return {kind:'acquired' as const,lease:r.lease}
    if(r.kind==='replay'&&r.revision===ref.revision+1)return {kind:'replay' as const,revision:r.revision}
    throw new Failure(503)
  }
  async function commit(actor:Identity,ref:CheckpointRef,lease:string,projection:Projection){
    if(!isUuid(lease)||!integer(projection.attempts)||!integer(projection.hints)||
       !(projection.stage===null||stages.includes(projection.stage))||typeof projection.complete!=='boolean')throw new Failure(400)
    const c=decode(await execute(actor,{op:'commit',...checkpointRef(ref),lease,...projection}),actor)
    if(c.id!==ref.id||c.epoch!==ref.epoch||c.revision!==ref.revision+1||c.stage!==projection.stage||
      c.attempts!==projection.attempts||c.hints!==projection.hints||c.complete!==projection.complete)throw new Failure(503)
    return c
  }
  async function cancel(actor:Identity,ref:CheckpointRef,lease:string){
    if(record(await execute(actor,{op:'cancel',...checkpointRef(ref),lease})).cancelled!==true)throw new Failure(503)
  }
  async function reset(actor:Identity,ref:CheckpointRef){
    const c=decode(await execute(actor,{op:'reset',...checkpointRef(ref)}),actor)
    if(c.id!==ref.id||c.epoch===ref.epoch||c.revision!==0||c.complete||c.attempts!==0||c.hints!==0)throw new Failure(503)
    return c
  }
  async function remove(actor:Identity,ref:CheckpointRef){
    if(record(await execute(actor,{op:'delete',...checkpointRef(ref)})).deleted!==true)throw new Failure(503)
  }
  async function sweep(actor:Identity){
    const r=record(await execute(actor,{op:'sweep'}))
    if(typeof r.deleted!=='number'||!Number.isSafeInteger(r.deleted)||r.deleted<0)throw new Failure(503)
    return r.deleted
  }
  return {open,list,begin,commit,cancel,reset,remove,sweep}
}
export type CheckpointRepository=ReturnType<typeof createCheckpointRepository>

/** Opening is not transactionally idempotent. An unknown acknowledgement must
 * never cause a second open for the same live scope. Explicit reset/relogin
 * starts a new scope; any already-created record remains visible in the archive. */
export async function guardedOpen(scope:{openUncertain?:boolean},repository:CheckpointRepository,actor:Identity,start:CheckpointStart){
  if(scope.openUncertain)throw new Failure(409)
  scope.openUncertain=true
  try{
    const checkpoint=await repository.open(actor,start)
    scope.openUncertain=false
    return checkpoint
  }catch(error){
    // Only a known rejection can be retried. A transport error or invalid
    // response may hide a successful commit. Never infer success by listing.
    if(error instanceof Failure&&[400,403,409,429].includes(error.status))scope.openUncertain=false
    throw error
  }
}

/** A commit receipt contains metadata, never the original answer. Replay only from a live engine
 * with the exact committed revision; after restart show saved progress, do not fabricate a transcript. */
export async function durableTurn<T>(options:{
  repository:CheckpointRepository;actor:Identity;checkpoint:Checkpoint;revision:number;request:string;payload:readonly unknown[];
  signal:AbortSignal;verify:()=>Promise<void>;liveRevision:()=>number;
  work:(persist:(p:Projection)=>Promise<void>)=>Promise<T>;replay:()=>Promise<T>;saved:(c:Checkpoint)=>void
}){
  const {repository,actor,checkpoint,revision,request,payload,signal,verify,liveRevision,work,replay,saved}=options
  signal.throwIfAborted()
  const ref={...checkpointRef(checkpoint),revision}
  const reservation=await repository.begin(actor,ref,request,payload)
  if(reservation.kind==='replay'){
    if(liveRevision()!==reservation.revision)throw new Failure(409)
    await verify();signal.throwIfAborted()
    return replay()
  }
  let committed=false
  try{
    signal.throwIfAborted()
    if(liveRevision()!==revision)throw new Failure(409)
    const result=await work(async projection=>{
      if(committed)throw new Failure(409)
      await verify();signal.throwIfAborted()
      let c:Checkpoint
      try{
        c=await repository.commit(actor,ref,reservation.lease,projection)
      }catch(error){
        // An acknowledgement can be lost after the database commits. Never
        // regenerate or accept revision alone: require the exact receipt and
        // matching stored projection while the original response is still in memory.
        if(!(error instanceof Failure)||error.status!==503||signal.aborted)throw error
        try{
          await verify();signal.throwIfAborted()
          const stored=(await repository.list(actor)).find(row=>row.id===ref.id)
          if(!stored||stored.epoch!==ref.epoch||stored.revision!==ref.revision+1||
             stored.stage!==projection.stage||stored.attempts!==projection.attempts||
             stored.hints!==projection.hints||stored.complete!==projection.complete)throw error
          // A matching epoch can only advance, never rewind. Thus this lookup
          // cannot reserve another lease at the old revision.
          const receipt=await repository.begin(actor,ref,request,payload)
          if(receipt.kind!=='replay'||receipt.revision!==stored.revision)throw error
          await verify();signal.throwIfAborted()
          c=stored
        }catch{throw error}
      }
      committed=true;saved(c)
    })
    if(!committed)throw new Failure(503)
    return result
  }finally{
    if(!committed)await repository.cancel(actor,ref,reservation.lease).catch(()=>{})
  }
}
