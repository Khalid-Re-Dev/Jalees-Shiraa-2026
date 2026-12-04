import type { MentorProfile, Stage, Answer, StudyGuide } from './types'
import { guidedDemo, normalize } from './education'

export const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : value?.id
export function sessionQuestion(
  base: Stage,
  profile: MentorProfile | undefined,
  index: number,
  level: 'foundation' | 'advanced',
  goal: 'explore' | 'practice',
) {
  const lens = profile?.stageQuestions?.[index]?.[level]
  return `${base.question}${lens ? `\n\nمن زاوية جليسك: ${lens}` : ''}${goal === 'practice' ? '\nصغ دعوى محددة، ثم بيّن كيف يسندها شاهدك.' : ''}`
}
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
export function evaluateInContext(answer: Answer, text: string, stage: number, guide?: StudyGuide) {
  const known = guide?.misconceptions?.find(
    (m) => m.stage === stage && normalize(answer.response).includes(normalize(m.phrase)),
  )
  if (known) return { ready: false, feedback: known.followUp }
  return guidedDemo.evaluate(answer, text)
}
export function learningIndicators(answers: Answer[], text: string) {
  return {
    evidenced: answers.filter((a) => guidedDemo.evaluate(a, text).ready).length,
    assisted: answers.filter((a) => a.help > 0).length,
    revised: answers.filter((a) => (a.attempts ?? 1) > 1).length,
  }
}
