// Local visual QA transport only. No network, credentials or model calls.
import { productHelp } from './product-help.ts'
export const previewPrompts = [
  'ما الذي توحي به حركة النهر في هذا المشهد؟',
  'ما معنى ضوء الصباح في النص؟',
] as const
export const previewFailurePrompt = 'جرّب تعذّر الاتصال'
export const previewQuote = 'يَعْبُرُ النَّهْرُ بين الأشجار في ضوء الصباح.'

export type PreviewReply = {
  kind: 'model_explanation' | 'explanation' | 'insufficient_knowledge' | 'clarification' | 'social'
  text: string
  source?: { id: string; label: string; quote: string }
}
export type PreviewTurn = {
  id: string
  prompt: string
  attempt: number
  status: 'pending' | 'accepted' | 'failed' | 'cancelled'
  reply?: PreviewReply
}
export type PreviewAction =
  | { type: 'send'; id: string; prompt: string }
  | { type: 'complete'; id: string; attempt: number; reply: PreviewReply | null }
  | { type: 'cancel' }
  | { type: 'retry' }
  | { type: 'reset' }
export const previewLimit = 1000
export const previewMaxTurns = 30

export function previewResponse(prompt: string, attempt: number): PreviewReply | null {
  if (prompt === previewFailurePrompt && attempt === 1) return null
  if (prompt === previewFailurePrompt) return {
    kind: 'insufficient_knowledge',
    text: 'نجحت إعادة المحاولة التجريبية. لم يُرسل طلب إلى أي مزود ذكاء اصطناعي.',
  }
  const help=productHelp(prompt)
  if(help)return {kind:'social',text:help}
  const index = previewPrompts.findIndex(p => p === prompt.trim())
  if (index < 0) return {
    kind: 'insufficient_knowledge',
    text: 'هذه معاينة محلية لواجهة المحادثة، ولا تولّد إجابات جديدة. اختر أحد السؤالين التجريبيين لاختبار عرض الشاهد.',
  }
  return {
    kind: 'explanation',
    text: index === 0
      ? 'قد توحي حركة النهر بانسياب المشهد واستمراره. ويضيف وجود الأشجار وضوء الصباح إحساسًا بالهدوء. هذه قراءة محتملة للعبارة التجريبية، وليست حكمًا على معنى وحيد.'
      : 'يساعد ضوء الصباح على تحديد زمن المشهد، وقد يوحي بالبداية والصفاء في سياق هذه العبارة.',
    source: { id: 'river', label: 'شاهد اصطناعي للاختبار فقط', quote: previewQuote },
  }
}

export function previewReducer(turns: PreviewTurn[], action: PreviewAction): PreviewTurn[] {
  const last = turns.at(-1)
  switch (action.type) {
    case 'reset': return []
    case 'send': {
      const prompt = action.prompt.trim()
      if (last?.status === 'pending' || turns.length >= previewMaxTurns || !prompt ||
          prompt.length > previewLimit || turns.some(t => t.id === action.id)) return turns
      return [...turns, { id: action.id, prompt, attempt: 1, status: 'pending' }]
    }
    case 'cancel':
      return last?.status === 'pending'
        ? [...turns.slice(0, -1), { ...last, status: 'cancelled' }]
        : turns
    case 'retry':
      return last && (last.status === 'failed' || last.status === 'cancelled')
        ? [...turns.slice(0, -1), { ...last, attempt: last.attempt + 1, status: 'pending' }]
        : turns
    case 'complete':
      if (!last || last.status !== 'pending' || last.id !== action.id || last.attempt !== action.attempt) return turns
      return [...turns.slice(0, -1), action.reply
        ? { ...last, status: 'accepted', reply: action.reply }
        : { ...last, status: 'failed' }]
  }
}
