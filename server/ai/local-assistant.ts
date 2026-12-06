import { registerGuidedMajlis, registerScopedGuidedMajlis, makeGuidedState } from './guided-routes.ts'
import Fastify from 'fastify'
import type { FastifyRequest } from 'fastify'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from './compile.ts'
import { loadIndex } from './retrieval.ts'
import { createInternalPipeline } from './app.ts'
import { Failure, session, createPipeline } from './pipeline.ts'
import { configuredProvider, mockProvider } from './providers.ts'
import type { Provider } from './dialogue.ts'
import { createProtectedSyntheticIntegration, deliveryPreviewProvider, allowsSyntheticGeneral, allowsSyntheticGuided } from './protected-integration.ts'
import { prepareLivePreview } from './live-preview.ts'
import type { LivePreviewRuntime } from './live-preview.ts'
import { allowedLocalPrompt, localOrigin } from '../../src/lib/jalees/local-assistant.ts'

const host = new URL(localOrigin).host
const principal = 'internal-tester'
const nonce = () => randomBytes(16).toString('hex')
const secureEqual = (a:string,b:string) => a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b))
const mime:Record<string,string> = {
  '.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif',
  '.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff',
}
const epochSchema={type:'string',pattern:'^[a-f0-9]{32}$'}
type Message={epoch:string;id:string;revision:number;text:string}
type Options={root:string;index:ReturnType<typeof loadIndex>;provider:Provider;mode:'mock'|'groq';dynamicMock?:boolean;deliveryPreview?:boolean;livePreview?:LivePreviewRuntime;metrics?:(sample:Record<string,number|string|boolean|null>)=>void}

