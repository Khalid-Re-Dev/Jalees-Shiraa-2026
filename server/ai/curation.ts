import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { generalDomains } from './context.ts'
import { build, cost } from './retrieval.ts'
import type { Chunk } from './retrieval.ts'

const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const exact=(v:unknown,keys:string[]):v is Record<string,unknown>=>obj(v)&&Object.keys(v).sort().join('|')===keys.sort().join('|')
const str=(v:unknown,max=512):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-z0-9-]{1,64}$/.test(v)
const mentors=['al-jurjani','al-jahiz','ibn-tabataba']
const domains:readonly string[]=generalDomains
function tags(v:unknown,allowed:readonly string[],nonempty=false):v is string[]{
  return Array.isArray(v)&&(!nonempty||v.length>0)&&v.every(x=>typeof x==='string'&&allowed.includes(x))&&new Set(v).size===v.length
}
function date(v:unknown):v is string{
  return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
}
function https(v:unknown):v is string{
  if(!str(v,2048))return false
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
}
type Source={id:string;title:string;author:string;url:string;domains:string[];mentors:string[];edition:string|null;
  rights:{basis:string;evidence:string;reviewer:string;reviewedOn:string}|null;status:'candidate'|'cleared'}
type Entry={contentKind?:'authored-explanation'|'authored-exercise';supportingReference?:{id:string;verifiedLocator:string|null};id:string;sourceId:string;locator:string;version:string;domain:string;lesson:string;stage:number;
  modes:('general'|'majlis')[];mentors:string[];status:'draft'|'reviewed';text:string}
