import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.mjs'
import { loadIndex } from '../server/ai/retrieval.mjs'
import { createPipeline, session } from '../server/ai/pipeline.mjs'
import { createAiServer } from '../server/ai/http.mjs'

export const fixtureDir = fileURLToPath(new URL('./ai-fixtures/', import.meta.url))
export async function fixtureIndex() {
  const dir = await mkdtemp(join(tmpdir(),'jalees-'))
  try {
    const file = join(dir,'index.json')
    await compile(fixtureDir,file)
    return loadIndex(file)
  } finally { await rm(dir,{ recursive:true }) }
}
export async function mock(messages) {
  const data = JSON.parse(messages[1].content)
  const s = data.sources[0]
  return { content:JSON.stringify(data.candidate ? { approved:true } :
    { source:s.id, quote:s.text, next:data.stage }) }
}
export function fixtureServer(index, metrics) {
  const state = session('fixture','sample')
  return createAiServer({ resolve: token => token === 'fixture' ? { principal:'fixture', state } : null,
    handle:createPipeline({ index, provider:mock, policy:() => ({ allow:true }), metrics, perMinute:500 }) })
}
export const message = (revision = 0, text = 'النهر') => ({ id:'id-' + revision, revision, op:'message', text })
