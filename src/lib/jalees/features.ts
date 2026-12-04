type AvailableFeature = {
  id: string
  title: string
  description: string
  status: 'available'
  href: string
}
type FutureFeature = {
  id: string
  title: string
  description: string
  status: 'planned' | 'future'
}
export type LearningFeature = AvailableFeature | FutureFeature
export const learningFeatures: LearningFeature[] = [
  {
    id: 'council',
    title: 'مجلس التذوّق',
    description: 'تمهيد وحوار وأدلة ومراجعة وتطبيق مستقل.',
    status: 'available',
    href: '/majlis',
  },
  {
    id: 'methods',
    title: 'المحاورون ومناهجهم',
    description: 'سيرة ومؤلفات ومراجع وزوايا مختلفة للقراءة.',
    status: 'available',
    href: '/mentors',
  },
  {
    id: 'debates',
    title: 'مقارنة المناهج بالمناظرة',
    description: 'سيناريوهات مؤلفة تضع الحجج والأدلة جنبًا إلى جنب.',
    status: 'available',
    href: '/debates',
  },
  {
    id: 'tracks',
    title: 'مسارات تعليمية متتابعة',
    description: 'تحتاج إلى تصميم تسلسل تربوي واعتماد أنشطة ومؤشرات إتمام.',
    status: 'planned',
  },
  {
    id: 'curriculum',
    title: 'الربط بالمناهج الدراسية',
    description: 'يتطلب تحديد البلد والصف والمقرر ومراجعة مواءمة المحتوى.',
    status: 'planned',
  },
  {
    id: 'recommendations',
    title: 'توصيات شخصية طويلة المدى',
    description: 'تحتاج إلى حساب عامل وسجل تعلم وتقييم تربوي؛ الإرشاد الحالي يعتمد على اختيارك فقط.',
    status: 'planned',
  },
  {
    id: 'community',
    title: 'المجتمع الأدبي ومناظرات المستخدمين',
    description: 'تحتاج إلى هوية وموافقة وسياسات حماية وإشراف؛ غير متاحة الآن.',
    status: 'future',
  },
  {
    id: 'custom-mentors',
    title: 'شخصيات مخصصة',
    description: 'تحتاج إلى قواعد للمصادر والمحتوى وحقوق الاستخدام قبل الإتاحة.',
    status: 'future',
  },
  {
    id: 'voice',
    title: 'صوت تفاعلي متقدم',
    description: 'يحتاج إلى خدمات الاستماع والتوليد الصوتي وضوابط الخصوصية.',
    status: 'future',
  },
]
