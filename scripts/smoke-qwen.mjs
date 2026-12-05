import { localPrompts } from '../src/lib/jalees/local-assistant.ts'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { fromEnvironment } from '../server/ai/app.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { modelId } from '../server/ai/providers.ts'

export async function smoke(env) {
  if (env.AI_PROVIDER !== 'groq' || env.AI_LIVE !== 'true' || env.AI_INTERNAL_TEST !== 'true' ||
      env.AI_ADULT_SYNTHETIC_TEST !== 'true' || env.GROQ_MODEL !== modelId || env.CI ||
      env.NODE_ENV === 'test' || env.NODE_ENV === 'production') throw Error('Live smoke disabled')
  const dir = await mkdtemp(join(tmpdir(),'jalees-qwen-'))
  let app
  try {
    const path = join(dir,'fixture.json')
    await compile(fileURLToPath(new URL('../tests/ai-fixtures/',import.meta.url)),path)
    const message = localPrompts[0]
    const expected = loadIndex(path).search(message,'sample',0,1400,{mode:'general',domain:'literature',mentor:''}).chunks
    const token = randomBytes(32).toString('hex')
    const metrics = []
    app = fromEnvironment({...env,AI_INTERNAL_TOKEN:token,AI_INDEX:path,AI_LESSON:'sample'},event=>metrics.push(event))
    const url = await app.listen({host:'127.0.0.1',port:0})
    const start = performance.now()
    const response = await fetch(url+'/internal/ai/general',{method:'POST',redirect:'error',
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({id:'qwen-smoke',op:'message',revision:0,text:message}),signal:AbortSignal.timeout(8000)})
    const body = await response.json()
    const endToEndMs = performance.now()-start
    const validated = response.status === 200 && body.kind === 'explanation' && body.revision === 1 &&
      typeof body.text === 'string' && body.text.trim().length > 0 &&
      expected.some(s=>s.id === body.source && s.text === body.quote)
    // Only application-controlled diagnostics and numerical measurements leave this harness.
    return {validated,status:response.status,model:modelId,endToEndMs,metrics}
  } finally {
    try { await app?.close() } finally { await rm(dir,{recursive:true,force:true}) }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await smoke(process.env)
    console.log(JSON.stringify(result,null,2))
    if (!result.validated) process.exitCode = 1
  } catch {
    console.error('Qwen smoke did not complete. Check the documented local configuration.')
    process.exitCode = 1
  }
}
