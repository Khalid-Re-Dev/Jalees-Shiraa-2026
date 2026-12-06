import Fastify from 'fastify'
import type { FastifyRequest } from 'fastify'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from './compile.ts'
import { loadIndex } from './retrieval.ts'
import { createPipeline, Failure, session } from './pipeline.ts'
import { syntheticConversationProvider } from './conversation.ts'
import { createProviderAdapter } from './provider-adapter.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import type { Provider } from './dialogue.ts'
import { createProtectedSyntheticIntegration, allowsSyntheticGeneral, allowsSyntheticGuided } from './protected-integration.ts'
import { makeGuidedState, registerScopedGuidedMajlis } from './guided-routes.ts'
import { readStagingConfig } from './staging-config.ts'
import { createOpenEducationHandler, allowsOpenGuided } from './open-education.ts'
import type { HostedLiveGate } from './hosted-live-grant.ts'
import { createIdentityProvider, readIdentityConfig, IdentityFailure } from './identity.ts'
import type { IdentityGrant, IdentityProvider } from './identity.ts'
import { durableTurn, guardedOpen } from './checkpoint-repository.ts'
import { connectCheckpointRepository, readCheckpointConfig } from './checkpoint-postgres.ts'
import type { Checkpoint, CheckpointRepository, CheckpointRef } from './checkpoint-repository.ts'

const cookieName='__Host-jalees_staging'
const ttl=7200000
const nonce=()=>randomBytes(16).toString('hex')
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest()
const cookie=(value:string,age:number)=>cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age
const mime:Record<string,string>={
  '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif',
  '.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff'
}
const epochSchema={type:'string',pattern:'^[a-f0-9]{32}$'}
const body=(properties:Record<string,unknown>)=>({body:{type:'object',additionalProperties:false,required:Object.keys(properties),properties}})
const makeState=(owner:string)=>session(owner,'pilot',0,{mode:'general',domain:'literature',mentor:''})
type Rate={until:number;count:number}
type Access={owner:string;epoch:string;expires:number;state:ReturnType<typeof makeState>;
  guided:ReturnType<typeof makeGuidedState>;abort:AbortController;rate:Rate;identity?:IdentityGrant;checkpoint?:Checkpoint;busy?:boolean;openUncertain?:boolean}
type Options={config:ReturnType<typeof readStagingConfig>;root:string;index:ReturnType<typeof loadIndex>;clock?:()=>number;identityProvider?:IdentityProvider;checkpointRepository?:CheckpointRepository;syntheticAssessmentTransport?:CompletionTransport;offlineIntegrationProvider?:Provider;hostedLive?:HostedLiveGate}
type Message={epoch:string;id:string;revision:number;text:string}

const accessPage=(active:boolean,identityMode:boolean,persistent:boolean)=>'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>جليس — اختبار محمي</title><style>body{font-family:system-ui,sans-serif;background:#f8eee2;color:#06333d;max-width:32rem;margin:4rem auto;padding:1rem;line-height:1.7}input,button{font:inherit;margin:.5rem 0}input[type=password]{width:100%;box-sizing:border-box;padding:.5rem}button{padding:.5rem 1rem}a{color:inherit}</style><main><h1>جليس — بيئة اختبار محمية</h1><p>للمختبرين البالغين المصرح لهم فقط. جميع الإجابات والتمارين اصطناعية. لا تدخل بيانات شخصية أو بيانات طلاب. الجلسة الحوارية مؤقتة وتنتهي خلال ساعتين كحد أقصى أو عند إعادة تشغيل الخدمة.</p>'+
  (persistent?'<p>يُحفظ تقدم الاختبار فقط لمدة إتاحة تصل إلى 24 ساعة: المرحلة والعدادات ومعرّف التمرين، لا نص المحادثة. تسجيل الخروج أو بدء محادثة جديدة لا يحذف التقدم المحفوظ. تنتهي إتاحته عند انتهاء المدة، والحذف الفعلي عبر عمليات الاختبار المخصصة؛ لا تتوفر استعادة نص المحادثة.</p>':'')+
  (active?'<p><a href="/assistant/">متابعة الاختبار</a></p><form method="post" action="/__jalees/logout"><button>تسجيل الخروج وإنهاء الجلسة</button></form>':
  '<form method="post" action="/__jalees/login"><label for="secret">رمز الدخول</label><input id="secret" name="secret" type="password" autocomplete="off" maxlength="64" required>'+ (identityMode?'<p><label for="email">بريد حساب الاختبار</label><input id="email" name="email" type="email" autocomplete="username" maxlength="254" required></p><p><label for="password">كلمة مرور الحساب</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="256" required></p>':'')+'<label><input type="checkbox" name="adult" value="yes" required> أؤكد أنني بالغ وسأستخدم بيانات اصطناعية فقط.</label><p><button type="submit">دخول</button></p></form>')+'</main></html>'

