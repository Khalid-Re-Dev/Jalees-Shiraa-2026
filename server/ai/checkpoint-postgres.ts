import postgres from 'postgres'
import { createCheckpointRepository } from './checkpoint-repository.ts'

const role='jalees_checkpoint_executor'
const statement='select jalees_private.runtime_checkpoint($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb) as result'
type Config={host:string;username:string;password:string;key:Uint8Array;ca?:string}

/** Protected synthetic staging only. No public/browser variables or admin credentials. */
export function readCheckpointConfig(env:NodeJS.ProcessEnv,identityOrigin?:string):Config|undefined{
  const fail=()=>{throw Error('Invalid protected checkpoint configuration')}
  const names=['JALEES_CHECKPOINT_DB_URL','JALEES_CHECKPOINT_HMAC_KEY','JALEES_CHECKPOINT_CA_PEM']
  if(Object.keys(env).some(k=>k.startsWith('NEXT_PUBLIC_JALEES_CHECKPOINT_')))return fail()
  if(env.JALEES_CHECKPOINT_MODE===undefined || env.JALEES_CHECKPOINT_MODE==='off'){
    if(names.some(k=>env[k]!==undefined))return fail()
    return undefined
  }
  const ref=identityOrigin?.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1]
  const hmac=env.JALEES_CHECKPOINT_HMAC_KEY??''
  if(env.JALEES_CHECKPOINT_MODE!=='postgres-test' || env.JALEES_IDENTITY_MODE!=='supabase-test' ||
     env.JALEES_DEPLOYMENT_MODE!=='staging' || env.AI_PROVIDER!=='mock' || env.AI_LIVE!=='false' ||
     env.AI_ADULT_SYNTHETIC_TEST!=='true' || !ref || !/^[a-f0-9]{64}$/.test(hmac))return fail()
  try{
    const url=new URL(env.JALEES_CHECKPOINT_DB_URL??'')
    const username=decodeURIComponent(url.username),password=decodeURIComponent(url.password)
    const ca=env.JALEES_CHECKPOINT_CA_PEM
    if(!['postgres:','postgresql:'].includes(url.protocol)||!(/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname))||
      url.port!=='5432'||url.pathname!=='/postgres'||url.search||url.hash||username!==role+'.'+ref||
      password.length<32||password.length>256||/[\x00-\x1f\x7f]/.test(password)||
      (ca!==undefined&&(!ca.includes('-----BEGIN CERTIFICATE-----')||ca.length>32768)))return fail()
    return {host:url.hostname,username,password,key:Buffer.from(hmac,'hex'),ca}
  }catch{return fail()}
}

/** The repository supplies JSON text, not a JS object. Bind it as text so the
 * driver cannot serialize the already-encoded document as a JSON string.
 * PostgreSQL performs the single JSON parse. No user-controlled SQL. */
export function executeCheckpointCommand(tx:postgres.TransactionSql,owner:string,session:string,expiry:string,command:string){
  return tx<{result:unknown}[]>`select jalees_private.runtime_checkpoint(${owner}::uuid,${session}::uuid,${expiry}::timestamptz,${command}::text::jsonb) as result`
}

/** Session pooler (IPv4), certificate and hostname verification, bounded connections.
 * The only application query is a fixed parameterized private function call. */
export async function connectCheckpointRepository(config:Config){
  const sql=postgres({
    host:config.host,port:5432,database:'postgres',username:config.username,password:config.password,
    ssl:{rejectUnauthorized:true,servername:config.host,...(config.ca?{ca:config.ca}:{})},
    max:2,prepare:false,connect_timeout:5,idle_timeout:10,
    fetch_types:false,onnotice:()=>{}
  })
  let closing:Promise<void>|undefined
  const close=()=>closing??=(sql.end({timeout:2}))
  try{
    const check=await sql.begin(async tx=>{
      await tx`set local statement_timeout = '5s'`
      const rows=await tx<{role:string;allowed:boolean;direct_access:boolean;admin:boolean}[]>`
        select current_user::text as role,
          has_function_privilege(current_user,'jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb)','EXECUTE') as allowed,
          (has_table_privilege(current_user,'public.jalees_sessions','SELECT,INSERT,UPDATE,DELETE')
            or has_table_privilege(current_user,'jalees_private.turn_receipts','SELECT,INSERT,UPDATE,DELETE')
            or has_table_privilege(current_user,'jalees_private.turn_leases','SELECT,INSERT,UPDATE,DELETE')) as direct_access,
          (select rolsuper or rolcreaterole or rolcreatedb or rolbypassrls from pg_roles where rolname=current_user) as admin
      `
      return rows[0]
    })
    if(!check||check.role!==role||check.allowed!==true||check.direct_access!==false||check.admin!==false)throw Error('CHECKPOINT_DB_ROLE')
    const repository=createCheckpointRepository(async (query,values)=>{
      if(query!==statement||values.length!==4||values.some(v=>typeof v!=='string'))throw Error('Checkpoint query rejected')
      const [owner,session,expiry,command]=values as string[]
      return sql.begin(async tx=>{
        await tx`set local statement_timeout = '5s'`
        await tx`set local lock_timeout = '3s'`
        const rows=await executeCheckpointCommand(tx,owner,session,expiry,command)
        return {rows}
      })
    },config.key)
    return {repository,close}
  }catch(error){
    await close().catch(()=>{})
    const e=error as {code?:string;message?:string}|undefined
    // Only fixed diagnostic categories escape this boundary; never raw driver details.
    const code=e?.code??''
    const safe=e?.message==='CHECKPOINT_DB_ROLE'?'CHECKPOINT_DB_ROLE':
      ['28P01','28000'].includes(code)?'CHECKPOINT_DB_AUTH':
      ['CERT_HAS_EXPIRED','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','ERR_TLS_CERT_ALTNAME_INVALID'].includes(code)?'CHECKPOINT_DB_TLS':
      ['CONNECT_TIMEOUT','ETIMEDOUT','57014'].includes(code)?'CHECKPOINT_DB_TIMEOUT':'CHECKPOINT_DB_OTHER'
    throw Error(safe)
  }
}