type Review={entryId:string;digest:string;reviewer:string;reviewedOn:string;status:'approved'}
export function parseSources(v:unknown):Map<string,Source>{
  if(!exact(v,['schemaVersion','sources'])||v.schemaVersion!==1||!Array.isArray(v.sources))throw Error('Invalid source registry')
  const result=new Map<string,Source>()
  for(const s of v.sources){
    if(!exact(s,['id','title','author','url','domains','mentors','edition','rights','status'])||
      !id(s.id)||result.has(s.id)||!str(s.title)||!str(s.author)||!https(s.url)||
      !tags(s.domains,domains,true)||!tags(s.mentors,mentors)||
      (s.status!=='candidate'&&s.status!=='cleared'))throw Error('Invalid source record')
    if(s.status==='candidate'){
      if(s.rights!==null||s.edition!==null)throw Error('Candidate must remain pending')
    }else{
      if(!str(s.edition)||!exact(s.rights,['basis','evidence','reviewer','reviewedOn'])||
        !str(s.rights.basis)||!str(s.rights.evidence)||!id(s.rights.reviewer)||!date(s.rights.reviewedOn))
        throw Error('Missing rights review')
    }
    result.set(s.id,s as Source)
  }
  return result
}
export function parseEntry(raw:string):Entry{
  const m=/^---\r?\n([^\r\n]+)\r?\n---\r?\n([\s\S]+)$/.exec(raw)
  if(!m)throw Error('Invalid curation header')
  const e:unknown=JSON.parse(m[1])
  const text=m[2].trimEnd()
  const authored=obj(e) && e.sourceId==='jalees-project'
  const keys=['id','sourceId','locator','version','domain','lesson','stage','modes','mentors','status']
  if(authored) keys.push('contentKind','supportingReference')
  if(!exact(e,keys) || (authored && (
     !['authored-explanation','authored-exercise'].includes(String(e.contentKind)) ||
     !exact(e.supportingReference,['id','verifiedLocator']) || !id(e.supportingReference.id) ||
     e.supportingReference.id===e.sourceId ||
     (e.supportingReference.verifiedLocator!==null && !str(e.supportingReference.verifiedLocator,200)))) ||
     !id(e.id)||!id(e.sourceId)||!str(e.locator,200)||!id(e.version)||!str(e.domain)||!domains.includes(e.domain)||
     !id(e.lesson)||typeof e.stage!=='number'||!Number.isInteger(e.stage)||e.stage<0||e.stage>3||
     !tags(e.modes,['general','majlis'],true)||!tags(e.mentors,mentors)||
     (e.modes.includes('majlis')?e.mentors.length===0:e.mentors.length!==0)||
     (e.status!=='draft'&&e.status!=='reviewed')||!text.trim()||
     cost(JSON.stringify({id:e.id,text}))+1>1400)throw Error('Invalid curation entry')
  return {...e,text} as Entry
}
export function reviewDigest(entry:Entry,source:Source,supporting?:Source){
  // Bind the exact text, declared visibility, location and source record; canonicalize object order.
  const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):obj(v)?
    Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v
  return createHash('sha256').update(JSON.stringify(canonical({entry,source,...(supporting?{supporting}:{})}))).digest('hex')
}
export function parseReviews(v:unknown):Map<string,Review>{
  if(!exact(v,['schemaVersion','entries'])||v.schemaVersion!==1||!Array.isArray(v.entries))throw Error('Invalid review manifest')
  const result=new Map<string,Review>()
  for(const r of v.entries){
    if(!exact(r,['entryId','digest','reviewer','reviewedOn','status'])||!id(r.entryId)||result.has(r.entryId)||
       typeof r.digest!=='string'||!/^\w{64}$/.test(r.digest)||! /^[a-f0-9]{64}$/.test(r.digest)||
       !id(r.reviewer)||!date(r.reviewedOn)||r.status!=='approved')throw Error('Invalid review record')
    result.set(r.entryId,r as Review)
  }
  return result
}
export function curate(entries:Entry[],sources:Map<string,Source>,reviews:Map<string,Review>){
  const seen=new Set<string>(),used=new Set<string>()
  const chunks:Chunk[]=[]
  const citations=[]
  let drafts=0
  for(const e of entries){
    if(seen.has(e.id))throw Error('Duplicate curated entry')
    seen.add(e.id)
    const s=sources.get(e.sourceId)
    const supporting=e.supportingReference && sources.get(e.supportingReference.id)
    const inScope=(record:Source|undefined)=>record?.domains.includes(e.domain) && e.mentors.every(m=>record.mentors.includes(m))
    if(e.supportingReference && !inScope(supporting))throw Error('Unknown or out-of-scope supporting reference')
    if((s || !e.supportingReference || e.status!=='draft') && !inScope(s))throw Error('Unknown or out-of-scope source')
    const r=reviews.get(e.id)
    if(e.status==='draft'){
      if(r)throw Error('Draft has approval record')
      drafts++;continue
    }
    if(!s || (e.supportingReference && (!e.supportingReference.verifiedLocator || supporting?.status!=='cleared' || !supporting.edition)) || s.status!=='cleared'||!s.rights||!s.edition||!r||reviewDigest(e,s,supporting)!==r.digest)throw Error('Missing or stale review')
    used.add(e.id)
    chunks.push({id:e.id,text:e.text,lesson:e.lesson,stage:e.stage,approved:true,metadata:{
      provenance:s.title+' — '+s.author+' — '+s.edition+' — '+e.locator,
      reviewer:r.reviewer,version:e.version,rights:s.rights.basis,domain:e.domain,modes:e.modes,mentors:e.mentors,synthetic:false}})
    citations.push({...(e.supportingReference?{contentKind:e.contentKind,supportingReference:e.supportingReference}:{}),id:e.id,sourceId:s.id,title:s.title,author:s.author,edition:s.edition,locator:e.locator,url:s.url,version:e.version})
  }
  if(used.size!==reviews.size)throw Error('Orphan review record')
  const index=chunks.length?build(chunks):null
  return {index,citations,drafts,approved:chunks.length,sources:sources.size}
}
export async function readCuration(root:string){
  const sources=parseSources(JSON.parse(await readFile(join(root,'sources.json'),'utf8')))
  const reviews=parseReviews(JSON.parse(await readFile(join(root,'review-manifest.json'),'utf8')))
  const entries:Entry[]=[]
  for(const group of ['general','mentors']){
    const folder=join(root,group)
    for(const dir of (await readdir(folder,{withFileTypes:true})).filter(d=>d.isDirectory()).sort((a,b)=>a.name.localeCompare(b.name))){
      if(!(group==='general'?domains:mentors).includes(dir.name))throw Error('Unknown curation folder')
      for(const file of (await readdir(join(folder,dir.name),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
        if(file.name==='README.md'&&file.isFile())continue
        if(!file.isFile()||!file.name.endsWith('.md'))throw Error('Unexpected curation file')
        const e=parseEntry(await readFile(join(folder,dir.name,file.name),'utf8'))
        if(file.name!==e.id+'.md'||(group==='general'?(e.domain!==dir.name||e.modes.includes('majlis')):(!e.mentors.includes(dir.name)||e.modes.includes('general'))))
          throw Error('Entry folder mismatch: '+relative(root,join(folder,dir.name,file.name)))
        entries.push(e)
      }
    }
  }
  return {sources,reviews,entries}
}
export async function auditCuration(root:string){
  const {sources,reviews,entries}=await readCuration(root)
  return curate(entries,sources,reviews)
}
export async function exportCuration(root:string,destination:string){
  const result=await auditCuration(root)
  if(!result.index)throw Error('No approved real knowledge')
  // Offline review artifact only; never publish automatically.
  await writeFile(destination,JSON.stringify({schemaVersion:1,index:result.index,citations:result.citations}),{flag:'wx'})
  return {approved:result.approved,drafts:result.drafts,sources:result.sources}
}
