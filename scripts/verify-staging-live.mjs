import { randomUUID } from 'node:crypto'
const origin='https://jalees-shiraa-2026-staging.onrender.com'
const publicOrigin='https://jalees-shiraa-2026.onrender.com'
let phase='HEALTH',active=new Set()
function check(ok){if(!ok)throw Error('CHECK_FAILED')}
async function req(path,{cookie,body,form,foreign=false,accept='application/json',timeout=20000}={}){
  const headers={accept,...(cookie?{cookie}:{}),...(foreign?{origin:'https://foreign.example.invalid'}:{}),
    ...(body!==undefined||form!==undefined?{origin:foreign?'https://foreign.example.invalid':origin,'content-type':form!==undefined?'application/x-www-form-urlencoded':'application/json'}:{})}
  return fetch(origin+path,{method:body!==undefined||form!==undefined?'POST':'GET',headers,
    body:form!==undefined?form:body!==undefined?JSON.stringify(body):undefined,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(timeout)})
}
async function status(path,expected,options){
  const r=await req(path,options);if(r.status!==expected)throw Error('HTTP_'+r.status)
  return r
}
async function json(path,cookie,body){
  const r=await status('/__jalees/'+path,200,{cookie,body})
  return r.json()
}
function secureHeaders(r){
  check(r.headers.get('cache-control')?.includes('no-store'))
  check(r.headers.get('x-frame-options')?.toUpperCase()==='DENY')
  check(r.headers.get('x-content-type-options')?.toLowerCase()==='nosniff')
  check(r.headers.get('x-robots-tag')?.includes('noindex'))
  check(r.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"))
}
async function anonymous(){
  phase='HEALTH'
  const h=await status('/healthz',200,{timeout:90000})
  phase='HEALTH_BODY'
  check((await h.json()).ok===true)
  phase='ANONYMOUS_GATE'
  const page=await status('/assistant/',303,{accept:'text/html'})
  check(page.headers.get('location')==='/__jalees/login');secureHeaders(page)
  const login=await status('/__jalees/login',200,{accept:'text/html'})
  secureHeaders(login)
  const html=await login.text()
  check(['secret','email','password','adult'].every(x=>html.includes('name="'+x+'"')))
  check(login.headers.get('content-security-policy')?.includes("default-src 'none'"))
  for(const path of ['/__jalees/status','/__jalees/majlis','/__jalees/progress','/assistant/index.html']){
    const r=await status(path,403);secureHeaders(r)
  }
  await status('/__jalees/status',403,{cookie:'__Host-jalees_staging='+'0'.repeat(64)})
  await status('/__jalees/login',403,{form:'',foreign:true})
  console.log('LIVE_HTTPS_ANONYMOUS_GATE_PASS')
  phase='PUBLIC_SITE'
  const publicPage=await fetch(publicOrigin+'/',{redirect:'manual',signal:AbortSignal.timeout(20000)})
  check(publicPage.status===200);await publicPage.body?.cancel()
  console.log('LIVE_PUBLIC_SITE_HTTP_PASS')
}
async function login(email,password,secret){
  const r=await status('/__jalees/login',303,{form:new URLSearchParams({email,password,secret,adult:'yes'}).toString()})
  check(r.headers.get('location')==='/assistant/')
  const c=r.headers.get('set-cookie')??''
  const cookie=c.split(';')[0]
  // Store only the opaque cookie for logout; never print it.
  if(/^__Host-jalees_staging=[a-f0-9]{64}$/.test(cookie))active.add(cookie)
  check(active.has(cookie)&&/;\s*Secure(?:;|$)/i.test(c)&&/;\s*HttpOnly(?:;|$)/i.test(c)&&/;\s*SameSite=Strict(?:;|$)/i.test(c)&&/;\s*Path=\/(?:;|$)/i.test(c)&&!/;\s*Domain=/i.test(c))
  const page=await status('/assistant/',200,{cookie,accept:'text/html'});secureHeaders(page);await page.body?.cancel()
  const s=await json('status',cookie)
  check(s.mode==='staging-mock'&&s.progressAvailable===true&&s.revision===0)
  return cookie
}
async function logout(cookie){
  const r=await status('/__jalees/logout',303,{cookie,form:''})
  active.delete(cookie)
  check(r.headers.get('location')==='/__jalees/login'&&/Max-Age=0/i.test(r.headers.get('set-cookie')??''))
  await status('/__jalees/status',403,{cookie})
}
async function archive(cookie){
  const r=await json('progress',cookie)
  check(r.resumeMode==='progress-only'&&Array.isArray(r.checkpoints)&&Array.isArray(r.attachedIds))
  return r
}
const ref=c=>({id:c.id,epoch:c.epoch,revision:c.revision})
async function accountSmoke(){
  phase='PRIVATE_INPUT'
  check(process.env.CI!=='true')
  const secret=process.env.JALEES_LIVE_ACCESS_CODE??'',pa=process.env.JALEES_LIVE_PASSWORD_A??'',pb=process.env.JALEES_LIVE_PASSWORD_B??''
  check(/^[a-f0-9]{64}$/.test(secret)&&pa.length>=8&&pa.length<=256&&pb.length>=8&&pb.length<=256)
  const ea='jalees-test-a@example.com',eb='jalees-test-b@example.com'
  phase='LOGIN_A'
  let a=await login(ea,pa,secret)
  phase='LOGIN_B'
  let b=await login(eb,pb,secret)
  check(a!==b)
  // Do not alter existing records; test only from a clean archive.
  phase='EMPTY_START'
  check((await archive(a)).checkpoints.length===0&&(await archive(b)).checkpoints.length===0)
  phase='GENERAL'
  const sa=await json('status',a)
  const message={epoch:sa.epoch,id:randomUUID(),revision:0,text:'ما الفرق بين التشبيه والاستعارة؟'}
  await json('message',a,message)
  await json('message',a,message)
  check((await json('status',a)).revision===1&&(await json('status',b)).revision===0)
  const aa=await archive(a),general=aa.checkpoints[0]
  check(aa.checkpoints.length===1&&general.kind==='general'&&general.revision===1&&aa.attachedIds.includes(general.id))
  check((await archive(b)).checkpoints.length===0)
  await status('/__jalees/progress/delete',409,{cookie:b,body:ref(general)})
  await status('/__jalees/progress/delete',409,{cookie:a,body:ref(general)})
  await status('/__jalees/status',403,{cookie:a,foreign:true})
  phase='GUIDED'
  const g=await json('majlis',b)
  let v=await json('majlis/start',b,{epoch:g.epoch,mentor:'al-jahiz',level:'foundation'})
  check(v.stage==='rapport')
  for(const [action,text,evidence,next] of [['ready','','','prior'],['respond','لا أعرف','','observation'],['respond','لاحظت العبارة','الباب الأزرق','analysis']]){
    v=await json('majlis/turn',b,{epoch:g.epoch,session:v.session,revision:v.revision,id:randomUUID(),action,text,evidence})
    check(v.stage===next)
  }
  const bb=await archive(b),guided=bb.checkpoints[0]
  check(bb.checkpoints.length===1&&guided.kind==='majlis'&&guided.stage==='analysis'&&guided.revision===3)
  check((await archive(a)).checkpoints.length===1&&(await archive(a)).checkpoints[0].id===general.id)
  await status('/__jalees/progress/delete',409,{cookie:a,body:ref(guided)})
  console.log('LIVE_ACCOUNT_COOKIE_ISOLATION_TURNS_PASS')
  phase='RELOGIN'
  await logout(a);await logout(b)
  a=await login(ea,pa,secret);b=await login(eb,pb,secret)
  const ar=await archive(a),br=await archive(b)
  check(ar.checkpoints.length===1&&ar.checkpoints[0].id===general.id&&ar.checkpoints[0].revision===1&&ar.attachedIds.length===0)
  check(br.checkpoints.length===1&&br.checkpoints[0].id===guided.id&&br.checkpoints[0].stage==='analysis'&&br.attachedIds.length===0)
  check((await json('majlis',b)).current===null)
  console.log('LIVE_ACCOUNT_RELOGIN_PROGRESS_PASS')
  phase='DELETE'
  check((await json('progress/delete',a,ref(general))).deleted===true)
  check((await json('progress/delete',b,ref(guided))).deleted===true)
  check((await archive(a)).checkpoints.length===0&&(await archive(b)).checkpoints.length===0)
  await logout(a);await logout(b)
  console.log('LIVE_ACCOUNT_DELETE_LOGOUT_PASS')
}
try{
  if(process.argv.includes('--accounts-only'))await accountSmoke()
  else{
    await anonymous()
    if(process.argv.includes('--accounts'))await accountSmoke()
  }
}catch(e){
  const raw=e?.cause?.code??e?.code
  const networkCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','UND_ERR_HEADERS_TIMEOUT','CERT_HAS_EXPIRED','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','ERR_TLS_CERT_ALTNAME_INVALID'])
  const code=typeof e?.message==='string'&&/^HTTP_[1-5][0-9]{2}$/.test(e.message)?e.message:e?.name==='TimeoutError'?'TIMEOUT':networkCodes.has(raw)?raw:e?.message==='CHECK_FAILED'?'CHECK_FAILED':e?.name==='SyntaxError'?'INVALID_RESPONSE_JSON':e?.name==='TypeError'?'NETWORK_OR_TRANSPORT_FAILURE':'OTHER_FAILURE'
  console.error('LIVE_STAGING_QA_FAILED PHASE='+phase+' CODE='+code)
  process.exitCode=1
}finally{
  for(const cookie of active){
    try{await logout(cookie)}catch{console.error('LIVE_STAGING_LOGOUT_UNCONFIRMED');process.exitCode=1}
  }
}
