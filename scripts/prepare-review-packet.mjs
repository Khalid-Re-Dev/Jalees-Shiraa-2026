import { readFile,writeFile,mkdir } from 'node:fs/promises'
import { join,resolve } from 'node:path'
import { fileURLToPath,pathToFileURL } from 'node:url'
import { readCuration,auditCuration } from '../server/ai/curation.ts'
import { editorialQueue,fingerprint } from './editorial-review.mjs'

const defaultRoot=fileURLToPath(new URL('../knowledge/',import.meta.url))
const curricula=['jurjani-curriculum-draft.json','jahiz-curriculum-draft.json','ibn-tabataba-curriculum-draft.json']
const row=(id,digest)=>({id,digest,decision:'pending',reviewer:'',reviewedOn:'',rationale:'',verification:''})
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...keys].sort().join('|')
const nonempty=v=>typeof v==='string'&&v.trim().length>0&&v.length<=4000
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v

export async function buildReviewPacket(root=defaultRoot){
  const {entries,sources,reviews}=await readCuration(root)
  const audit=await auditCuration(root)
  const q=await editorialQueue(root)
  if(audit.approved!==0||audit.index!==null||reviews.size!==0||entries.some(e=>e.status!=='draft')||[...sources.values()].some(s=>s.status!=='candidate'))throw Error('Draft pilot only')
  const load=async n=>JSON.parse(await readFile(join(root,'evaluation',n),'utf8'))
  const research=await load('source-research.json')
  const researchMap=new Map(research.sources.map(s=>[s.sourceId,s]))
  const sourceRows=[...sources.values()].map(s=>{
    const research=researchMap.get(s.id)
    if(!research||research.approved!==false)throw Error('Missing pending source research')
    const data={registry:s,research}
    return {id:s.id,digest:fingerprint(data),data}
  })
  // The original project-authored material needs its own reuse authorization.
  const authored={title:'مواد جليس المؤلفة',notice:'راجع ملكية المواد الأصلية وحق المشروع في نشرها؛ لا تنسبها إلى المؤلفين التاريخيين.'}
  sourceRows.push({id:'jalees-project',digest:fingerprint({authored,queue:q.rows.map(r=>({id:r.id,digest:r.digest}))}),data:authored})
  const content=new Map(entries.map(e=>[e.id,{entry:e}]))
  for(const file of curricula){
    const d=await load(file)
    for(const u of d.units)for(const e of u.exercises){
      content.set(d.mentor+'/'+u.id+'/'+e.level,{mentor:d.mentor,unitId:u.id,title:u.title,concept:u.concept,source:u.source,supplement:u.supplement??null,exercise:e})
    }
  }
  const contentRows=q.rows.map(r=>{
    const data=content.get(r.id)
    if(!data)throw Error('Missing review content')
    return {...r,data}
  })
  if(contentRows.length!==content.size)throw Error('Unbound review content')
  const draft=await load('curriculum-challenge-draft.json')
  if(draft.status!=='draft')throw Error('Unexpected challenge state')
  const challenge=draft.cases.map(c=>{
    const data={id:c.id,mentor:c.mentor,unitId:c.unitId,level:c.level,passage:c.passage,question:c.question}
    const responses=c.responses.map(r=>{
      const digest=fingerprint({...data,text:r.text,evidence:r.evidence})
      return {id:c.id+'/'+digest.slice(0,16),digest,text:r.text,evidence:r.evidence}
    }).sort((a,b)=>a.id.localeCompare(b.id))
    return {...data,responses}
  })
  const challengeRows=challenge.flatMap(c=>c.responses)
  const wrap=(kind,rows)=>({schemaVersion:1,kind,notice:'Draft review only; no automatic clearance or publication.',rows:rows.map(r=>row(r.id,r.digest))})
  const templates={
    sources:wrap('sources',sourceRows),content:wrap('content',contentRows),challenge:wrap('challenge',challengeRows)
  }
  return {sourceRows,contentRows,challenge,templates}
}

