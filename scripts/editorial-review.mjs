import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readCuration,auditCuration } from '../server/ai/curation.ts'

const files=['jurjani-curriculum-draft.json','jahiz-curriculum-draft.json','ibn-tabataba-curriculum-draft.json']
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
export const fingerprint=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex')
export async function editorialQueue(root){
  const {entries,sources,reviews}=await readCuration(root)
  const audit=await auditCuration(root)
  const read=async name=>JSON.parse(await readFile(join(root,'evaluation',name),'utf8'))
  const research=await read('source-research.json')
  const lookup=new Map(research.sources.map(s=>[s.sourceId,s]))
  const rows=[]
  for(const e of entries){
    const supporting=sources.get(e.supportingReference?.id??e.sourceId)
    const record=lookup.get(supporting?.id)
    rows.push({id:e.id,kind:'curation-entry',sourceId:supporting?.id??null,
      digest:fingerprint({entry:e,source:sources.get(e.sourceId)??null,supporting:supporting??null,research:record??null}),
      reasons:[...(supporting?.status!=='cleared'?['source-not-cleared']:[]),
        ...(!e.supportingReference?.verifiedLocator?['locator-not-approved']:[]),
        ...(!reviews.has(e.id)?['human-content-review-pending']:[])]})
  }
  for(const file of files){
    const d=await read(file)
    if(d.status!=='draft'||d.purpose!=='offline-editorial-only')throw Error('Unexpected curriculum review state')
    for(const u of d.units)for(const e of u.exercises){
      const record=lookup.get(u.source.id),s=sources.get(u.source.id)
      if(!record||!s)throw Error('Missing source for curriculum')
      const found=u.source.status==='text-inspected'&&record.locators.some(l=>l.id===u.source.locatorId)
      rows.push({id:d.mentor+'/'+u.id+'/'+e.level,kind:'curriculum-exercise',sourceId:s.id,
        digest:fingerprint({mentor:d.mentor,unit:u,exercise:e,source:s,research:record,supplement:u.supplement?{source:sources.get(u.supplement.id),research:lookup.get(u.supplement.id)}:null}),
        reasons:[...(s.status!=='cleared'?['source-not-cleared']:[]),
          ...(found?[]:['primary-locator-unresolved']),'human-content-review-pending','offline-only']})
    }
  }
  const unique=new Set(rows.map(r=>r.id))
  if(unique.size!==rows.length)throw Error('Duplicate editorial queue ID')
  return {schemaVersion:1,status:'review-required',curationDrafts:audit.drafts,approved:audit.approved,exportReady:audit.index!==null,
    rows:rows.sort((a,b)=>a.id.localeCompare(b.id))}
}
