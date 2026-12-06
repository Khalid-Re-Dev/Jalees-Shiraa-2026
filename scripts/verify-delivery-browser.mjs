import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { localAssistantApp } from '../server/ai/local-assistant.ts'
import { createLivePreviewRuntime } from '../server/ai/live-preview.ts'
import { deliveryPreviewProvider } from '../server/ai/protected-integration.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { localOrigin } from '../src/lib/jalees/local-assistant.ts'

// Uses the runner's installed Chrome and native Node WebSocket; no new dependencies.
// Only scripted synthetic data. The local grant and cookies are never printed.
const dir=await mkdtemp(join(tmpdir(),'jalees-browser-'))
const output=resolve('artifacts/delivery-browser')
let app,chrome,ws
const pending=new Map()
const errors=[]
const portraitAvailable=existsSync(resolve('public/images/mentors/al-jurjani.webp'))
const portraitLoaded='[...document.querySelectorAll("img[data-mentor-portrait]")].some(img=>img.complete&&img.naturalWidth===512&&img.naturalHeight===640)'
let sequence=0,phase='setup'
async function waitFor(check,label,ms=15000){
  const deadline=Date.now()+ms
  while(Date.now()<deadline){
    try{const value=await check();if(value)return value}catch{/* navigation may replace a context */}
    await delay(100)
  }
  throw Error('Browser check timed out: '+label)
}
function command(method,params={}){
  const id=++sequence
  return new Promise((ok,fail)=>{
    const timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP timeout: '+method))},15000)
    pending.set(id,{ok,fail,timer})
    ws.send(JSON.stringify({id,method,params}))
  })
}
async function evaluate(expression){
  const response=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if(response.exceptionDetails)throw Error('Browser evaluation failed')
  return response.result.value
}
const hasText=text=>'document.body?.innerText.includes('+JSON.stringify(text)+')'
async function clickButton(label,contains=false){
  const expr='[...document.querySelectorAll("button")].find(b=>!b.disabled && '+(contains?'b.textContent.includes(':'b.textContent.trim()===')+JSON.stringify(label)+(contains?')':'')+')'
  await waitFor(()=>evaluate('!!('+expr+')'),'button '+label)
  await evaluate('('+expr+').click()')
}
async function navigate(url,expectedPath){
  const r=await command('Page.navigate',{url})
  assert.ok(!r.errorText,'navigation failed')
  await waitFor(()=>evaluate('location.pathname=== '+JSON.stringify(expectedPath)+' && document.readyState==="complete" && !!document.querySelector("main")'),'page '+expectedPath)
}
// Portraits are intentionally lazy-loaded. Exercise normal scrolling rather than
// requiring an off-screen resource to load before the browser has reached it.
async function checkPortrait(label){
  await waitFor(()=>evaluate('!!document.querySelector("img[data-mentor-portrait]")'),label+' element')
  await evaluate('document.querySelector("img[data-mentor-portrait]").scrollIntoView({block:"center",behavior:"instant"});true')
  await waitFor(()=>evaluate(portraitLoaded),label)
  await evaluate('window.scrollTo({top:0,behavior:"instant"});true')
}
async function screen(name,full=false){
  await evaluate('document.fonts.ready.then(()=>true)')
  const params={format:'png',fromSurface:true}
  if(full){
    const {cssContentSize:s}=await command('Page.getLayoutMetrics')
    Object.assign(params,{captureBeyondViewport:true,clip:{x:0,y:0,width:s.width,height:s.height,scale:1}})
  }
  const {data}=await command('Page.captureScreenshot',params)
  await writeFile(join(output,name+'.png'),Buffer.from(data,'base64'))
}
async function viewport(width,height){
  await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  await delay(150)
}
async function layoutCheck(label){
  const state=await evaluate('({lang:document.documentElement.lang,dir:document.documentElement.dir,width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})')
  assert.equal(state.lang,'ar',label)
  assert.equal(state.dir,'rtl',label)
  assert.ok(state.scroll<=state.width+1,label+' horizontal overflow: '+JSON.stringify(state))
}
async function startApp(index){
  const local=await localAssistantApp({root:resolve('out'),index,provider:mockProvider,mode:'mock',deliveryPreview:true})
  app=local.app
  await app.listen({host:'127.0.0.1',port:3102})
  return local.launchUrl
}
try{
  await mkdir(output,{recursive:true})
  const indexPath=join(dir,'pilot.json')
  await compile(resolve('knowledge/synthetic/pilot'),indexPath)
  const index=loadIndex(indexPath)
  const grant=await startApp(index)
  const profile=join(dir,'chrome')
  chrome=spawn(process.env.CHROME_PATH||'google-chrome',[
    '--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update',
    '--disable-sync','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--user-data-dir='+profile,'about:blank'
  ],{stdio:'ignore'})
  chrome.on('error',()=>{})
  const port=await waitFor(async()=>{
    if(chrome.exitCode!==null)throw Error('Chrome exited')
    const value=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]
    return /^\d+$/.test(value)?value:null
  },'Chrome startup')
  const tab=await waitFor(async()=>{const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return tabs.find(t=>t.type==='page'&&t.webSocketDebuggerUrl)},'Chrome page')
  ws=new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})})
  ws.addEventListener('message',event=>{
    const message=JSON.parse(event.data)
    if(message.id){
      const p=pending.get(message.id)
      if(p){pending.delete(message.id);clearTimeout(p.timer);message.error?p.fail(Error('CDP command rejected')):p.ok(message.result)}
    }else if(message.method==='Runtime.exceptionThrown')errors.push('Uncaught browser exception')
  })
  await command('Page.enable')
  await command('Runtime.enable')
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'},{name:'prefers-color-scheme',value:'light'}]})
  phase='landing'
  await viewport(1440,900)
  await navigate(localOrigin+'/','/')
  await waitFor(()=>evaluate('document.querySelector(".hero-art")?.naturalWidth>0'),'hero image')
  await waitFor(()=>evaluate('document.documentElement.dataset.theme==="light"'),'light theme')
  await layoutCheck('landing desktop light')
  assert.equal(await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'),true)
  if(portraitAvailable)await checkPortrait('landing Jurjani portrait')
  await screen('01-landing-light',true)
  await waitFor(()=>evaluate('!!document.querySelector("button[aria-label=\'تفعيل الوضع الليلي\']")'),'theme toggle')
  await evaluate('document.querySelector("button[aria-label=\'تفعيل الوضع الليلي\']").click()')
  await waitFor(()=>evaluate('document.documentElement.dataset.theme==="dark"'),'dark toggle')
  await layoutCheck('landing desktop dark')
  await screen('02-landing-dark',true)
  await viewport(390,844)
  await layoutCheck('landing mobile')
  await screen('03-landing-mobile',true)
  await viewport(1440,900)
  if(portraitAvailable){
    phase='portrait-profile'
    await navigate(localOrigin+'/mentors/al-jurjani/','/mentors/al-jurjani/')
    await checkPortrait('profile Jurjani portrait')
    await layoutCheck('portrait profile')
    await screen('09-jurjani-profile')
  }
  phase='reference-library'
  await navigate(localOrigin+'/library/','/library/')
  await waitFor(()=>evaluate(hasText('مكتبة النصوص والمراجع')),'reference library')
  assert.equal(await evaluate('document.querySelectorAll("article[id]").length'),8)
  await waitFor(()=>evaluate('!!document.querySelector("input[name=bayan-reading]")'),'reading controls')
  await waitFor(async()=>{
    await evaluate('document.querySelector("input[name=bayan-reading]").click()')
    return evaluate('[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="تحقق من قراءتك"&&!b.disabled)')
  },'reading choice interaction')
  await clickButton('تحقق من قراءتك')
  await waitFor(()=>evaluate(hasText('قراءة موفقة')),'source reading feedback')
  await layoutCheck('reference library desktop')
  await screen('14-reference-library',true)
  await viewport(390,844)
  await layoutCheck('reference library mobile')
  await screen('15-reference-library-mobile',true)
  await viewport(1440,900)
  phase='assistant'
  await navigate(grant,'/assistant/')
  await waitFor(()=>evaluate(hasText('عرض محلي محمي · محاكاة متكاملة')),'protected rehearsal label')
  await waitFor(()=>evaluate('document.documentElement.dataset.theme==="dark"'),'persisted theme')
  await clickButton('ما معنى النهر في المشهد؟')
  await waitFor(()=>evaluate(hasText('الشاهد التجريبي')),'validated assistant reply')
  await layoutCheck('assistant desktop')
  await screen('04-assistant-dark')
  await viewport(390,844)
  await layoutCheck('assistant mobile')
  await screen('05-assistant-mobile')
  await viewport(1440,900)
  // Fresh instance for the full ten-call scripted council journey.
  await command('Page.navigate',{url:'about:blank'})
  await app.close();app=undefined
  const councilGrant=await startApp(index)
  phase='majlis'
  await navigate(councilGrant,'/assistant/')
  await waitFor(()=>evaluate(hasText('عرض محلي محمي · محاكاة متكاملة')),'fresh rehearsal')
  await navigate(localOrigin+'/majlis/?local=1','/majlis/')
  await waitFor(()=>evaluate(hasText('بروفة اصطناعية محددة')),'fixture mode label')
  if(portraitAvailable){
    await checkPortrait('selection Jurjani portrait')
    await screen('10-mentor-selection')
  }
  await clickButton(portraitAvailable?'عبد القاهر الجرجاني':'الجاحظ',true)
  await clickButton('ابدأ التمرين المحدد')
  if(portraitAvailable){
    await checkPortrait('council Jurjani portrait')
    await screen('11-jurjani-council')
  }
  await clickButton('أنا مستعد')
  const stages=['المعرفة السابقة','الملاحظة','التحليل','الاستنتاج','المراجعة','التأمل']
  for(const stage of stages){
    await waitFor(()=>evaluate('document.querySelector("[aria-current=step]")?.textContent.trim()==='+JSON.stringify(stage)),'guided stage '+stage)
    if(stage==='التحليل'){
      await layoutCheck('guided desktop')
      await screen('06-majlis-analysis')
    }
    await clickButton('استخدام المثال الاصطناعي')
    await clickButton('أرسل المشاركة')
  }
  await waitFor(()=>evaluate(hasText('ملخص المجلس')),'completed council')
  await layoutCheck('guided summary')
  await screen('07-majlis-summary')
  await viewport(390,844)
  await layoutCheck('guided mobile')
  await screen('08-majlis-mobile')
  // Exercise the live-mode UI contract without credentials or external inference.
  // This additional server is entirely scripted, including its usage reports.
  await command('Page.navigate',{url:'about:blank'})
  await app.close();app=undefined
  phase='protected-live-contract'
  const live=createLivePreviewRuntime(deliveryPreviewProvider,4,Date.now()+120000)
  const liveLocal=await localAssistantApp({root:resolve('out'),index,provider:live.provider,mode:'groq',livePreview:live})
  app=liveLocal.app
  await app.listen({host:'127.0.0.1',port:3102})
  await viewport(1440,900)
  await navigate(liveLocal.launchUrl,'/assistant/')
  await waitFor(()=>evaluate(hasText('اختبار حي محمي · Groq')),'live mode label')
  assert.equal(await evaluate('document.querySelector("#assistant-message")?.readOnly'),true)
  await clickButton('ما معنى النهر في المشهد؟')
  await waitFor(()=>evaluate(hasText('الشاهد التجريبي')),'simulated live adapter reply')
  await layoutCheck('protected live assistant contract')
  await screen('12-live-contract-mocked-assistant')
  await navigate(localOrigin+'/majlis/?local=1','/majlis/')
  await waitFor(()=>evaluate(hasText('تقييم حي محمي عبر Groq')),'live guided mode label')
  await clickButton('الجاحظ',true)
  await clickButton('ابدأ التمرين المحدد')
  await clickButton('أنا مستعد')
  await waitFor(()=>evaluate('document.querySelector("[aria-current=step]")?.textContent.trim()==="المعرفة السابقة"'),'live prior')
  await clickButton('استخدام المثال الاصطناعي')
  assert.equal(await evaluate('document.querySelector("fieldset textarea")?.readOnly'),true)
  await clickButton('أرسل المشاركة')
  await waitFor(()=>evaluate('document.querySelector("[aria-current=step]")?.textContent.trim()==="الملاحظة"'),'live observation')
  await clickButton('استخدام المثال الاصطناعي')
  await clickButton('أرسل المشاركة')
  await waitFor(()=>evaluate('document.querySelector("[aria-current=step]")?.textContent.trim()==="التحليل"'),'live analysis')
  assert.deepEqual(live.status(),{remaining:0,stopped:true})
  await layoutCheck('protected live guided contract')
  await screen('13-live-contract-mocked-council')
  await clickButton('إنهاء الاختبار وتسجيل الخروج')
  await waitFor(()=>evaluate('location.pathname==="/"'),'live logout')
  assert.equal(errors.length,0,'Uncaught browser exceptions')
  console.log('PROTECTED_LIVE_BROWSER_CONTRACT_PASS (scripted transport only)')
  console.log('DELIVERY_BROWSER_QA_PASS: RTL, desktop/mobile, theme toggle, reduced-motion preference, assistant and full scripted council')
}catch(error){
  console.error('DELIVERY_BROWSER_QA_FAIL: '+phase+' — '+(error instanceof Error?error.message:'unknown'))
  process.exitCode=1
}finally{
  for(const p of pending.values())clearTimeout(p.timer)
  ws?.close()
  chrome?.kill()
  await app?.close()
  await rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200})
}