export function validateReviewDecisions(template,input){
  if(!exact(input,['schemaVersion','kind','notice','rows'])||input.schemaVersion!==1||input.kind!==template.kind||input.notice!==template.notice||!Array.isArray(input.rows)||input.rows.length!==template.rows.length)throw Error('Invalid review form')
  const expected=new Map(template.rows.map(r=>[r.id,r.digest]))
  const seen=new Set(),counts={}
  const allowed=template.kind==='challenge'?['pending','accept','partial','misconception','unsupported','uncertain']:['pending','approve','revise','reject']
  for(const r of input.rows){
    if(!exact(r,['id','digest','decision','reviewer','reviewedOn','rationale','verification'])||seen.has(r.id)||!expected.has(r.id)||expected.get(r.id)!==r.digest||!allowed.includes(r.decision))throw Error('Unknown, duplicate or stale review row')
    seen.add(r.id)
    if(r.decision==='pending'){
      if([r.reviewer,r.reviewedOn,r.rationale,r.verification].some(x=>x!==''))throw Error('Pending row must be empty')
    }else{
      if(!/^[a-z0-9-]{1,64}$/.test(r.reviewer)||!validDate(r.reviewedOn)||!nonempty(r.rationale)||!nonempty(r.verification))throw Error('Incomplete reviewer record')
    }
    counts[r.decision]=(counts[r.decision]??0)+1
  }
  return {kind:template.kind,rows:seen.size,counts,status:'record-format-checked',runtimeApproval:false,notice:'Identity, independence, evidence and rights must still be checked by the authorized project reviewer; this is not an approval or signature.'}
}

