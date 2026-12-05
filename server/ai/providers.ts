import type { Provider } from './dialogue.ts'
import { chatProvider, modelId } from './http.ts'

export { modelId }
export const mockProvider: Provider = async messages => {
  const data = JSON.parse(messages[1].content)
  if (data.candidate) return {content: JSON.stringify({approved:true})}
  const source = data.sources[0]
  const words = source.text.split(/\s+/)
  const word = words[1] ?? words[0]
  const examples: Record<string,string> = {
    explanation: 'تبدأ العبارة بكلمة ' + words[0] + '، ومنها نبدأ قراءة المشهد.',
    question: 'ما الذي توحي به كلمة ' + word + '؟',
    hint: data.hintLevel === 1 ? 'تأمل موضع ' + word + ' في العبارة.' : 'قارن ' + word + ' بلفظ قريب ثم صف الفرق.',
    feedback: 'ذكرت الشاهد، فكيف يدعم ' + word + ' قراءتك؟'
  }
  return {content:JSON.stringify({source:source.id,quote:source.text,[data.kind]:examples[data.kind]})}
}

export function configuredProvider(env: NodeJS.ProcessEnv): Provider {
  if ((env.AI_PROVIDER ?? 'mock') === 'mock') return mockProvider
  if (env.AI_PROVIDER !== 'groq' || env.AI_LIVE !== 'true' || env.CI || env.NODE_ENV === 'test' || env.NODE_ENV === 'production' || env.AI_ADULT_SYNTHETIC_TEST !== 'true' ||
      env.AI_INTERNAL_TEST !== 'true' || env.GROQ_MODEL !== modelId || !env.GROQ_API_KEY)
    throw Error('Invalid or disabled live provider configuration')
  const rawTemperature = env.GROQ_TEMPERATURE ?? '0.2'
  const temperature = Number(rawTemperature)
  if (!/^\d+(?:\.\d+)?$/.test(rawTemperature) || !Number.isFinite(temperature) || temperature > 2)
    throw Error('Invalid Groq temperature')
  return chatProvider({temperature,endpoint:'https://api.groq.com/openai/v1/chat/completions',model:modelId,apiKey:env.GROQ_API_KEY})
}
