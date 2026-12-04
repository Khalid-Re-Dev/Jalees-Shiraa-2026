import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.mjs'
import { loadIndex } from '../server/ai/retrieval.mjs'
import { fixtureDir, fixtureServer, message } from '../tests/ai-support.mjs'

if (process.argv[2]) {
  const events = []
  const server = fixtureServer(loadIndex(process.argv[2]), m => events.push(m))
  server.listen(0,'127.0.0.1', () => process.send(server.address().port))
  process.once('message', () => { process.send(events); server.close(); process.disconnect() })
} else {
  const dir = await mkdtemp(join(tmpdir(),'arvp-bench-'))
  const path = join(dir,'index.json')
  const cold = [], warm = [], startup = [], coldEvents = [], warmEvents = []
  const p95 = values => Number(values.sort((a,b) => a-b)[Math.ceil(values.length*0.95)-1].toFixed(3))
  try {
    await compile(fixtureDir,path)
    for (let i=0; i<20; i++) {
      const start = performance.now()
      const child = fork(fileURLToPath(import.meta.url),[path],{stdio:['ignore','ignore','inherit','ipc']})
      try {
        const [port] = await once(child,'message',{ signal:AbortSignal.timeout(10000) })
        for (let j=0; j<=5; j++) {
          const sent = performance.now()
          const response = await fetch('http://127.0.0.1:' + port + '/v1/message',{
            method:'POST', headers:{authorization:'Bearer fixture','content-type':'application/json'},
            body:JSON.stringify(message(j)), signal:AbortSignal.timeout(6000) })
          if ((await response.json()).source !== 'river') throw Error('Benchmark correctness failure')
          const end = performance.now()
          ;(j ? warm : cold).push(end-sent)
          if (!j) startup.push(end-start)
        }
        const metrics = once(child,'message',{signal:AbortSignal.timeout(5000)})
        child.send('done')
        const [events] = await metrics
        coldEvents.push(events[0])
        warmEvents.push(...events.slice(1))
      } finally { child.kill() }
    }
    function summary(latencies,events) {
      return { n:events.length, httpP95:p95(latencies),
        p95:Object.fromEntries(['validation','routing','retrieval','context','provider','output','total','local',
          'calls','inputUnits','outputUnits'].map(k => [k,p95(events.map(m=>m[k]))])),
        hitRate:events.filter(m=>m.cacheHit).length/events.length }
    }
    const results = { provider:'in-process mock', node:process.version, startupThroughFirstReplyP95:p95(startup),
      cold:summary(cold,coldEvents),warm:summary(warm,warmEvents) }
    console.log(JSON.stringify(results,null,2))
    if (results.warm.p95.local >= 150 || results.cold.p95.local >= 150 || results.warm.p95.calls !== 1)
      process.exitCode = 1
  } finally { await rm(dir,{recursive:true}) }
}
