import type {
  Mentor,
  LiteraryText,
  LearningSession,
  MentorProfile,
  StudyGuide,
  DebateTopic,
} from './domain-types'
export type { Mentor, LiteraryText, LearningSession, MentorProfile, StudyGuide, DebateTopic }
export type Stage = { question: string; hint: string; strongHint: string; explanation: string }
export type Answer = {
  response: string
  evidence: string
  help: number
  question?: string
  attempts?: number
}
export type TransferAttempt = {
  title: string
  text: string
  source: string
  question: string
  response: string
  evidence: string
  beforeConfidence: number
  afterConfidence: number
}
export type SessionDraft = {
  mentor: Mentor['id']
  literaryText?: LiteraryText['id']
  title: string
  textSnapshot: string
  level: 'foundation' | 'advanced'
  goal: 'explore' | 'practice'
  answers: Answer[]
  assistance?: 'guided' | 'independent'
  readingNotes?: string
  transfer?: TransferAttempt
}
export const stageNames = ['فهم المعنى', 'أسرار التراكيب', 'اكتشاف الصورة', 'تذوّق الأثر']