/** Single-operator, synthetic-only loopback QA server; not a production auth mechanism. */
export async function localAssistantApp(options:Options){
  if(!options.index.syntheticOnly) throw Error('Local assistant requires a synthetic index')
  if(options.dynamicMock && (options.mode!=='mock' || options.provider!==mockProvider))
    throw Error('Dynamic input requires the built-in mock provider')
  if(options.deliveryPreview&&(options.mode!=='mock'||options.dynamicMock||options.provider!==mockProvider))throw Error('Delivery rehearsal requires built-in mock only')
  if(options.livePreview&&(options.mode!=='groq'||options.dynamicMock||options.deliveryPreview||options.provider!==options.livePreview.provider))throw Error('Invalid protected live preview configuration')
  const root=await realpath(options.root)
  if(!(await stat(join(root,'assistant','index.html'))).isFile()) throw Error('Build the static assistant first')
  const app=Fastify({logger:false,bodyLimit:8192,requestTimeout:8000,connectionTimeout:10000,
    ajv:{customOptions:{removeAdditional:false,coerceTypes:false}}})
  const grant=nonce()+nonce()
  const browserSecret=nonce()+nonce()
  let claimed=false,everClaimed=false
  const live=options.livePreview
  const expires=Math.min(Date.now()+2*60*60*1000,live?.expiresAt??Infinity)
  const accessAbort=new AbortController()
  app.addHook('onClose',async()=>{accessAbort.abort();live?.close()})
  let epoch=nonce()
  const makeState=()=>session(principal,'pilot',0,{mode:'general',domain:'literature',mentor:''})
  let state=makeState()
  const integration=live??(options.deliveryPreview?createProtectedSyntheticIntegration(deliveryPreviewProvider):undefined)
  const guided=makeGuidedState(epoch)
  const handle=integration?createPipeline({index:options.index,provider:integration.provider,timeout:live?25000:4500,syntheticConversation:true,policy:({principal:owner})=>({allow:owner===principal}),inputBudget:16384,inputTokens:4096,outputBudget:512,outputBytes:4096,countTokens:text=>Buffer.byteLength(text,'utf8'),metrics:options.metrics}):createInternalPipeline(options)
  const snapshot=()=>({epoch,revision:state.revision,mode:live?'protected-groq':integration?'delivery-mock':options.dynamicMock?'dynamic-mock':options.mode,...(live?{liveBudget:live.status()}: {})})
  app.addHook('onRequest',async(req,reply)=>{
    reply.header('cache-control','private, no-store').header('referrer-policy','no-referrer').header('x-content-type-options','nosniff')
    if(req.headers.host!==host || (req.headers.origin && req.headers.origin!==localOrigin)) throw new Failure(403)
  })
  function authorize(req:FastifyRequest){
    const credentials=(req.headers.cookie??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith('jalees_local='))
    const secret=credentials.length===1?credentials[0].slice('jalees_local='.length):''
    if(!claimed || Date.now()>expires || !/^[a-f0-9]{64}$/.test(secret) || !secureEqual(secret,browserSecret) ||
       (req.method==='POST' && req.headers.origin!==localOrigin)) throw new Failure(403)
  }
  if(integration)registerScopedGuidedMajlis(app,req=>{authorize(req);return {owner:principal,epoch,guided,...(live?{signal:AbortSignal.any([accessAbort.signal,live.signal])}:{})}},integration.assessment,allowsSyntheticGuided,live?'local-trial':'standard',live?()=>live.status():undefined)
  else if(options.dynamicMock) registerGuidedMajlis(app,authorize,principal,()=>epoch)
  app.setErrorHandler((error,_req,reply)=>{
    const status=error && typeof error==='object' && 'statusCode' in error && typeof error.statusCode==='number' ? error.statusCode : 503
    const code=error instanceof Failure?error.status:status>=400 && status<500?status:503
    if(live&&[408,422,502,503].includes(code))live.stop()
    reply.code(code).send({kind:code===502?'invalid_generation':code===429?'quota_exhausted':code===408?'timeout':'rejected'})
  })
  app.get<{Params:{grant:string}}>('/__jalees/enter/:grant',async(req,reply)=>{
    if(everClaimed || Date.now()>expires || !/^[a-f0-9]{64}$/.test(req.params.grant) || !secureEqual(req.params.grant,grant)) throw new Failure(403)
    claimed=true;everClaimed=true
    return reply.header('set-cookie','jalees_local='+browserSecret+'; Path=/__jalees; HttpOnly; SameSite=Strict; Max-Age='+Math.max(0,Math.floor((expires-Date.now())/1000)))
      .code(303).header('location','/assistant/?local=1').send()
  })
  app.get('/__jalees/status',async(req)=>{authorize(req);return snapshot()})
  if(live)app.post('/__jalees/logout',{schema:{body:{type:'object',additionalProperties:false,properties:{}}}},async(req,reply)=>{
    authorize(req);live.close();accessAbort.abort();claimed=false
    return reply.header('set-cookie','jalees_local=; Path=/__jalees; HttpOnly; SameSite=Strict; Max-Age=0').send({closed:true})
  })
  app.post<{Body:{epoch:string}}>('/__jalees/reset',{schema:{body:{type:'object',additionalProperties:false,required:['epoch'],properties:{epoch:epochSchema}}}},async(req)=>{
    authorize(req)
    if(req.body.epoch!==epoch || state.busy || (integration&&guided.session?.isBusy())) throw new Failure(409)
    epoch=nonce()
    state=makeState()
    return snapshot()
  })
  app.post<{Body:Message}>('/__jalees/message',{schema:{body:{type:'object',additionalProperties:false,
    required:['epoch','id','revision','text'],properties:{epoch:epochSchema,id:{type:'string',pattern:'^[a-zA-Z0-9_-]{1,80}$'},
      revision:{type:'integer',minimum:0},text:{type:'string',maxLength:1000}}}}},async(req,reply)=>{
    authorize(req)
    if(req.body.epoch!==epoch) throw new Failure(409)
    if(!req.body.text.trim() || (!options.dynamicMock && !(integration?allowsSyntheticGeneral(req.body.text):allowedLocalPrompt(req.body.text)))) throw new Failure(403)
    const controller=new AbortController()
    const cancel=()=>controller.abort(new Failure(408))
    reply.raw.once('close',cancel)
    const {id,revision,text}=req.body
    try{return await handle({principal,state,request:{id,revision,text,op:'message'},signal:live?AbortSignal.any([controller.signal,accessAbort.signal,live.signal]):controller.signal})}
    finally{reply.raw.off('close',cancel)}
  })
  app.get('/*',async(req,reply)=>{
    try{
      const pathname=decodeURIComponent(new URL(req.url,localOrigin).pathname)
      if(pathname.startsWith('/__jalees') || /[\\:\u0000]/u.test(pathname) || pathname.split('/').some(s=>s==='..'||s.startsWith('.'))) throw new Failure(404)
      const requested=pathname.endsWith('/')?pathname+'index.html':pathname
      if(!mime[extname(requested)]) throw new Failure(404)
      const candidate=await realpath(resolve(root,'.'+requested))
      const rel=relative(root,candidate)
      if(!rel || isAbsolute(rel) || rel==='..' || rel.startsWith('..'+sep) || !(await stat(candidate)).isFile()) throw new Failure(404)
      return reply.type(mime[extname(requested)]).send(createReadStream(candidate))
    }catch{throw new Failure(404)}
  })
  return {app,launchUrl:localOrigin+'/__jalees/enter/'+grant}
}