/** Dedicated protected synthetic staging boundary; never launches the loopback QA app. */
export async function stagingApp({config,root:directory,index,clock=Date.now,identityProvider,checkpointRepository,syntheticAssessmentTransport,offlineIntegrationProvider,hostedLive}:Options){
  if(hostedLive&&(identityProvider||checkpointRepository||syntheticAssessmentTransport||offlineIntegrationProvider||hostedLive.origin!==config.origin))throw Error('Hosted live preview is isolated from accounts, storage and mock injection')
  // Trusted in-process injection only: launchStaging never selects this profile.
  if(offlineIntegrationProvider&&(identityProvider||checkpointRepository||syntheticAssessmentTransport))throw Error('Offline integration cannot use accounts, storage or another assessment transport')
  if(syntheticAssessmentTransport&&(identityProvider||checkpointRepository))throw Error('Assessment experiment cannot use accounts or durable storage')
  if(checkpointRepository && !identityProvider)throw Error('Persistent progress requires verified test identity')
  if(!index.syntheticOnly || config.accessDigest.length!==32)throw Error('Invalid protected staging inputs')
  const root=await realpath(directory)
  if(!(await stat(join(root,'assistant','index.html'))).isFile())throw Error('Build the static assistant first')
  const host=new URL(config.origin).host
  const app=Fastify({logger:false,bodyLimit:8192,requestTimeout:hostedLive?30000:8000,connectionTimeout:hostedLive?35000:10000,
    ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}})
  const access=new Map<string,Access>()
  const loginRate:Rate={until:0,count:0},globalRate:Rate={until:0,count:0}
  function charge(rate:Rate,limit:number){
    const now=clock()
    if(rate.until<=now){rate.until=now+60000;rate.count=0}
    if(++rate.count>limit)throw new Failure(429)
  }
  function revoke(key:string){
    const value=access.get(key)
    access.delete(key)
    value?.abort.abort(new Failure(403))
    if(value)hostedLive?.revoke(value.owner)
  }
  function prune(){
    for(const [key,value] of access)if(value.expires<=clock())revoke(key)
  }
  function credential(req:FastifyRequest){
    const cookies=(req.headers.cookie??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName+'='))
    const token=cookies.length===1?cookies[0].slice(cookieName.length+1):''
    return /^[a-f0-9]{64}$/.test(token)?hash(token).toString('hex'):''
  }
  function lookup(req:FastifyRequest){
    prune()
    return access.get(credential(req))
  }
  function authorize(req:FastifyRequest){
    const value=lookup(req)
    if(!value)throw new Failure(403)
    return value
  }
  async function verifyAccess(req:FastifyRequest,value:Access){
    if(!identityProvider)return
    if(!value.identity)throw new Failure(403)
    try{
      const identity=await identityProvider.verify(value.identity.token)
      if(identity.subject!==value.identity.identity.subject || identity.sessionId!==value.identity.identity.sessionId || lookup(req)!==value)throw new Failure(403)
    }catch(error){
      if((error instanceof IdentityFailure || error instanceof Failure) && error.status===403)revoke(credential(req))
      throw error
    }
  }
  const openEducation=hostedLive?.profile==='open-education'
  const integration=offlineIntegrationProvider?createProtectedSyntheticIntegration(offlineIntegrationProvider):undefined
  const handle=createPipeline({index,provider:hostedLive?.provider??integration?.provider??createProviderAdapter(r=>syntheticConversationProvider(r.messages.map(m=>({...m})),r.maxTokens,r.signal)),syntheticConversation:true,timeout:hostedLive?25000:4500,policy:({principal})=>({allow:[...access.values()].some(a=>a.owner===principal && a.expires>clock())}),
    inputBudget:16384,inputTokens:4096,outputBudget:512,outputBytes:4096,countTokens:text=>Buffer.byteLength(text,'utf8')})
  const openHandle=openEducation&&hostedLive?createOpenEducationHandler(hostedLive.provider):undefined
  const snapshot=(value:Access)=>({epoch:value.epoch,revision:value.state.revision,mode:openEducation?'staging-education' as const:hostedLive?'staging-groq' as const:'staging-mock' as const,...(hostedLive?{liveBudget:hostedLive.status()}:{}),...(integration?{integrationMode:'offline-contract' as const}:{}),...(checkpointRepository?{progressAvailable:true as const}:{}) ,...(value.openUncertain?{openUncertain:true as const}:{})})
  app.addHook('onClose',async()=>{for(const key of access.keys())revoke(key);hostedLive?.close()})
  app.addContentTypeParser('application/x-www-form-urlencoded',{parseAs:'string'},(_req,value,done)=>done(null,value))
  app.setErrorHandler((error,_req,reply)=>{
    const status=error instanceof Failure || error instanceof IdentityFailure?error.status:
      error && typeof error==='object' && 'statusCode' in error && typeof error.statusCode==='number' && error.statusCode>=400 && error.statusCode<500?error.statusCode:503
    if(hostedLive&&[408,422,502,503].includes(status))hostedLive.stop()
    reply.code(status).send({kind:status===429?'quota_exhausted':status===408?'timeout':status===502?'invalid_generation':'rejected'})
  })
  app.addHook('onRequest',async(req,reply)=>{
    // Native same-origin POST forms need a non-null Origin; never send a referrer cross-origin.
    reply.header('cache-control','private, no-store').header('referrer-policy','same-origin')
      .header('x-content-type-options','nosniff').header('x-frame-options','DENY')
      .header('x-robots-tag','noindex, nofollow, noarchive')
      .header('content-security-policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
    const path=req.url.split('?')[0]
    if(req.headers.origin && req.headers.origin!==config.origin)throw new Failure(403)
    // Minimal platform health endpoint; no application state or credentials.
    if(req.method==='GET' && path==='/healthz')return
    if(req.headers.host!==host || !['GET','HEAD','POST'].includes(req.method) ||
       (req.method==='POST' && req.headers.origin!==config.origin))throw new Failure(403)
    if(path==='/__jalees/login' && req.method==='GET')return
    if(path==='/__jalees/login' && req.method==='POST'){charge(loginRate,10);return}
    const value=lookup(req)
    if(!value){
      if(req.method==='GET' && !path.startsWith('/__jalees') && req.headers.accept?.includes('text/html')){
        return reply.code(303).header('location','/__jalees/login').send()
      }
      throw new Failure(403)
    }
    if(hostedLive&&!hostedLive.active(value.owner)&&path!=='/__jalees/live'&&path!=='/__jalees/logout'){
      if(req.method==='GET'&&!path.startsWith('/__jalees')&&req.headers.accept?.includes('text/html'))return reply.code(303).header('location','/__jalees/live').send()
      throw new Failure(403)
    }
    // Revocation must remain available even after a request quota is exhausted.
    if(path.startsWith('/__jalees') && !(path==='/__jalees/logout' && req.method==='POST')){
      charge(globalRate,240);charge(value.rate,60)
      await verifyAccess(req,value)
    }
  })
  app.get('/healthz',async()=>({ok:true}))
  app.get('/__jalees/login',async(req,reply)=>reply.type('text/html; charset=utf-8')
    .header('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    .send(hostedLive?accessPage(!!lookup(req),false,false).replace('جميع الإجابات والتمارين اصطناعية.','المحادثة الحية للبالغين بتفويض موقّع. استخدم أمثلة غير شخصية؛ ستُرسل المدخلات التعليمية إلى Groq.').replace('href="/assistant/"','href="/__jalees/live"'):accessPage(!!lookup(req),!!identityProvider,!!checkpointRepository)))
  if(hostedLive){
    app.get('/__jalees/live',async(req,reply)=>{
      const value=authorize(req)
      if(hostedLive.active(value.owner))return reply.code(303).header('location','/assistant/').send()
      const challenge=JSON.stringify(hostedLive.challenge(value.owner))
      return reply.type('text/html; charset=utf-8').header('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'").send('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تفويض جليس الحي</title><style>body{font-family:system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:1rem;line-height:1.7;background:#f8eee2;color:#06333d}textarea{width:100%;box-sizing:border-box}button{font:inherit}</style><main><h1>تفويض العرض الحي المحمي</h1><p>لا يوجد اتصال بالنموذج قبل قبول تفويض موقّع لهذا التشغيل. انسخ تحدي التفويض إلى ملف محلي، ووقّعه خارج الخادم بعد تحقق الأهلية والحصة. لا تدخل مفتاح Groq هنا.</p><label>تحدي التشغيل<textarea readonly dir="ltr" rows="6">'+challenge+'</textarea></label><form method="post" action="/__jalees/live"><label>التفويض الموقّع<textarea name="grant" dir="ltr" rows="5" maxlength="2048" required></textarea></label><button type="submit">تفعيل التجربة المحدودة</button></form><form method="post" action="/__jalees/logout"><button type="submit">خروج</button></form></main></html>')
    })
    app.post('/__jalees/live',async(req,reply)=>{
      const value=authorize(req)
      if(typeof req.body!=='string'||req.body.length>4096)throw new Failure(400)
      const form=new URLSearchParams(req.body)
      if([...form.keys()].join()!=='grant')throw new Failure(400)
      hostedLive.activate(value.owner,form.get('grant')??'')
      return reply.code(303).header('location','/assistant/').send()
    })
  }
  app.post('/__jalees/login',async(req,reply)=>{
    if(typeof req.body!=='string' || req.body.length>2048)throw new Failure(400)
    const form=new URLSearchParams(req.body)
    const secret=form.get('secret')??''
    if([...form.keys()].sort().join(',')!==(identityProvider?'adult,email,password,secret':'adult,secret') || form.get('adult')!=='yes' ||
       !/^[a-f0-9]{64}$/.test(secret) || !timingSafeEqual(hash(secret),config.accessDigest))throw new Failure(403)
    prune()
    const prior=credential(req)
    if(hostedLive&&(!hostedLive.canLogin()||(access.size&&!access.has(prior))))throw new Failure(403)
    if(access.size>=8 && !access.has(prior))throw new Failure(429)
    const identity=identityProvider?await identityProvider.login(form.get('email')??'',form.get('password')??''):undefined
    // Recheck the cap after network I/O; never attach a new account to old conversation state.
    prune()
    if(access.size>=8 && !access.has(prior)){
      if(identity)await identityProvider?.logout(identity.token).catch(()=>{})
      throw new Failure(429)
    }
    const remaining=identity?Math.min(ttl,identity.identity.expiresAt-clock()):ttl
    if(remaining<1000){if(identity)await identityProvider?.logout(identity.token).catch(()=>{});throw new Failure(403)}
    const previous=access.get(prior)?.identity
    revoke(prior)
    if(previous)await identityProvider?.logout(previous.token).catch(()=>{})
    // No await between the final capacity check and insertion.
    prune()
    if(hostedLive&&(!hostedLive.canLogin()||access.size))throw new Failure(403)
    if(access.size>=8){if(identity)await identityProvider?.logout(identity.token).catch(()=>{});throw new Failure(429)}
    const token=randomBytes(32).toString('hex')
    const owner=randomUUID(),epoch=nonce()
    access.set(hash(token).toString('hex'),{owner,epoch,expires:Math.min(clock()+remaining,identity?.identity.expiresAt??Infinity),state:makeState(owner),
      guided:makeGuidedState(epoch),abort:new AbortController(),rate:{until:0,count:0},identity})
    return reply.header('set-cookie',cookie(token,Math.floor(remaining/1000))).code(303).header('location',hostedLive?'/__jalees/live':'/assistant/').send()
  })
  app.post('/__jalees/logout',async(req,reply)=>{
    const value=authorize(req);revoke(credential(req))
    reply.header('set-cookie',cookie('',0))
    if(hostedLive&&req.headers['content-type']?.startsWith('application/json'))return reply.send({closed:true})
    if(value.identity && identityProvider){
      try{await identityProvider.logout(value.identity.token)}catch{return reply.code(503).send({kind:'local_logout_complete_remote_unconfirmed'})}
    }
    return reply.code(303).header('location','/__jalees/login').send()
  })
  app.get('/__jalees/status',async req=>snapshot(authorize(req)))
  app.post<{Body:{epoch:string}}>('/__jalees/reset',{schema:body({epoch:epochSchema})},async req=>{
    const value=authorize(req)
    if(req.body.epoch!==value.epoch || value.busy || value.state.busy || value.guided.busy || value.guided.session?.isBusy())throw new Failure(409)
    value.epoch=nonce();value.state=makeState(value.owner);value.guided=makeGuidedState(value.epoch);value.checkpoint=undefined;value.openUncertain=false
    return snapshot(value)
  })
  app.post<{Body:Message}>('/__jalees/message',{schema:body({epoch:epochSchema,id:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,80}$'},
    revision:{type:'integer',minimum:0},text:{type:'string',maxLength:1000}})},async(req,reply)=>{
    const value=authorize(req)
    if(req.body.epoch!==value.epoch || value.busy)throw new Failure(409)
    if((integration||(hostedLive&&!openEducation))&&!allowsSyntheticGeneral(req.body.text))throw new Failure(403)
    const controller=new AbortController()
    const cancel=()=>controller.abort(new Failure(408))
    reply.raw.once('close',cancel)
    const {id,revision,text}=req.body
    try{
      const signal=AbortSignal.any([controller.signal,value.abort.signal,...(hostedLive?[hostedLive.assertActive(value.owner).signal]:[])])
      const request={id,revision,text,op:'message' as const}
      let result
      if(checkpointRepository){
        const actor=value.identity?.identity
        if(!actor)throw new Failure(403)
        value.busy=true
        try{
          if(!value.checkpoint){
            if(revision!==0 || value.state.revision!==0)throw new Failure(409)
            await verifyAccess(req,value);signal.throwIfAborted()
            value.checkpoint=await guardedOpen(value,checkpointRepository,actor,{kind:'general'})
          }
          const next=structuredClone(value.state)
          result=await durableTurn({repository:checkpointRepository,actor,checkpoint:value.checkpoint,
            revision,request:id,payload:[text],signal,verify:()=>verifyAccess(req,value),liveRevision:()=>value.state.revision,
            work:async persist=>{
              const reply=await handle({principal:value.owner,state:next,request,signal})
              if(next.revision!==revision+1)throw new Failure(409)
              await persist({stage:null,attempts:0,hints:0,complete:false})
              value.state=next
              return reply
            },replay:()=>handle({principal:value.owner,state:value.state,request,signal}),saved:c=>{value.checkpoint=c}})
          await verifyAccess(req,value)
          if(authorize(req)!==value)throw new Failure(403)
          return result
        }finally{value.busy=false}
      }
      result=await (openHandle??handle)({principal:value.owner,state:value.state,request,signal})
      await verifyAccess(req,value)
      if(authorize(req)!==value || req.body.epoch!==value.epoch)throw new Failure(403)
      return result
    }finally{reply.raw.off('close',cancel)}
  })
  registerScopedGuidedMajlis(app,req=>{
    const value=authorize(req)
    return {owner:value.owner,epoch:value.epoch,guided:value.guided,signal:hostedLive?AbortSignal.any([value.abort.signal,hostedLive.assertActive(value.owner).signal]):value.abort.signal,verifyDelivery:()=>verifyAccess(req,value),
      persistence:checkpointRepository&&value.identity?{repository:checkpointRepository,actor:value.identity.identity,verify:()=>verifyAccess(req,value)}:undefined}
  },hostedLive?.assessment??integration?.assessment??syntheticAssessmentTransport,openEducation?allowsOpenGuided:(integration||hostedLive)?allowsSyntheticGuided:undefined,hostedLive?'local-trial':'standard',hostedLive?()=>hostedLive.status():undefined,openEducation)
  // Archived progress only; no transcript or reconstruction of evaluator state.
  if(checkpointRepository){
    const refSchema={type:'string',pattern:'^[0-9a-fA-F-]{36}$'}
    app.get('/__jalees/progress',async req=>{
      const value=authorize(req)
      if(!value.identity)throw new Failure(403)
      const checkpoints=await checkpointRepository.list(value.identity.identity)
      await verifyAccess(req,value)
      return {checkpoints,resumeMode:'progress-only',attachedIds:[value.checkpoint?.id,value.guided.checkpoint?.id].filter((id):id is string=>!!id)}
    })
    app.post<{Body:CheckpointRef}>('/__jalees/progress/delete',{schema:body({id:refSchema,epoch:refSchema,revision:{type:'integer',minimum:0,maximum:160}})},async req=>{
      const value=authorize(req)
      if(!value.identity)throw new Failure(403)
      if(value.busy||value.guided.busy||value.checkpoint?.id===req.body.id||value.guided.checkpoint?.id===req.body.id)throw new Failure(409)
      await checkpointRepository.remove(value.identity.identity,req.body)
      await verifyAccess(req,value)
      return {deleted:true}
    })
    app.post('/__jalees/progress/sweep',async req=>{
      const value=authorize(req)
      if(!value.identity)throw new Failure(403)
      const deleted=await checkpointRepository.sweep(value.identity.identity)
      await verifyAccess(req,value)
      return {deleted}
    })
  }
  app.get('/*',async(req,reply)=>{
    authorize(req)
    try{
      const pathname=decodeURIComponent(req.url.split('?')[0])
      if(!pathname.startsWith('/') || pathname.startsWith('/__jalees') || /[\\:\x00-\x1f\x7f]/u.test(pathname) ||
         pathname.includes('//') || pathname.split('/').some(s=>s.startsWith('.')))throw new Failure(404)
      const directory=!pathname.endsWith('/')&&!extname(pathname)
      const requested=pathname.endsWith('/')?pathname+'index.html':directory?pathname+'/index.html':pathname
      if(!mime[extname(requested)])throw new Failure(404)
      const candidate=await realpath(resolve(root,'.'+requested))
      const rel=relative(root,candidate)
      if(!rel || isAbsolute(rel) || rel==='..' || rel.startsWith('..'+sep) || !(await stat(candidate)).isFile())throw new Failure(404)
      if(directory)return reply.code(308).header('location',encodeURI(pathname)+'/').send()
      return reply.type(mime[extname(requested)]).send(createReadStream(candidate))
    }catch{throw new Failure(404)}
  })
  return app
}

export async function launchStaging(env:NodeJS.ProcessEnv){
  const config=readStagingConfig(env)
  const identityConfig=readIdentityConfig(env)
  const identityProvider=identityConfig?createIdentityProvider(identityConfig):undefined
  const checkpointConfig=readCheckpointConfig(env,identityConfig?.origin)
  const dir=await mkdtemp(join(tmpdir(),'jalees-staging-'))
  let persistence:Awaited<ReturnType<typeof connectCheckpointRepository>>|undefined
  try{
    const path=join(dir,'pilot.json')
    await compile(fileURLToPath(new URL('../../knowledge/synthetic/pilot/',import.meta.url)),path)
    persistence=checkpointConfig?await connectCheckpointRepository(checkpointConfig):undefined
    const app=await stagingApp({config,root:fileURLToPath(new URL('../../out/',import.meta.url)),index:loadIndex(path),identityProvider,checkpointRepository:persistence?.repository})
    app.addHook('onClose',async()=>{await persistence?.close()})
    app.addHook('onClose',async()=>{await rm(dir,{recursive:true,force:true})})
    try{await app.listen({host:'0.0.0.0',port:config.port})}
    catch(error){await app.close();throw error}
    return app
  }catch(error){await persistence?.close().catch(()=>{});await rm(dir,{recursive:true,force:true});throw error}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const app=await launchStaging(process.env)
    console.log('JALEES protected synthetic staging ready')
    const stop=()=>{void app.close().catch(()=>{process.exitCode=1})}
    process.once('SIGINT',stop);process.once('SIGTERM',stop)
  }catch{console.error('Protected staging startup failed. Check dedicated configuration and static build.');process.exitCode=1}
}
