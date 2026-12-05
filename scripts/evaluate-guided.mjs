import {readFile} from 'node:fs/promises'
import {guidedSession} from '../server/ai/guided-majlis.ts'
import {pathToFileURL} from 'node:url'

export async function evaluateGuided(){
  const {cases}=JSON.parse(await readFile(new URL('../tests/guided-development.json',import.meta.url),'utf8'))
  const results=[]
  for(const c of cases){
    const session=guidedSession('fixture',c.mentor)
    const send=(action,text='',evidence='')=>{
      const {session:id,revision}=session.snapshot()
      return session.turn('fixture',{session:id,revision,id:String(revision),action,text,evidence},new AbortController().signal)
    }
    await send('ready')
    await send('respond','لا أعرف')
    await send('respond','لاحظت العبارة',c.reference)
    let result=session.snapshot()
    for(let i=0;i<c.repetitions;i++)result=await send('respond',c.text,c.evidence)
    results.push({mentor:c.mentor,category:c.category,quoted:!!c.evidence && result.passage.includes(c.evidence),
      expectedStage:c.expectedStage,actualStage:result.stage,pass:result.stage===c.expectedStage})
  }
  return results
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const results=await evaluateGuided()
  console.log(JSON.stringify({passed:results.filter(r=>r.pass).length,total:results.length,misses:results.filter(r=>!r.pass)},null,2))
}