export async function launchLocalAssistant(env:NodeJS.ProcessEnv){
  if(env.AI_LOCAL_ASSISTANT!=='true' || env.AI_INTERNAL_TEST!=='true' || env.AI_ADULT_SYNTHETIC_TEST!=='true' ||
      env.CI || env.NODE_ENV==='production' || env.NODE_ENV==='test') throw Error('Local assistant disabled')
  const mode=env.AI_PROVIDER??'mock'
  if(mode!=='mock'&&mode!=='groq') throw Error('Unknown provider')
  const dynamicMock=env.AI_LOCAL_DYNAMIC_MOCK==='true'
  if(dynamicMock && mode!=='mock') throw Error('Dynamic input requires mock mode')
  const deliveryPreview=env.AI_LOCAL_DELIVERY_PREVIEW==='true'
  if(deliveryPreview&&(mode!=='mock'||dynamicMock||env.AI_LIVE!=='false'||env.GROQ_API_KEY||env.GROQ_MODEL))throw Error('Delivery rehearsal requires mock-only configuration and no Groq credentials')
  const liveRequested=env.JALEES_LIVE_PREVIEW==='true'
  if(mode==='groq'&&!liveRequested)throw Error('Protected live preview requires a fresh single-use approval')
  if(!liveRequested&&Object.keys(env).some(k=>k.startsWith('JALEES_LIVE_PREVIEW')&&env[k]))throw Error('Unexpected live preview flags')
  const livePreview=liveRequested?await prepareLivePreview(env):undefined
  const provider=livePreview?.provider??configuredProvider(env)
  const dir=await mkdtemp(join(tmpdir(),'jalees-local-'))
  try{
    const path=join(dir,'pilot.json')
    await compile(fileURLToPath(new URL('../../knowledge/synthetic/pilot/',import.meta.url)),path)
    const {app,launchUrl}=await localAssistantApp({root:fileURLToPath(new URL('../../out/',import.meta.url)),index:loadIndex(path),provider,mode,dynamicMock,deliveryPreview,livePreview})
    app.addHook('onClose',async()=>{await rm(dir,{recursive:true,force:true})})
    try{await app.listen({host:'127.0.0.1',port:3102})}
    catch(error){await app.close();throw error}
    return {app,launchUrl,mode:livePreview?'protected-groq':deliveryPreview?'delivery-mock':mode}
  }catch(error){livePreview?.close();await rm(dir,{recursive:true,force:true});throw error}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const {app,launchUrl,mode}=await launchLocalAssistant(process.env)
    console.log('JALEES local synthetic assistant ('+mode+')')
    console.log('Open once in your own browser; do not share this local launch URL:')
    console.log(launchUrl)
    const stop=()=>{void app.close().catch(()=>{process.exitCode=1})}
    process.once('SIGINT',stop)
    process.once('SIGTERM',stop)
  }catch{console.error('Local assistant could not start. Check build, local flags, provider settings and port 3102.');process.exitCode=1}
}
