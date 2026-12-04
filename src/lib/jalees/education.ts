import type { Answer, Stage } from './types'

// This adapter is deliberately deterministic. It checks reflection and exact
// textual evidence, never claims to judge literary truth or imitate a real LLM.
export interface DialogueProvider {
  evaluate(answer: Answer, text: string): { ready: boolean; feedback: string }
}
export const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670ـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
export const guidedDemo: DialogueProvider = {
  evaluate(answer, text) {
    if (normalize(answer.response).split(' ').length < 6)
      return {
        ready: false,
        feedback:
          'هذه بداية، فلنوسّع الفكرة قليلًا. ما الذي في النص قادك إلى هذا الفهم؟ اكتب جملة تشرح العلاقة.',
      }
    const evidence = normalize(answer.evidence)
    if (evidence.length < 3 || !normalize(text).includes(evidence))
      return {
        ready: false,
        feedback:
          'لنعد إلى النص نفسه: اقتبس كلمة أو عبارة منه في خانة الدليل، ثم اربطها بقراءتك. لا نبحث عن إجابة واحدة محفوظة.',
      }
    return {
      ready: true,
      feedback:
        'ربطتَ قراءتك بدليل موجود في النص. تأمّل الآن: هل شرحت كيف يدعم الدليل فكرتك؟ هذا تحقق إرشادي من وجود الدليل، وليس حكمًا على صحة التأويل.',
    }
  },
}
export const customStages: Stage[] = [
  {
    question: 'ما المعنى الذي خرجت به من قراءة النص؟ وما العبارة التي استندت إليها؟',
    hint: 'ابدأ بما يحدث أو بالشعور الغالب.',
    strongHint: 'اختر عبارة واضحة، ثم أعد معناها بكلماتك.',
    explanation: 'القراءة الأولى تصوغ المعنى العام، وتبقى قابلة للمراجعة بالرجوع إلى ألفاظ النص.',
  },
  {
    question: 'اختر لفظًا لافتًا. كيف سيتغير المعنى لو استبدلناه بلفظ قريب؟',
    hint: 'فكّر في قوة الفعل أو زمنه أو تكراره.',
    strongHint: 'قارن بين اللفظ الأصلي وبديل تختاره؛ ماذا يضيف الأصل؟',
    explanation: 'اختيار الألفاظ وترتيبها يسهم في بناء المعنى؛ لا تنفصل البلاغة عن السياق.',
  },
  {
    question: 'هل ترى صورة أو مقابلة بين فكرتين؟ كيف تخدم المعنى؟',
    hint: 'فتش عن مقارنة أو حركة أو وصف حسي.',
    strongHint: 'هل يمنح النص شيئًا جامدًا صفة إنسان؟ وإن غابت الصورة، صف طريقة التعبير المباشرة.',
    explanation: 'قد يأتي الجمال من صورة أو من إيجاز أو مقابلة. لا يلزم افتراض صورة في كل نص.',
  },
  {
    question: 'ما الأثر الذي تركه النص فيك؟ اربطه بعبارة محددة.',
    hint: 'سمّ شعورك ثم ابحث عن سببه في اللغة.',
    strongHint: 'أكمل: أشعر بـ… لأن الكاتب اختار…',
    explanation: 'تختلف الاستجابات الجمالية، وتقوى القراءة حين تبيّن الصلة بين الأثر والتعبير.',
  },
]

export function canUseHint(
  help: number,
  attempts: number,
  goal: 'explore' | 'practice',
  assistance: 'guided' | 'independent',
) {
  if (help >= 3) return false
  const requiredAttempts =
    assistance === 'independent' ? help + 1 : Math.max(help, goal === 'practice' ? 1 : 0)
  return attempts >= requiredAttempts
}
