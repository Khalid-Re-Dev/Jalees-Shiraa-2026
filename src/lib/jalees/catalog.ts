import type { Mentor, MentorProfile } from './types'

// Public display copy transcribed from the approved character-selection screenshot.
// IDs are local stable slugs; source biographies are not yet exported.
export const mentors: Mentor[] = [
  { id: 'al-jurjani', name: 'عبد القاهر الجرجاني', specialty: 'بلاغة النظم وأسرار المعنى', bio: 'اكتشف كيف تصنع العلاقات بين الكلمات بلاغة النص، لا الكلمات منفردة.', symbol: 'ع', tone: 'orange', approach: 'بلاغة النظم وأسرار المعنى', source: 'المصادر التفصيلية قيد الاعتماد.' },
  { id: 'al-jahiz', name: 'الجاحظ', specialty: 'البيان والحجة وجمال النثر', bio: 'تأمّل دقة الملاحظة وحسن البيان، وابحث عن الحجة التي تسند قراءتك.', symbol: 'ج', tone: 'teal', approach: 'البيان والحجة وجمال النثر', source: 'المصادر التفصيلية قيد الاعتماد.' },
  { id: 'ibn-tabataba', name: 'ابن طباطبا العلوي', specialty: 'تذوّق الشعر وانسجامه', bio: 'اقترب من إيقاع القصيدة وصورها، واكتشف صلة المبنى بالإحساس.', symbol: 'ط', tone: 'rose', approach: 'تذوّق الشعر وانسجامه', source: 'المصادر التفصيلية قيد الاعتماد.' },
]
// No historical facts, citations or learning content are invented.
export const profiles: MentorProfile[] = mentors.map(m => ({ id: m.id, slug: m.id, title: m.name, mentor: m.id, stageQuestions: [] }))
