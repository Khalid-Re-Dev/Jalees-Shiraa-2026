import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath,pathToFileURL } from 'node:url'
import { compile } from './compile.ts'
import { loadIndex } from './retrieval.ts'
import { stagingApp } from './staging.ts'
import { readStagingConfig } from './staging-config.ts'

/** Explicit offline committee presentation, using only the existing protected mock gateway.
 * Project credentials remain in Render settings, not passed to any external transport.
 */
export function readCommitteeConfig(env:NodeJS.ProcessEnv){
  if(env.JALEES_COMMITTEE_DEMO!=='true'||env.AI_PROVIDER!=='mock'||env.AI_LIVE!=='false'||env.JALEES_HOSTED_LIVE_PREVIEW!=='false'||env.RENDER!=='true'||env.RENDER_SERVICE_ID!=='srv-dca4ublg1s2s73aivjk0'||env.JALEES_STAGING_ORIGIN!=='https://jalees-shiraa-2026-staging.onrender.com')throw Error('Invalid committee preview configuration')
  // Allowlist only network settings and the protected mock profile; no DB/provider config is used.
  return readStagingConfig({JALEES_DEPLOYMENT_MODE:env.JALEES_DEPLOYMENT_MODE,AI_PROVIDER:env.AI_PROVIDER,AI_LIVE:env.AI_LIVE,AI_ADULT_SYNTHETIC_TEST:env.AI_ADULT_SYNTHETIC_TEST,CI:env.CI,NODE_ENV:env.NODE_ENV,JALEES_STAGING_ORIGIN:env.JALEES_STAGING_ORIGIN,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:env.NEXT_PUBLIC_JALEES_STAGING_ORIGIN,RENDER_EXTERNAL_URL:env.RENDER_EXTERNAL_URL,PORT:env.PORT,JALEES_STAGING_ACCESS_SECRET:env.JALEES_STAGING_ACCESS_SECRET})
}

import { readHostedLiveConfig,hostedLiveGate,HostedStartupFailure } from './hosted-live-grant.ts'

/** Separate launch command; default ai:staging remains mock-only. */
export async function launchHostedLive(env:NodeJS.ProcessEnv){
  const committee=env.JALEES_COMMITTEE_DEMO==='true'
  const config=committee?{base:readCommitteeConfig(env)}:readHostedLiveConfig(env)
  const dir=await mkdtemp(join(tmpdir(),'jalees-hosted-live-')).catch(()=>{throw new HostedStartupFailure('temporary_directory')})
  const gate='key' in config?hostedLiveGate(config):undefined
  try{
    const path=join(dir,'pilot.json')
    await compile(fileURLToPath(new URL('../../knowledge/synthetic/pilot/',import.meta.url)),path).catch(()=>{throw new HostedStartupFailure('compile')})
    const app=await stagingApp({config:config.base,root:fileURLToPath(new URL('../../out/',import.meta.url)),index:loadIndex(path),hostedLive:gate}).catch(()=>{throw new HostedStartupFailure('static_gateway')})
    app.addHook('onClose',async()=>{await rm(dir,{recursive:true,force:true})})
    try{await app.listen({host:'0.0.0.0',port:config.base.port})}
    catch{await app.close();throw new HostedStartupFailure('listener')}
    return app
  }catch(error){gate?.close();await rm(dir,{recursive:true,force:true});throw error}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const app=await launchHostedLive(process.env)
    console.log(process.env.JALEES_COMMITTEE_DEMO==='true'?'JALEES protected committee mock ready (no external inference)':'JALEES hosted synthetic live preview locked until signed grant')
    const stop=()=>{void app.close().catch(()=>{process.exitCode=1})}
    process.once('SIGINT',stop);process.once('SIGTERM',stop)
  }catch(error){console.error('Hosted live preview startup rejected: '+(error instanceof HostedStartupFailure?error.code:'unexpected_startup'));process.exitCode=1}
}
