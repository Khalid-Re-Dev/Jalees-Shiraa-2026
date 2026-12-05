import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, extname, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createServer as createHttpsServer } from 'node:https'
import { createServer as createHttpServer, request as httpRequest } from 'node:http'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { readCuration, auditCuration } from '../server/ai/curation.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'
import { evaluateGuided } from './evaluate-guided.mjs'

const origin='https://jalees-ci-staging.onrender.com'
const host=new URL(origin).host
const root=resolve('out')
assert.equal(process.env.NEXT_PUBLIC_JALEES_STAGING_ORIGIN,origin)
const dir=await mkdtemp(join(tmpdir(),'jalees-browser-'))
let app,proxy,publicServer,browser
const listen=server=>new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',()=>done(server.address().port))})
const close=server=>server?new Promise(done=>server.close(()=>done())):Promise.resolve()
const pass=name=>console.log('PASS '+name)
const errors=[],forbidden=[]
const flows=[
  {name:'عبد القاهر الجرجاني',mentor:'al-jurjani',quote:'عند النافذة',answers:['يبرز تقديم النافذة موضع الانتظار','يوحي ذكر النافذة بترقب القادم','يربط تكرار النافذة الحركة بالمكان']},
  {name:'الجاحظ',mentor:'al-jahiz',quote:'الباب الأزرق',answers:['يساعد لون الباب الزائر على تمييز الطريق','يشير وصف الباب إلى معرفة الدليل بحاجات الزائر','يوضح الباب حاجة المخاطب إلى علامة']},
  {name:'ابن طباطبا العلوي',mentor:'ibn-tabataba',quote:'ضوء النافذة',answers:['يربط ضوء النافذة سكون الماء بحركة القارب','يوحي ضوء النافذة باستمرار الحياة في المشهد','يظهر ضوء النافذة تباين السكون والحركة']},
]
async function inventory(directory){
  const files=[]
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const path=join(directory,entry.name)
    assert.ok(!entry.isSymbolicLink(),'Symlink in static export')
    assert.ok(!entry.name.startsWith('.') && !/^(knowledge|drafts|evaluation|review-manifest\.json|editorial-notes\.json)$/i.test(entry.name),'Private artifact path in export')
    if(entry.isDirectory())files.push(...await inventory(path))
    else if(entry.isFile())files.push(path)
  }
  return files
}
const normalize=s=>s.replace(/\s+/gu,' ').trim()
try{
  const {entries}=await readCuration(resolve('knowledge'))
  const audit=await auditCuration(resolve('knowledge'))
  assert.equal(entries.length,24)
  assert.equal(audit.approved,0)
  const guided=await evaluateGuided()
  assert.equal(guided.length,36)
  assert.ok(guided.filter(r=>r.pass).length>=35)
  pass('knowledge approval remains zero; guided baseline retained')
  const files=await inventory(root)
  let checked=0,originFound=false
  for(const path of files){
    if(!/\.(html|js|css|json|txt|svg|map)$/i.test(path))continue
    const raw=await readFile(path,'utf8'),flat=normalize(raw)
    if(path.endsWith('.js')&&raw.includes(origin))originFound=true
    assert.ok(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gsk_[A-Za-z0-9]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/u.test(raw),'Credential-like material in export')
    for(const entry of entries){
      assert.ok(!flat.includes(normalize(entry.text)) && !raw.includes(JSON.stringify(entry.text).slice(1,-1)),'Editorial entry leaked into export: '+entry.id)
    }
    assert.ok(!raw.includes('developer-authored-unreviewed')&&!raw.includes('verifiedLocator'),'Editorial metadata leaked into export')
    checked++
  }
  assert.ok(originFound,'Staging origin was not embedded in JavaScript output')
  pass('scanned '+checked+' text assets for draft bodies, review metadata and common credential patterns')

  const secret=randomBytes(32).toString('hex') // ephemeral, never logged or persisted
  const indexPath=join(dir,'pilot.json')
  await compile(resolve('knowledge/synthetic/pilot'),indexPath)
  const config=readStagingConfig({JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
    JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,PORT:'10000',JALEES_STAGING_ACCESS_SECRET:secret})
  let now=Date.now()
  app=await stagingApp({config,root,index:loadIndex(indexPath),clock:()=>now})
  const address=await app.listen({host:'127.0.0.1',port:0})
  const port=Number(new URL(address).port)
  assert.equal((await app.inject({url:'/__jalees/status',headers:{host}})).statusCode,403)
  assert.equal((await app.inject({url:'/healthz',headers:{host}})).statusCode,200)
  assert.equal((await app.inject({url:'/assistant/',headers:{host}})).statusCode,403)
  assert.equal((await app.inject({url:'/__jalees/login',headers:{host}})).statusCode,200)
  const login=await app.inject({method:'POST',url:'/__jalees/login',headers:{host,origin,'content-type':'application/x-www-form-urlencoded'},payload:'adult=yes&secret='+secret})
  assert.equal(login.statusCode,303)
  const cookie=String(login.headers['set-cookie']).split(';')[0]
  const auth={host,cookie,origin}
  for(const path of ['/knowledge/sources.json','/knowledge/review-manifest.json','/tests/guided-development.json','/server/ai/guided-majlis.ts','/package.json','/.env']){
    assert.equal((await app.inject({url:path,headers:auth})).statusCode,404)
  }
  for(const path of ['/','/assistant/','/majlis/','/mentors/al-jurjani/','/404.html']){
    assert.equal((await app.inject({url:path,headers:auth})).statusCode,200)
  }
  const s=(await app.inject({url:'/__jalees/status',headers:auth})).json()
  const msg={epoch:s.epoch,id:'concurrent-a',revision:0,text:'ما الفرق بين التشبيه والاستعارة؟'}
  const post=payload=>app.inject({method:'POST',url:'/__jalees/message',headers:auth,payload})
  assert.deepEqual((await Promise.all([post(msg),post({...msg,id:'concurrent-b'})])).map(r=>r.statusCode).sort(),[200,409])
  assert.equal((await post({...msg,revision:1,id:'oversize',text:'ا'.repeat(9000)})).statusCode,413)
  await app.inject({method:'POST',url:'/__jalees/logout',headers:auth})
  pass('actual export: anonymous denial, private paths, concurrent revisions and body limit')

  // Local TLS proxy models Render TLS termination; fake hostname never contacted externally.
  const key=join(dir,'key.pem'),cert=join(dir,'cert.pem')
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN='+host,'-addext','subjectAltName=DNS:'+host],{stdio:'ignore'})
  proxy=createHttpsServer({key:await readFile(key),cert:await readFile(cert)},(req,res)=>{
    const upstream=httpRequest({hostname:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},r=>{
      res.writeHead(r.statusCode??502,r.headers);r.pipe(res)
    })
    upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
    req.on('aborted',()=>upstream.destroy())
    res.on('close',()=>{if(!res.writableEnded)upstream.destroy()})
    req.pipe(upstream)
  })
  const tlsPort=await listen(proxy)
  assert.ok(process.env.JALEES_BROWSER_MODULE)
  const {chromium}=await import(pathToFileURL(process.env.JALEES_BROWSER_MODULE).href)
  browser=await chromium.launch({args:['--no-proxy-server','--host-resolver-rules=MAP '+host+' 127.0.0.1:'+tlsPort]})
  const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.txt':'text/plain; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.ico':'image/x-icon'}
  publicServer=createHttpServer(async(req,res)=>{
    try{
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
      const file=resolve(root,'.'+path+(path.endsWith('/')?'index.html':extname(path)?'':'/index.html'))
      assert.ok(file.startsWith(root+sep)&&(await stat(file)).isFile())
      res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream'});res.end(await readFile(file))
    }catch{res.writeHead(404);res.end()}
  })
  const publicOrigin='http://127.0.0.1:'+await listen(publicServer)
  async function context(viewport,expectedOrigin=origin){
    const ctx=await browser.newContext({viewport,ignoreHTTPSErrors:expectedOrigin===origin,reducedMotion:'reduce',colorScheme:'light',serviceWorkers:'block'})
    await ctx.route('**/*',route=>{
      if(new URL(route.request().url()).origin===expectedOrigin)return route.continue()
      forbidden.push('external request');return route.abort()
    })
    return ctx
  }
  async function pageFor(ctx){
    const page=await ctx.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror',()=>errors.push('page error'))
    page.on('console',msg=>{if(msg.type()==='error')errors.push('console error')})
    page.on('response',r=>{if(r.status()>=400&&['script','stylesheet','image','font','fetch','xhr'].includes(r.request().resourceType()))errors.push('failed '+r.request().resourceType()+' '+r.status())})
    return page
  }
  async function enter(page){
    await page.goto(origin+'/assistant/')
    await page.waitForURL(origin+'/__jalees/login')
    await page.getByLabel('رمز الدخول').fill(secret)
    await page.getByRole('checkbox').check()
    await page.getByRole('button',{name:'دخول',exact:true}).click()
    await page.waitForURL(origin+'/assistant/')
    await page.getByText(/محاكاة محمية عبر الإنترنت/).first().waitFor()
    assert.equal(await page.locator('html').getAttribute('dir'),'rtl')
    assert.equal(await page.evaluate(()=>isSecureContext),true)
    assert.equal(await page.evaluate(()=>document.cookie.includes('jalees_staging')),false)
    assert.equal(await page.getByRole('region',{name:'التقدم المحفوظ'}).count(),0)
  }
  async function api(page,path){
    return page.evaluate(async path=>{const r=await fetch(path,{cache:'no-store'});return {status:r.status,body:await r.json()}},path)
  }
  async function ask(page){
    await page.getByLabel('سؤالك الأدبي').fill('ما الفرق بين التشبيه والاستعارة؟')
    await page.getByLabel('سؤالك الأدبي').press('Enter')
    await page.getByText('الشاهد التجريبي',{exact:true}).waitFor()
    assert.equal((await api(page,'/__jalees/status')).body.revision,1)
  }
  async function theme(page){
    const before=await page.locator('html').getAttribute('data-theme')
    const toggle=page.getByRole('button',{name:/تفعيل الوضع (النهاري|الليلي)/})
    await toggle.focus();await toggle.press('Enter')
    await page.waitForFunction(before=>document.documentElement.dataset.theme!==before,before)
    const after=await page.locator('html').getAttribute('data-theme')
    await page.reload()
    await page.getByText(/محاكاة محمية عبر الإنترنت/).first().waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'),after)
  }
  async function mentor(page,flow){
    await page.getByRole('button',{name:new RegExp(flow.name)}).click()
    await page.getByRole('button',{name:'ابدأ التمرين المحدد'}).click()
    await page.getByRole('heading',{name:'مجلس '+flow.name}).waitFor()
    const stage=async name=>page.locator('[aria-current="step"]').filter({hasText:name}).waitFor()
    const act=async name=>page.getByRole('button',{name,exact:true}).click()
    const respond=async(text,quote='')=>{
      await page.getByLabel('مشاركتي').fill(text)
      if(await page.getByLabel('شاهد من النص').count())await page.getByLabel('شاهد من النص').fill(quote)
      await act('أرسل المشاركة')
    }
    await act('أنا مستعد');await stage('المعرفة السابقة')
    await respond('لا أعرف');await stage('الملاحظة')
    await respond('لاحظت العبارة',flow.quote);await stage('التحليل')
    await act('تلميح');await stage('المساندة')
    await respond(flow.answers[0],flow.quote);await stage('الاستنتاج')
    await respond(flow.answers[1],flow.quote);await stage('المراجعة')
    await respond(flow.answers[2],flow.quote);await stage('التأمل')
    await respond('سأقارن موضع الشاهد في نص آخر')
    await page.getByRole('heading',{name:'ملخص المجلس'}).waitFor()
    const state=(await api(page,'/__jalees/majlis')).body.current
    assert.equal(state.mentor,flow.mentor);assert.equal(state.complete,true)
    assert.equal(state.summary.completed.length,8)
    assert.equal(state.summary.hintsUsed,1)
    await act('إعادة ضبط المجلس')
    await page.getByRole('heading',{name:/مَن يرافقك إلى المعنى/}).waitFor()
    pass('browser completed and reset '+flow.mentor+' at '+page.viewportSize().width+'px')
  }
  const desktop=await context({width:1280,height:900}),mobile=await context({width:390,height:844})
  const a=await pageFor(desktop),b=await pageFor(mobile)
  await enter(a);await enter(b)
  const aCookie=(await desktop.cookies()).find(c=>c.name==='__Host-jalees_staging')
  assert.ok(aCookie?.secure&&aCookie.httpOnly&&aCookie.sameSite==='Strict'&&aCookie.path==='/')
  assert.notEqual((await api(a,'/__jalees/status')).body.epoch,(await api(b,'/__jalees/status')).body.epoch)
  await ask(a);assert.equal((await api(b,'/__jalees/status')).body.revision,0)
  await theme(a);await theme(b)
  pass('browser login, first assistant question, isolation and theme persistence')
  const beforeReset=(await api(a,'/__jalees/status')).body
  assert.equal(beforeReset.revision,1)
  const [resetResponse]=await Promise.all([
    a.waitForResponse(r=>r.url()===origin+'/__jalees/reset' && r.request().method()==='POST'),
    a.getByRole('button',{name:'محادثة جديدة'}).click()
  ])
  assert.equal(resetResponse.status(),200,'Assistant reset response')
  const resetState=await resetResponse.json()
  assert.equal(resetState.revision,0)
  assert.notEqual(resetState.epoch,beforeReset.epoch)
  await a.getByRole('heading',{name:'أهلًا بك في جليس'}).waitFor()
  // The reset clears the draft asynchronously; wait for a fresh, enabled composer.
  await a.locator('button:not([disabled])').filter({hasText:'محادثة جديدة'}).waitFor()
  await a.getByLabel('سؤالك الأدبي').fill('ما جذر كلمة مكتوب؟')
  const [answerResponse]=await Promise.all([
    a.waitForResponse(r=>r.url()===origin+'/__jalees/message' && r.request().method()==='POST'),
    a.getByRole('button',{name:'إرسال',exact:false}).click()
  ])
  assert.equal(answerResponse.status(),200,'Assistant message after reset')
  const answer=await answerResponse.json()
  assert.equal(answer.kind,'explanation')
  assert.equal(answer.revision,1)
  await a.getByText('الشاهد التجريبي',{exact:true}).waitFor()
  pass('browser reset rotates epoch and accepts a fresh question')
  for(const page of [a,b]){
    await page.getByRole('link',{name:'اختر جليسك'}).click()
    await page.waitForURL(origin+'/majlis/')
    await page.getByText(/محاكاة تعليمية محمية عبر الإنترنت/).waitFor()
    for(const flow of flows)await mentor(page,flow)
  }
  await a.getByRole('button',{name:'إنهاء الاختبار وتسجيل الخروج'}).click()
  await a.waitForURL(origin+'/__jalees/login')
  assert.ok(!(await desktop.cookies()).some(c=>c.name==='__Host-jalees_staging'))
  assert.equal((await api(b,'/__jalees/status')).status,200)
  now+=7200001
  await b.reload()
  await b.waitForURL(origin+'/__jalees/login')
  await desktop.close();await mobile.close()
  pass('real browser login, secure cookie, isolation, keyboard, themes, logout and expiry')

  const pub=await context({width:1280,height:900},publicOrigin)
  const page=await pageFor(pub)
  let qaRequests=0
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/__jalees'))qaRequests++})
  await page.goto(publicOrigin+'/assistant/?staging=1')
  await page.getByText(/معاينة محلية ببيانات اصطناعية وردود معدّة/).waitFor()
  assert.equal(await page.getByRole('region',{name:'التقدم المحفوظ'}).count(),0)
  // The public preview intentionally answers only its two exact scripted prompts.
  // A dynamic QA prompt must remain unsupported at a non-staging origin.
  await page.getByLabel('سؤالك الأدبي').fill('ما معنى النهر في المشهد؟')
  await page.getByRole('button',{name:'إرسال'}).click()
  await page.getByText('هذه معاينة محلية لواجهة المحادثة، ولا تولّد إجابات جديدة. اختر أحد السؤالين التجريبيين لاختبار عرض الشاهد.',{exact:true}).waitFor()
  assert.equal(await page.getByText('الشاهد التجريبي',{exact:true}).count(),0)
  await page.getByLabel('سؤالك الأدبي').fill('ما الذي توحي به حركة النهر في هذا المشهد؟')
  await page.getByRole('button',{name:'إرسال'}).click()
  await page.getByText('الشاهد التجريبي',{exact:true}).waitFor()
  await page.goto(publicOrigin+'/majlis/?local=1')
  await page.getByRole('button',{name:/عبد القاهر الجرجاني/}).click()
  await page.getByRole('button',{name:'لنكمل إلى النص'}).click()
  await page.getByText(/إعداد النص والمجلس الكامل قيد التطوير/).waitFor()
  assert.equal(qaRequests,0)
  await pub.close()
  pass('public-origin export remains scripted preview; query flags cannot activate QA')
  assert.deepEqual(forbidden,[],'Unexpected external browser request')
  assert.deepEqual(errors,[],'Browser console/page/asset errors')
  console.log('STAGING_PREFLIGHT_PASS: six mentor journeys, real HTTPS test proxy, actual export, no external browser calls')
}finally{
  await browser?.close()
  await Promise.all([close(proxy),close(publicServer)])
  await app?.close()
  await rm(dir,{recursive:true,force:true})
}