const line=(name,value)=>'**'+name+':** '+String(value??'غير متحقق')+'\n\n'
const block=(name,value)=>'**'+name+'**\n\n'+value+'\n\n'
const list=(name,values)=>block(name,values.map(x=>'- '+x).join('\n'))
const header=(title)=>'# '+title+'\n\nهذه حزمة مراجعة غير معتمدة، لا تنقل إلى المتعلم أو فهرس التشغيل. استعمل المعرّف والبصمة لتسجيل القرار في النموذج المقابل.\n\n'
export function renderReviewDocuments(packet){
  let sources=header('جليس — مراجعة المصادر والحقوق')
  for(const r of packet.sourceRows){
    sources+='## '+(r.data.registry?.title??r.data.title)+'\n\n'+line('المعرّف',r.id)+line('البصمة',r.digest)
    if(r.data.registry){
      const s=r.data.registry,p=r.data.research
      sources+=line('المؤلف',s.author)+line('الرابط المسجل',s.url)+line('النسخة الرقمية',p.editionUrl)+line('بيانات الطبعة الأولية',p.edition)+line('حالة الفحص',p.access)+line('حالة الحقوق الأولية',p.rights)+line('دليل الحقوق الأولي',p.rightsUrl)+block('القيود',p.limits)
      for(const l of p.locators)sources+=line('موضع مرشح',l.locator)+line('رابط الموضع',l.url)+block('ملخص الفحص الأولي',l.finding)
    }else sources+=block('المطلوب',r.data.notice)
    sources+='المطلوب: تحقق من هوية النسخة والمواضع وصحة النسبة وأساس الحق في الاستخدام وحدوده. سجل القرار ودليله ومبرراته.\n\n'
  }
  let content=header('جليس — مراجعة المحتوى التعليمي')
  for(const r of packet.contentRows){
    const d=r.data
    content+='## '+r.id+'\n\n'+line('البصمة',r.digest)+line('المرجع',r.sourceId)+line('معوقات الاعتماد',r.reasons.join(' / '))
    if(d.entry){
      content+=line('المجال',d.entry.domain)+block('المادة المؤلفة',d.entry.text)+line('موضع المرجع المعتمد',d.entry.supportingReference?.verifiedLocator)
    }else{
      const e=d.exercise
      content+=line('الوحدة',d.title)+line('المستوى',e.level)+block('المفهوم',d.concept)+line('الموضع المرشح',d.source.locatorId)+line('رابط مرشح غير مفحوص',d.source.leadUrl)
      if(d.supplement)content+=line('مرجع مساعد مستقل',d.supplement.id+' / '+d.supplement.locatorId)
      content+=block('النص المؤلف',e.passage)+block('السؤال',e.question)+list('الشواهد',e.evidence)+list('إجابات مقبولة مقترحة',e.accepted)+list('إجابات جزئية',e.partial)+list('مفاهيم خاطئة',e.misconceptions)+list('التلميحات',e.hints)+block('التطبيق أو النقل',e.transfer)
    }
    content+='المطلوب: تحقق من الدقة، كفاية الدليل، ملاءمة المستوى، تنوع القراءات، وعدم كشف الحل في التلميح، وصحة الإحالة.\n\n'
  }
  let challenge=header('جليس — مراجعة الاستجابات دون التصنيفات المقترحة')
  challenge+='صنّف كل استجابة بنفسك: accept (مقبولة)، partial (جزئية)، misconception (مفهوم خاطئ)، unsupported (استنتاج غير مسند)، uncertain (ملتبسة). لا تطّلع على التصنيفات الأصلية قبل التسجيل. الشاهد الحرفي وحده لا يثبت صحة القراءة.\n\n'
  for(const c of packet.challenge){
    challenge+='## '+c.id+' — '+c.mentor+' / '+c.unitId+' / '+c.level+'\n\n'+block('النص',c.passage)+block('السؤال',c.question)
    for(const r of c.responses)challenge+='### '+r.id+'\n\n'+line('البصمة',r.digest)+block('المشاركة',r.text)+block('الشاهد',r.evidence)
  }
  return {'01-sources-ar.md':sources,'02-content-ar.md':content,'03-challenge-unlabeled-ar.md':challenge}
}
const instructions=`# حزمة مراجعة جليس — تعليمات الاستخدام

هذه الملفات للمراجعة فقط، وليست منهجًا معتمدًا. لا تتضمن بيانات طلاب أو أسرارًا.

1. أرسل 01-sources-ar.md وsources-decisions.json إلى مراجع المصادر والحقوق.
2. أرسل 02-content-ar.md وcontent-decisions.json إلى متخصص اللغة العربية وآدابها. يراجع كل مادة بمفردها، ولا يلزم قبول جميع المواد.
3. أرسل 03-challenge-unlabeled-ar.md وchallenge-decisions.json إلى مراجع مستقل لم يطّلع على مفاتيح الإجابة أو ملفات المنهج. ترتيب الإجابات حُدد ببصمتها لا بتصنيفها؛ لا يمكن ضمان استقلال من سبق له الاطلاع على المستودع العام.
4. في نموذج JSON لا تغير id أو digest أو kind أو notice. اترك الصف غير المراجع pending وحقوله فارغة. للقرارات الأخرى: reviewer معرّف مختصر لاتيني غير شخصي، reviewedOn بتاريخ YYYY-MM-DD، rationale المبرر، verification وصف الدليل. للمصادر اذكر النسخة والموضع وأساس الحقوق والرابط والقيود، وللمحتوى اذكر الموضع الداعم والدقة وملاءمة المستوى والتعديلات، وللتقييم اذكر مبرر التصنيف وكفاية الشاهد. خيارات المصدر والمحتوى approve/revise/reject. خيارات التقييم accept/partial/misconception/unsupported/uncertain.
5. أعد النماذج بشكل خاص إلى مسؤول المشروع. لا تنشر هوية المراجع أو بريده أو توقيعه أو وثائق حقوق خاصة في المستودع العام. يحتفظ مسؤول المشروع بربط المعرّف بالمراجع الحقيقي في سجل خاص.
6. مسؤول المشروع يفحص الهوية والاستقلال والأدلة بنفسه. التحقق البرمجي من النموذج لا يمنح اعتمادًا، ولا يكتب إلى sources.json أو review-manifest.json أو قاعدة البيانات. أي تغيير في المحتوى أو مرجعه يتطلب إعادة مراجعة الصف المتأثر.
`
export async function writeReviewPacket(destination,root=defaultRoot){
  const packet=await buildReviewPacket(root)
  // New output directory only; never overwrite completed human forms.
  await mkdir(destination)
  const docs={...renderReviewDocuments(packet),'README-ar.md':instructions}
  for(const [name,body] of Object.entries(docs))await writeFile(join(destination,name),body,{flag:'wx'})
  for(const [kind,template] of Object.entries(packet.templates))await writeFile(join(destination,kind+'-decisions.json'),JSON.stringify(template,null,2)+'\n',{flag:'wx'})
  return {sources:packet.sourceRows.length,content:packet.contentRows.length,responses:packet.challenge.flatMap(c=>c.responses).length,approved:0}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [op,path]=process.argv.slice(2)
  if(op==='prepare'&&path)console.log(JSON.stringify(await writeReviewPacket(resolve(path))))
  else if(op==='validate'&&path){
    const packet=await buildReviewPacket()
    const data=JSON.parse(await readFile(resolve(path),'utf8'))
    if(!Object.hasOwn(packet.templates,data.kind))throw Error('Invalid review kind')
    console.log(JSON.stringify(validateReviewDecisions(packet.templates[data.kind],data)))
  }else throw Error('Usage: node scripts/prepare-review-packet.mjs prepare <new-directory> | validate <decision-file>')
}
