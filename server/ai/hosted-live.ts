import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath,pathToFileURL } from 'node:url'
import { compile } from './compile.ts'
import { loadIndex } from './retrieval.ts'
import { stagingApp } from './staging.ts'
import { readHostedLiveConfig,hostedLiveGate } from './hosted-live-grant.ts'

/** Separate launch command; default ai:staging remains mock-only. */
export async function launchHostedLive(env:NodeJS.ProcessEnv){
  const config=readHostedLiveConfig(env)
  const dir=await mkdtemp(join(tmpdir(),'jalees-hosted-live-'))
  const gate=hostedLiveGate(config)
  try{
    const path=join(dir,'pilot.json')
    await compile(fileURLToPath(new URL('../../knowledge/synthetic/pilot/',import.meta.url)),path)
    const app=await stagingApp({config:config.base,root:fileURLToPath(new URL('../../out/',import.meta.url)),index:loadIndex(path),hostedLive:gate})
    app.addHook('onClose',async()=>{await rm(dir,{recursive:true,force:true})})
    try{await app.listen({host:'0.0.0.0',port:config.base.port})}
    catch(error){await app.close();throw error}
    return app
  }catch(error){gate.close();await rm(dir,{recursive:true,force:true});throw error}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const app=await launchHostedLive(process.env)
    console.log('JALEES hosted synthetic live preview locked until signed grant')
    const stop=()=>{void app.close().catch(()=>{process.exitCode=1})}
    process.once('SIGINT',stop);process.once('SIGTERM',stop)
  }catch{console.error('Hosted live preview startup rejected');process.exitCode=1}
}
