// Project-authored synthetic rehearsal fixtures. Not learner answers or approved knowledge.
const readings:Record<string,readonly [string,string,string,string,string,string]> = {
  'al-jurjani':['عند النافذة','أعرف أن ترتيب الكلمات يؤثر في المعنى','تقديم المكان يلفت الانتباه إلى النافذة','يبدأ المشهد بالمكان قبل ذكر الطفل','سأوضح أن المكان جاء في أول الجملة الثانية','سأقارن ترتيب الكلمات في نص جديد'],
  'al-jahiz':['الباب الأزرق','أعرف أن البيان يساعد المخاطب','اللون يميز الباب المطلوب من الأبواب الأخرى','الوصف يجعل الإرشاد أوضح للزائر','سأوضح كيف يميز اللون الباب عن غيره','سأربط كل وصف بحاجة المخاطب'],
  'ibn-tabataba':['الضوء','أعرف أن الصورة تربط أجزاء النص','تغير الضوء يصور الحركة بعد السكون','انتقال المشهد من السكون إلى الحركة يربط الجزأين','سأوضح أثر عبور القارب في تغير الضوء','سأقارن الصورة في بداية النص ونهايته']
}
export function syntheticGuidedExample(mentor:string,stage:string):{text:string;evidence:string}|null{
  if(!Object.hasOwn(readings,mentor))return null
  const [quote,prior,analysis,inference,feedback,reflection]=readings[mentor]
  const expected:Record<string,readonly [string,string]>={prior:[prior,''],observation:[quote,quote],analysis:[analysis,quote],scaffold:[analysis,quote],inference:[inference,quote],feedback:[feedback,quote],reflection:[reflection,'']}
  if(!Object.hasOwn(expected,stage))return null
  const [text,evidence]=expected[stage]
  return {text,evidence}
}

// Separate authored examples for the local rule-based mock assessor.
// Do not change the exact live-preview allowlist or approved trial fixtures.
const mockReadings:Record<string,readonly [string,string,string]> = {
  'al-jurjani':['تقديم المكان يلفت الانتباه إلى النافذة','وجود النافذة في أول الجملة يبرز المكان قبل الطفل','تقديم عبارة النافذة يدل على أهمية المكان'],
  'al-jahiz':['وصف الباب الأزرق يساعد الزائر على تمييز المكان','ذكر الباب الأزرق يجعل الإرشاد أدق للزائر','سأبين كيف يوضح لون الباب الأزرق اتجاه الزائر'],
  'ibn-tabataba':['تغير الضوء يبين الحركة بعد السكون','ارتجاف الضوء يوحي بالحركة عند عبور القارب','سأوضح أن الضوء يربط بداية المشهد بعبور القارب']
}
export function syntheticMockGuidedExample(mentor:string,stage:string){
  const base=syntheticGuidedExample(mentor,stage)
  if(!base||!Object.hasOwn(mockReadings,mentor))return base
  const [analysis,inference,feedback]=mockReadings[mentor]
  const text=stage==='analysis'||stage==='scaffold'?analysis:stage==='inference'?inference:stage==='feedback'?feedback:base.text
  return {...base,text}
}
