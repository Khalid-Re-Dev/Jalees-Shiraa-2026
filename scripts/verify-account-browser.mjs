import assert from 'node:assert/strict'
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:https'
import { request as httpRequest } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import postgres from 'postgres'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'
import { createIdentityProvider, readIdentityConfig } from '../server/ai/identity.ts'
import { createCheckpointRepository } from '../server/ai/checkpoint-repository.ts'
import { executeCheckpointCommand } from '../server/ai/checkpoint-postgres.ts'

// CI-only actual export/browser/PG17. Auth is a local signed-token fixture,
// not a Supabase server; never contact cloud services or use real credentials.

async function run(){
  assert.equal(process.env.CI,'true')
  const origin='https://jalees-ci-staging.onrender.com',host=new URL(origin).host
  assert.equal(process.env.NEXT_PUBLIC_JALEES_STAGING_ORIGIN,origin)
  assert.ok(process.env.JALEES_BROWSER_MODULE)
  const dir=await mkdtemp(join(tmpdir(),'jalees-account-browser-'))
  const db={host:'127.0.0.1',port:5432,database:'postgres',ssl:false,prepare:false,fetch_types:false,connect_timeout:5}
  const admin=postgres({...db,username:'postgres',password:'local-ci-fixture-only',max:3})
  let executor,app,proxy,browser,phase='SETUP'
  const secret=randomBytes(32).toString('hex'),signingKey=randomBytes(32)
  const authOrigin='https://abcdefghijklmnopqrst.supabase.co',key='sb_publishable_'+randomBytes(24).toString('hex')
  const accounts=[
    {subject:'00000000-0000-4000-8000-0000000000a1',email:'browser-a@example.invalid',password:randomBytes(24).toString('hex')},
    {subject:'00000000-0000-4000-8000-0000000000a2',email:'browser-b@example.invalid',password:randomBytes(24).toString('hex')}
  ]
  let shortNext=false
  const issued=new Set()
  const sign=data=>createHmac('sha256',signingKey).update(data).digest('base64url')
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
  function claims(token){
    try{
      const [header,payload,signature,...rest]=token.split('.')
      if(rest.length||!header||!payload||!signature)return null
      const actual=Buffer.from(signature),expected=Buffer.from(sign(header+'.'+payload))
      if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null
      const c=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))
      return c.exp*1000>Date.now()&&c.iss===authOrigin+'/auth/v1'&&issued.has(token)?c:null
    }catch{return null}
  }
  const response=(value,status=200)=>Response.json(value,{status})
  async function transport(url,init){
    const u=new URL(String(url)),headers=new Headers(init?.headers)
    assert.equal(u.origin,authOrigin)
    assert.equal(headers.get('apikey'),key)
    if(u.pathname==='/auth/v1/token'&&u.search==='?grant_type=password'&&init.method==='POST'){
      const body=JSON.parse(init.body),account=accounts.find(a=>a.email===body.email&&a.password===body.password)
      if(!account)return response({},401)
      const session=randomUUID(),exp=Math.floor(Date.now()/1000)+(shortNext?10:600)
      shortNext=false
      await admin`insert into auth.sessions(id,user_id,not_after) values (${session}::uuid,${account.subject}::uuid,to_timestamp(${exp}::double precision))`
      const data={iss:authOrigin+'/auth/v1',aud:'authenticated',role:'authenticated',is_anonymous:false,sub:account.subject,session_id:session,exp}
      const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode(data),signed=token+'.'+sign(token)
      issued.add(signed)
      return response({access_token:signed})
    }
    const token=(headers.get('Authorization')??'').replace(/^Bearer /,'')
    const c=claims(token)
    if(!c)return response({},401)
    if(u.pathname==='/auth/v1/user')return response({id:c.sub,role:'authenticated',is_anonymous:false})
    if(u.pathname==='/rest/v1/rpc/jalees_auth_session_active'&&init.method==='POST'){
      assert.deepEqual(JSON.parse(init.body),{})
      const active=await admin.begin(async tx=>{
        await tx`set local role authenticated`
        await tx`select set_config('request.jwt.claims',${JSON.stringify(c)}::text,true)`
        const [row]=await tx`select public.jalees_auth_session_active() as active`
        return row.active
      })
      return response(active)
    }
    if(u.pathname==='/auth/v1/logout'&&u.search==='?scope=local'&&init.method==='POST'){
      await admin`delete from auth.sessions where id=${c.session_id}::uuid`
      issued.delete(token)
      return response({})
    }
    return response({},404)
  }
  const errors=[],external=[]
  try{
    await admin.unsafe(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
      create schema auth;
      create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz);
      create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,not_after timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select current_setting('request.jwt.claims',true)::jsonb $$;`)
    for(const name of ['20261205190449_ai06_session_metadata.sql','20261205195005_ai06_checkpoint_guard.sql','20261205201127_ai06_runtime_checkpoint_protocol.sql']){
      await admin.unsafe(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'))
    }
    await admin`alter role jalees_checkpoint_executor login password 'disposable-ci-executor-fixture-only'`
    for(const account of accounts)await admin`insert into auth.users(id) values (${account.subject}::uuid)`
    executor=postgres({...db,username:'jalees_checkpoint_executor',password:'disposable-ci-executor-fixture-only',max:2})
    const repository=createCheckpointRepository(async(query,values)=>{
      assert.equal(query,'select jalees_private.runtime_checkpoint($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb) as result')
      return executor.begin(async tx=>{
        await tx`set local statement_timeout='5s'`
        await tx`set local lock_timeout='3s'`
        return {rows:await executeCheckpointCommand(tx,...values)}
      })
    },randomBytes(32))
    const env={JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
      JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,PORT:'10000',JALEES_STAGING_ACCESS_SECRET:secret,
      JALEES_IDENTITY_MODE:'supabase-test',JALEES_SUPABASE_URL:authOrigin,JALEES_SUPABASE_PUBLISHABLE_KEY:key,
      JALEES_TEST_SUBJECTS:accounts.map(a=>a.subject).join(',')}
    const identity=createIdentityProvider(readIdentityConfig(env),transport)
    const indexPath=join(dir,'pilot.json')
    await compile(resolve('knowledge/synthetic/pilot'),indexPath)
    app=await stagingApp({config:readStagingConfig(env),root:resolve('out'),index:loadIndex(indexPath),identityProvider:identity,checkpointRepository:repository})
    const port=Number(new URL(await app.listen({host:'127.0.0.1',port:0})).port)
    const privateKey=join(dir,'key.pem'),certificate=join(dir,'cert.pem')
    execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',privateKey,'-out',certificate,'-days','1','-subj','/CN='+host,'-addext','subjectAltName=DNS:'+host],{stdio:'ignore'})
    proxy=createServer({key:await readFile(privateKey),cert:await readFile(certificate)},(req,res)=>{
      const upstream=httpRequest({hostname:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},r=>{
        res.writeHead(r.statusCode??502,r.headers);r.pipe(res)
      })
      upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
      req.on('aborted',()=>upstream.destroy());res.on('close',()=>{if(!res.writableEnded)upstream.destroy()})
      req.pipe(upstream)
    })
    const tlsPort=await new Promise((done,fail)=>{proxy.once('error',fail);proxy.listen(0,'127.0.0.1',()=>done(proxy.address().port))})
    const {chromium}=await import(pathToFileURL(process.env.JALEES_BROWSER_MODULE).href)
    browser=await chromium.launch({args:['--no-proxy-server','--host-resolver-rules=MAP '+host+' 127.0.0.1:'+tlsPort]})
    async function context(width,height){
      const ctx=await browser.newContext({viewport:{width,height},ignoreHTTPSErrors:true,reducedMotion:'reduce',colorScheme:'light',serviceWorkers:'block'})
      await ctx.route('**/*',route=>{
        if(new URL(route.request().url()).origin===origin)return route.continue()
        external.push('external request');return route.abort()
      })
      const page=await ctx.newPage();page.setDefaultTimeout(15000)
      page.on('pageerror',()=>errors.push('page error'))
      page.on('response',r=>{if(r.status()>=400&&['script','stylesheet','image','font'].includes(r.request().resourceType()))errors.push('asset '+r.status())})
      return {ctx,page}
    }
    async function api(page,path,body){
      return page.evaluate(async({path,body})=>{
        const r=await fetch('/__jalees/'+path,{cache:'no-store',credentials:'same-origin',...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})})
        return {status:r.status,body:await r.json()}
      },{path,body})
    }
    async function login(page,account){
      await page.goto(origin+'/assistant/')
      await page.waitForURL(origin+'/__jalees/login')
      await page.getByText(/لا نص المحادثة/).waitFor()
      await page.getByLabel('رمز الدخول').fill(secret)
      await page.getByLabel('بريد حساب الاختبار').fill(account.email)
      await page.getByLabel('كلمة مرور الحساب').fill(account.password)
      await page.getByRole('checkbox').check()
      await page.getByRole('button',{name:'دخول',exact:true}).click()
      await page.waitForURL(origin+'/assistant/')
      await page.getByText(/محاكاة محمية عبر الإنترنت/).first().waitFor()
      assert.equal(await page.locator('html').getAttribute('dir'),'rtl')
      assert.equal(await page.evaluate(()=>isSecureContext),true)
      assert.equal(await page.evaluate(()=>document.cookie.includes('jalees_staging')),false)
    }
    async function logout(page,ctx){
      await page.getByRole('button',{name:'إنهاء الاختبار وتسجيل الخروج'}).click()
      await page.waitForURL(origin+'/__jalees/login')
      assert.ok(!(await ctx.cookies()).some(c=>c.name==='__Host-jalees_staging'))
    }
    async function progress(page){
      const r=await api(page,'progress');assert.equal(r.status,200);assert.equal(r.body.resumeMode,'progress-only')
      return r.body.checkpoints
    }
    async function theme(page){
      const before=await page.locator('html').getAttribute('data-theme')
      await page.getByRole('button',{name:/تفعيل الوضع (النهاري|الليلي)/}).press('Enter')
      await page.waitForFunction(value=>document.documentElement.dataset.theme!==value,before)
      const after=await page.locator('html').getAttribute('data-theme')
      await page.reload()
      await page.getByText(/محاكاة محمية عبر الإنترنت/).first().waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'),after)
    }
    async function ask(page){
      await page.getByLabel('سؤالك الأدبي').fill('ما الفرق بين التشبيه والاستعارة؟')
      await page.getByLabel('سؤالك الأدبي').press('Enter')
      await page.getByText('الشاهد التجريبي',{exact:true}).waitFor()
      assert.equal((await api(page,'status')).body.revision,1)
    }
    async function majlis(page){
      await page.getByRole('link',{name:'اختر جليسك'}).click()
      await page.waitForURL(origin+'/majlis/')
      await page.getByText(/محاكاة تعليمية محمية عبر الإنترنت/).waitFor()
      await page.getByRole('button',{name:/الجاحظ/}).click()
      await page.getByRole('button',{name:'ابدأ التمرين المحدد'}).click()
      await page.getByRole('heading',{name:'مجلس الجاحظ'}).waitFor()
      const stage=name=>page.locator('[aria-current="step"]').filter({hasText:name}).waitFor()
      await page.getByRole('button',{name:'أنا مستعد'}).click();await stage('المعرفة السابقة')
      await page.getByLabel('مشاركتي').fill('لا أعرف')
      await page.getByRole('button',{name:'أرسل المشاركة'}).click();await stage('الملاحظة')
      await page.getByLabel('مشاركتي').fill('لاحظت العبارة')
      await page.getByLabel('شاهد من النص').fill('الباب الأزرق')
      await page.getByRole('button',{name:'أرسل المشاركة'}).click();await stage('التحليل')
      const result=await api(page,'majlis')
      assert.equal(result.body.current.revision,3)
    }
    phase='LOGIN'
    const {ctx:desktop,page:a}=await context(1280,900),{ctx:mobile,page:b}=await context(390,844)
    await login(a,accounts[0]);await login(b,accounts[1])
    const ca=(await desktop.cookies()).find(c=>c.name==='__Host-jalees_staging')
    const cb=(await mobile.cookies()).find(c=>c.name==='__Host-jalees_staging')
    assert.ok(ca?.httpOnly&&ca.secure&&ca.sameSite==='Strict'&&ca.path==='/')
    assert.ok(cb?.httpOnly&&cb.value!==ca.value)
    assert.deepEqual(await progress(a),[]);assert.deepEqual(await progress(b),[])
    const archive=page=>page.getByRole('region',{name:'التقدم المحفوظ'})
    await archive(a).getByRole('button',{name:'عرض التقدم',exact:true}).click()
    await archive(a).getByText('لا يوجد تقدم محفوظ متاح.').waitFor()
    phase='THEME_AND_GENERAL'
    await theme(a);await theme(b)
    await ask(a)
    assert.equal((await api(b,'status')).body.revision,0)
    assert.deepEqual(await progress(b),[])
    const general=(await progress(a))[0]
    assert.equal(general.kind,'general');assert.equal(general.revision,1)
    await archive(a).getByRole('button',{name:'عرض التقدم',exact:true}).click()
    await archive(a).getByRole('heading',{name:'المساعد الأدبي',exact:true}).waitFor()
    assert.equal(await archive(a).getByRole('button',{name:'حذف التقدم',exact:true}).count(),0)
    const ref={id:general.id,epoch:general.epoch,revision:general.revision}
    assert.equal((await api(b,'progress/delete',ref)).status,409)
    assert.equal((await api(a,'progress/delete',ref)).status,409)
    assert.equal((await api(a,'progress/delete',{...ref,owner_id:accounts[1].subject})).status,400)
    phase='GUIDED'
    await majlis(b)
    const guided=(await progress(b))[0]
    assert.equal(guided.kind,'majlis');assert.equal(guided.stage,'analysis');assert.equal(guided.revision,3)
    assert.deepEqual(await progress(a),[general])
    console.log('ACCOUNT_BROWSER_ISOLATION_PASS')
    phase='ARCHIVE'
    await b.getByRole('button',{name:'إعادة ضبط المجلس'}).click()
    await b.getByRole('heading',{name:/مَن يرافقك إلى المعنى/}).waitFor()
    assert.deepEqual(await progress(b),[guided])
    await logout(a,desktop)
    // The login document deliberately blocks fetch with CSP. Test the old
    // cookie against the gateway directly rather than weakening that policy.
    assert.equal((await app.inject({url:'/__jalees/status',headers:{host,cookie:'__Host-jalees_staging='+ca.value}})).statusCode,403)
    await login(a,accounts[1])
    assert.deepEqual(await progress(a),[guided])
    assert.equal((await api(a,'status')).body.revision,0)
    assert.equal((await api(a,'majlis')).body.current,null)
    assert.equal((await api(a,'progress/delete',ref)).status,409)
    await logout(a,desktop)
    await login(a,accounts[0])
    assert.deepEqual(await progress(a),[general])
    assert.equal((await api(a,'status')).body.revision,0)
    assert.equal(await a.getByText('الشاهد التجريبي',{exact:true}).count(),0)
    await archive(a).getByRole('button',{name:'عرض التقدم',exact:true}).click()
    await archive(a).getByRole('button',{name:'حذف التقدم',exact:true}).click()
    await archive(a).getByRole('button',{name:'تأكيد الحذف'}).click()
    await archive(a).getByText('لا يوجد تقدم محفوظ متاح.').waitFor()
    assert.deepEqual(await progress(a),[])
    assert.equal((await api(b,'progress/delete',{id:guided.id,epoch:guided.epoch,revision:guided.revision})).status,200)
    assert.deepEqual(await progress(b),[])
    console.log('ACCOUNT_BROWSER_ARCHIVE_RELOGIN_DELETE_PASS')
    phase='RETENTION'
    // The actual DB fixture advances checkpoint dates, not the browser clock.
    // Create owner-scoped expired rows and dependents; leave a different owner intact.
    const expiredA=randomUUID(),expiredB=randomUUID()
    for(const [id,account] of [[expiredA,accounts[0]],[expiredB,accounts[1]]]){
      await admin`insert into public.jalees_sessions(id,owner_id,kind,created_at,expires_at,revision) values (${id}::uuid,${account.subject}::uuid,'general',now()-interval '2 days',now()-interval '1 day',1)`
      await admin`insert into jalees_private.turn_receipts(checkpoint_id,epoch,request_id,request_digest,revision) select id,epoch,'fixture',repeat('a',64),1 from public.jalees_sessions where id=${id}::uuid`
    }
    assert.deepEqual(await progress(a),[]);assert.deepEqual(await progress(b),[])
    await archive(a).getByRole('button',{name:'تنظيف السجلات المنتهية'}).click()
    await archive(a).getByText('تم تنظيف السجلات المنتهية لهذا الحساب: 1',{exact:true}).waitFor()
    const [remaining]=await admin`select (select count(*)::int from public.jalees_sessions where id=${expiredA}::uuid) as own,(select count(*)::int from public.jalees_sessions where id=${expiredB}::uuid) as other,(select count(*)::int from jalees_private.turn_receipts where checkpoint_id=${expiredA}::uuid) as receipt`
    assert.deepEqual({...remaining},{own:0,other:1,receipt:0})
    assert.equal((await api(b,'progress/sweep',{})).body.deleted,1)
    console.log('ACCOUNT_BROWSER_RETENTION_PASS')
    phase='REVOCATION'
    await admin`delete from auth.sessions where user_id=${accounts[1].subject}::uuid`
    assert.equal((await api(b,'status')).status,403)
    await b.reload();await b.waitForURL(origin+'/__jalees/login')
    await logout(a,desktop)
    phase='EXPIRY'
    shortNext=true
    await login(a,accounts[0])
    const [expiry]=await admin`select extract(epoch from not_after)::double precision as seconds from auth.sessions where user_id=${accounts[0].subject}::uuid`
    await delay(Math.max(0,expiry.seconds*1000-Date.now()+150))
    assert.equal((await api(a,'status')).status,403)
    await a.reload();await a.waitForURL(origin+'/__jalees/login')
    console.log('ACCOUNT_BROWSER_REVOCATION_EXPIRY_PASS')
    phase='CLEANUP'
    for(const account of accounts)await admin`delete from auth.sessions where user_id=${account.subject}::uuid`
    const [counts]=await admin`select (select count(*)::int from auth.sessions) as auth_sessions,
      (select count(*)::int from public.jalees_sessions) as checkpoints,
      (select count(*)::int from jalees_private.turn_leases) as leases,
      (select count(*)::int from jalees_private.turn_receipts) as receipts`
    assert.deepEqual({...counts},{auth_sessions:0,checkpoints:0,leases:0,receipts:0})
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    await desktop.close();await mobile.close()
    console.log('ACCOUNT_BROWSER_CLEANUP_PASS')
  }catch(e){
    // Only fixed phase and error type, never assertion payloads/DOM/credentials.
    console.error('ACCOUNT_BROWSER_QA_FAILED PHASE='+phase+' TYPE='+(e?.name==='TimeoutError'?'TIMEOUT':e?.name==='AssertionError'?'ASSERTION':'OTHER'))
    process.exitCode=1
  }finally{
    await browser?.close()
    if(proxy)await new Promise(done=>proxy.close(()=>done()))
    await app?.close()
    await Promise.allSettled([executor?.end({timeout:2}),admin.end({timeout:2})])
    await rm(dir,{recursive:true,force:true})
  }
}

await run()
