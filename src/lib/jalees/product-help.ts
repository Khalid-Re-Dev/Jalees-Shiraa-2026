// Product navigation and purpose, not retrieved literary knowledge.
import { normalize } from './education.ts'
import { referenceLibrary } from './reference-library.ts'

export const productHelpPrompts=['ما هي منصة جليس؟','ماذا يعني جليس؟','كيف أبدأ مجلسًا؟','ما مراجع جليس؟'] as const

export function productHelp(text:string):string|null {
  const n=normalize(text).replace(/ة/g,'ه').replace(/ى/g,'ي')
  if(/^(?:ما هو هذا|ما هذا|ما (?:هي|هو) (?:منصه )?جليس|ما منصه جليس|ما جليس|عرفني (?:علي|ب) منصه جليس|ما فكره منصه جليس|ما هدف منصه جليس)$/.test(n))
    return 'جليس منصة تعليمية للأدب العربي تساعدك على فهم النصوص والبلاغة وبناء قراءتك بنفسك عبر أسئلة وتلميحات متدرجة. اختر أحد الجلساء: الجرجاني أو الجاحظ أو ابن طباطبا. هذه الشخصيات محاكاة تعليمية وليست الشخصيات التاريخية الحقيقية.'
  if(/^(?:ماذا يعني جليس|ما معني (?:اسم )?جليس|لماذا (?:سميت المنصه|اختير اسم) جليس|ماذا يعني جليس ولما تم اختيار هذا الاسم في المنصه|ماذا يعني جليس ولماذا تم اختيار هذا الاسم في المنصه)$/.test(n))
    return 'الجليس هو من تجالسه. ويتناسب الاسم مع فكرة المنصة: مجلس أدبي تحاور فيه جليسك لتصل إلى المعنى بنفسك. هذا تفسير لدلالة الاسم في سياق التصميم، وليس نقلًا عن سبب تسمية موثق.'
  if(/^(?:كيف ابدا (?:مجلسا|مجلس|مجلسي|جلسه|جلسه جديده)|كيف استخدم جليس|كيف اختار جليسي)$/.test(n))
    return 'اضغط «اختر جليسك»، واختر الشخصية المناسبة، ثم اتبع خطوات إعداد المجلس. في النسخة التجريبية المتاحة هنا توجد تمارين اصطناعية محددة؛ لا تدخل بيانات شخصية أو بيانات طلاب.'
  const referenceIntent=/(?:مراجع|مصادر|مرجع|مصدر|كتب|كتاب|مكتبه)/.test(n)
  if(referenceIntent && !/(?:اقتبس|انقل|انسخ|لخص|تحميل|نص كامل|اكتب)/.test(n)){
    const groups=[{test:/جرجاني|دلائل|نظم/,ids:['dalail-al-ijaz']},{test:/جاحظ|بيان وتبيين|البيان والتبيين/,ids:['al-bayan']},{test:/طباطبا|عيار الشعر/,ids:['iyar-al-shir']},{test:/نحو|اعراب|فاعل|مبتدا/,ids:['nahw-wadih']},{test:/صرف|اشتقاق|جذر/,ids:['shadha-al-arf']},{test:/بلاغه|تشبيه|استعاره/,ids:['dalail-al-ijaz','balagha-wadiha']},{test:/عروض|قافيه|روي|وزن شعري/,ids:['mizan-al-dhahab']},{test:/تعبير|صياغه/,ids:['jawahir-al-adab']}]
    const ids=new Set(groups.filter(group=>group.test.test(n)).flatMap(group=>group.ids))
    const refs=referenceLibrary.filter(ref=>ids.size?ids.has(ref.id):!!ref.mentor)
    return 'في مكتبة جليس مراجع للقراءة: '+refs.map(ref=>ref.title+' — '+ref.author).join('؛ ')+'. افتح «مكتبة النصوص والمراجع» للاطلاع على بيانات الطبعات وروابطها. هذه روابط قراءة، ولا تعني اعتماد جميع النصوص في محرك الذكاء الاصطناعي.'
  }
  return null
}
