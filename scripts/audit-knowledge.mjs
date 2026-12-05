import { auditCuration,readCuration,reviewDigest } from '../server/ai/curation.ts'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
try {
  if(process.argv[2]==='--review-digests'){
    const {entries,sources}=await readCuration(root)
    console.log(JSON.stringify(entries.filter(e=>e.status==='reviewed').map(e=>({entryId:e.id,digest:reviewDigest(e,sources.get(e.sourceId),e.supportingReference && sources.get(e.supportingReference.id))})),null,2))
  } else {
    const result=await auditCuration(root)
    console.log(JSON.stringify({sources:result.sources,drafts:result.drafts,approved:result.approved,ready:result.approved>0},null,2))
  }
} catch { console.error('Knowledge audit failed. Inspect source, entry and review records.');process.exitCode=1 }
