import Image from 'next/image'
import Link from 'next/link'
import { Icon, Rosette } from '@/components/jalees/icons'
import { Logo } from '@/components/jalees/logo'
import { MentorPortrait } from '@/components/jalees/mentor-portrait'
import { hasJurjaniPortrait } from '@/lib/jalees/mentor-portrait.server'
import { LandingCompanion } from '@/components/jalees/landing-companion'
import { mentors, profiles } from '@/lib/jalees/catalog'
import { idOf } from '@/lib/jalees/learning'

export default function HomePage() {
  const portrait=hasJurjaniPortrait()
  return (
    <main id="main-content">
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-[1280px] items-center gap-6 px-6 pt-12 pb-10 md:min-h-[660px] md:grid-cols-[1fr_1fr] md:gap-0 md:px-10 md:pt-9 md:pb-12">
          <div className="relative z-10 pb-4">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)]/60 px-4 py-2 text-xs">
              <span className="size-1.5 rounded-full bg-[var(--primary)]" />
              <span>أدبٌ عريق. حوارٌ جديد.</span>
              <Icon name="sparkle" className="mr-2 size-3.5 text-[var(--accent-text)]" />
            </div>
            <h1 className="max-w-[600px] text-[48px] leading-[1.4] font-semibold tracking-[-2px] sm:text-[61px] lg:text-[72px]">
              لا تحفظ النص،
              <br />
              اجلس إلى{' '}
              <span className="relative whitespace-nowrap text-[var(--accent-text)]">
                معناه.
                <svg
                  aria-hidden="true"
                  className="absolute -bottom-2 right-0 w-full"
                  viewBox="0 0 220 18"
                  fill="none"
                >
                  <path
                    d="M5 12c62-13 137-10 210-5M28 16c65-7 109-6 153-4"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-8 max-w-[470px] text-[16px] leading-[2.1] text-[var(--muted)] lg:text-[17px]">
              ماذا لو جلستَ إلى الجرجاني، وحاورتَ الجاحظ؟
              <br />
              اكتشف جمال النصوص العربية في مجلسٍ يسألك، ويصغي إليك، ويأخذ بيدك لتصل إلى المعنى بنفسك.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link prefetch={false} href="/majlis" className="primary-button min-h-[54px] px-6! text-[15px]!">
                ابدأ مجلسك الأول <Icon name="arrow" className="mr-3 size-5" />
              </Link>
              <a
                href="#how"
                className="flex min-h-[54px] items-center gap-3 rounded-xl border border-[var(--line)] px-5 text-[14px] font-medium hover:bg-[var(--panel)]"
              >
                <span className="flex size-6 items-center justify-center rounded-full border border-current">
                  <svg
                    viewBox="0 0 16 16"
                    className="mr-0.5 size-3 fill-current"
                    aria-hidden="true"
                  >
                    <path d="m5 3 7 5-7 5Z" />
                  </svg>
                </span>
                كيف تبدو التجربة؟
              </a>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[var(--muted)]">
              <span className="flex items-center gap-1.5">
                <Icon name="check" className="size-3.5 text-[var(--accent-text)]" />
                جرّب دون حساب
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="clock" className="size-3.5" />
                على مهلِك، وبوتيرتك
              </span>
              <span>مصمّم لطلاب الأدب</span>
            </div>
            <LandingCompanion />
          </div>
          <div className="relative mx-auto w-full max-w-[590px]">
            <div
              aria-hidden="true"
              className="absolute top-[13%] right-[8%] size-80 rounded-full border border-[var(--line)] md:size-[390px]"
            />
            <picture className="contents">
              <source srcSet="/images/majlis-hero-480.webp 480w, /images/majlis-hero-720.webp 720w, /images/majlis-hero.webp 1000w" sizes="(max-width: 767px) calc(100vw - 48px), (max-width: 1280px) calc(50vw - 40px), 590px" />
              <Image
                src="/images/majlis-hero.webp"
                width={1000}
                height={1000}
                unoptimized
                loading="eager"
                fetchPriority="high"
                alt="تصوّر فني لمجلس يجمع علماء التراث العربي وكتابًا مفتوحًا، وليس صورًا تاريخية للشخصيات"
                className="hero-art relative aspect-square w-full object-contain mix-blend-multiply dark-art"
              />
            </picture>
            <div className="hero-note absolute top-[17%] -right-1 flex max-w-[205px] items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 shadow-[0_8px_32px_#06333d0a] sm:right-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--accent-text)]">
                <Icon name="chat" className="size-4" />
              </span>
              <div>
                <p className="text-[10px] text-[var(--muted)]">سؤالٌ يفتح بابًا</p>
                <p className="mt-1 text-xs font-medium">لِمَ اختار الشاعر هذه الكلمة؟</p>
              </div>
            </div>
            <div className="hero-note-late absolute bottom-[12%] left-0 flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 shadow-[0_8px_32px_#06333d0a]">
              <span className="flex size-8 items-center justify-center rounded-lg bg-[#e7eeea] text-[#316c5a]">
                <Icon name="sparkle" className="size-4" />
              </span>
              <div>
                <p className="text-xs font-medium">المعنى الذي تكتشفه… يبقى.</p>
                <p className="mt-1 text-[10px] text-[var(--muted)]">فكّر. حاور. تذوّق.</p>
              </div>
            </div>
            <span
              aria-hidden="true"
              className="absolute top-[5%] left-[15%] rotate-[-12deg] font-serif text-5xl text-[var(--accent-text)]/75"
            >
              ،
            </span>
          </div>
        </div>
      </section>
      <div className="border-y border-[var(--line)] bg-[var(--panel)]/50">
        <div className="mx-auto grid max-w-[1120px] grid-cols-1 gap-6 px-6 py-7 text-sm sm:grid-cols-3 sm:gap-0">
          {[
            ['chat', 'حوار يقودك، لا إجابة تلقّنك', 'أسئلة صغيرة، واكتشافات كبيرة'],
            ['book', 'من روح تراثنا العربي', 'مناهج عريقة بتجربة معاصرة'],
            ['card', 'كل مجلس يترك أثرًا', 'بطاقة تذوّق تُلخّص رحلتك'],
          ].map(([icon, title, desc], i) => (
            <div
              key={title}
              className={`flex items-center justify-start gap-4 sm:justify-center ${i ? 'sm:border-r sm:border-[var(--line)]' : ''}`}
            >
              <span className="text-[var(--accent-text)]">
                <Icon name={icon} className="size-6" />
              </span>
              <div>
                <b className="text-[13px] font-medium">{title}</b>
                <p className="mt-1 text-[11px] text-[var(--muted)]">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <section
        id="how"
        className="stack-section relative z-10 rounded-t-[36px] bg-[var(--paper)] px-6 py-20 md:py-24"
      >
        <div className="mx-auto max-w-[1160px]">
          <div className="mb-12 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <span className="eyebrow">ليس شرحًا تحفظه، بل معنى تكتشفه</span>
              <h2 className="mt-4 text-3xl leading-relaxed font-semibold md:text-[40px]">
                من قراءة النص، إلى <span className="text-[var(--accent-text)]">صحبته.</span>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-8 text-[var(--muted)]">
              لا نختصر عليك رحلة التفكير.
              <br />
              نجعلها أوضح، وأمتع، وأقرب إليك.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              [
                '٠١',
                'اختر جليسًا يشبه فضولك',
                'لكل محاور زاوية نظر مختلفة. اختر من يرافقك في اكتشاف النص.',
                'user',
              ],
              [
                '٠٢',
                'ادخل النص من باب السؤال',
                'اقرأ، وفكّر، وجرّب إجابتك. كل سؤال يبني على ما اكتشفته.',
                'chat',
              ],
              [
                '٠٣',
                'اخرج بمعنى صنعتَه بنفسك',
                'اجمع قراءتك وأدلتك في بطاقة تذوّق، وعد إليها متى شئت.',
                'card',
              ],
            ].map(([n, title, desc, icon]) => (
              <div
                key={n}
                className="group rounded-[22px] border border-[var(--line)] bg-[var(--panel)] px-7 py-8"
              >
                <div className="mb-8 flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--accent-text)]">
                    <Icon name={icon} className="size-6" />
                  </span>
                  <span className="text-3xl font-light text-[var(--ink)]/20">{n}</span>
                </div>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-3 text-sm leading-8 text-[var(--muted)]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="stack-section relative z-20 overflow-hidden rounded-t-[36px] bg-[#06333D] px-6 py-20 text-[#f8f4ec]">
        <Rosette className="absolute -top-20 -left-20 size-80 text-[#f9c16b] opacity-10" />
        <div className="relative mx-auto grid max-w-[1100px] items-center gap-12 md:grid-cols-2 md:gap-20">
          <div>
            <span className="text-xs tracking-wider text-[#f9c16b]">داخل المجلس</span>
            <h2 className="mt-5 text-3xl leading-[1.7] font-medium md:text-[40px]">
              هنا، السؤال الجيد
              <br />
              بداية <span className="text-[#f9c16b]">الفهم العميق.</span>
            </h2>
            <p className="mt-5 max-w-md text-sm leading-8 text-[#cedbd9]">
              لن تسمع «إجابة خاطئة، حاول مجددًا». ستجد تلميحًا يقرّبك، وسؤالًا يدعوك إلى النظر من زاوية
              أخرى. فالأدب يتّسع لأكثر من قراءة.
            </p>
            <Link prefetch={false}
              href="/majlis"
              className="mt-8 inline-flex items-center gap-4 text-sm text-[#f9c16b]"
            >
              خذ مقعدك في المجلس <Icon name="arrow" />
            </Link>
          </div>
          <div className="rounded-[22px] border border-white/15 bg-white/[.04] p-5 sm:p-7">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4 text-xs">
              <span className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#f9c16b]" />
                لمحة من مجلس جليس
              </span>
              <span className="text-[#a9c1bf]">مثال توضيحي</span>
            </div>
            <blockquote className="rounded-xl border-r-2 border-[#f9c16b] bg-white/5 px-4 py-5 text-center text-lg leading-9">
              «وَخَيْرُ جَليسٍ في الزَّمانِ كِتابُ»
            </blockquote>
            <div className="mt-5 flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f9c16b] font-serif text-lg text-[#06333D]">
                ع
              </span>
              <div>
                <b className="text-xs text-[#f9c16b]">جليسك</b>
                <p className="mt-2 text-sm leading-7">
                  الكتاب لا يتكلم، فكيف صار جليسًا؟ ما الذي تُضيفه هذه الصورة إلى المعنى؟
                </p>
              </div>
            </div>
            <div className="mt-5 mr-10 rounded-xl bg-[#5accd4]/10 px-4 py-3">
              <span className="text-[10px] text-[#80d9de]">أنت</span>
              <p className="mt-1 text-sm leading-7">كأنه صديق يؤنسنا، وليس مجرد أوراق نقرؤها.</p>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[11px] text-[#a9c1bf]">
              <Icon name="sparkle" className="size-3.5 text-[#f9c16b]" />
              هكذا تبدأ… بكلمة منك، وسؤال يفتح لك أفقًا.
            </p>
          </div>
        </div>
      </section>
      <section
        id="mentors"
        className="stack-section relative z-30 rounded-t-[36px] bg-[var(--paper)] px-6 py-20 md:py-24"
      >
        <div className="mx-auto max-w-[1160px]">
          <div className="mb-12 text-center">
            <span className="eyebrow">وجوه من تراثنا، ونوافذ على المعنى</span>
            <h2 className="mt-4 text-3xl leading-normal font-semibold md:text-[40px]">
              مع مَن تحب أن <span className="text-[var(--accent-text)]">تجلس؟</span>
            </h2>
            <p className="mt-4 text-sm text-[var(--muted)]">
              محاورون افتراضيون مستوحون من مناهج أعلام الأدب العربي.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {mentors.map((mentor) => (
              <Link prefetch={false}
                href={
                  profiles.find((p) => idOf(p.mentor) === mentor.id)?.slug
                    ? `/mentors/${profiles.find((p) => idOf(p.mentor) === mentor.id)!.slug}`
                    : '/mentors'
                }
                key={mentor.id}
                className="group rounded-[22px] border border-[var(--line)] bg-[var(--panel)] p-5 transition-transform hover:-translate-y-2"
              >
                <div
                  className={`mentor-art mentor-${mentor.tone} relative flex h-44 items-center justify-center overflow-hidden rounded-2xl`}
                >
                  <Rosette className="absolute size-56 opacity-15" />
                  {portrait && mentor.id==='al-jurjani' ? <MentorPortrait /> : <span aria-hidden="true" className="font-serif text-[105px] leading-none">
                    {mentor.symbol}
                  </span>}
                </div>
                <p className="mt-5 text-[11px] text-[var(--accent-text)]">{mentor.specialty}</p>
                <h3 className="mt-2 text-xl font-semibold">{mentor.name}</h3>
                <p className="mt-3 text-sm leading-7 text-[var(--muted)]">{mentor.bio}</p>
                <div className="mt-6 flex items-center justify-between border-t border-[var(--line)] pt-4 text-xs">
                  <span>تعرّف إلى جليسك</span>
                  <Icon name="arrow" className="size-4 text-[var(--accent-text)]" />
                </div>
              </Link>
            ))}
          </div>
          {!mentors.length && (
            <p className="text-center text-sm text-[var(--muted)]">
              نُهيّئ المحاورين لاستقبالك. عُد إلينا قريبًا.
            </p>
          )}
          <p className="mt-7 text-center text-[11px] leading-6 text-[var(--muted)]">
            هذه الشخصيات محاكاة تعليمية، وليست تمثيلًا تاريخيًا حرفيًا أو نقلًا لأقوال أصحابها.
          </p>
        </div>
      </section>
      <section className="relative z-30 overflow-x-clip bg-[var(--surface)] px-6 py-20">
        <div className="mx-auto grid max-w-[1050px] items-center gap-14 md:grid-cols-2">
          <div className="relative mx-auto w-full max-w-[420px] rotate-[-3deg] rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-7 shadow-[0_12px_45px_#06333d08]">
            <div className="flex items-center justify-between">
              <Logo />
              <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-[10px] text-[var(--accent-text)]">
                ثمرة مجلسك
              </span>
            </div>
            <h3 className="mt-7 text-2xl font-medium">بطاقة التذوّق الأدبي</h3>
            <p className="mt-2 text-xs text-[var(--muted)]">
              من حوارك حول «وخير جليس في الزمان كتاب»
            </p>
            <div className="my-6 border-y border-dashed border-[var(--line)] py-5 text-sm leading-8">
              <b className="text-[var(--accent-text)]">ما اكتشفته</b>
              <p>الكتاب ليس وعاءً للمعرفة فحسب؛ إنه صحبة تمتدّ مع الزمن.</p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <span className="flex items-center gap-2">
                <Icon name="check" className="size-4 text-[var(--accent-text)]" />
                قراءة تدعمها أدلة
              </span>
              <span className="flex items-center gap-2">
                <Icon name="check" className="size-4 text-[var(--accent-text)]" />
                خطوتك التالية واضحة
              </span>
            </div>
            <div className="absolute -bottom-5 -left-4 flex size-16 items-center justify-center rounded-full border-[5px] border-[var(--surface)] bg-[var(--primary)] text-white">
              <Icon name="card" className="size-7" />
            </div>
          </div>
          <div>
            <span className="eyebrow">لن تغادر المجلس خالي الوفاض</span>
            <h2 className="mt-4 text-3xl leading-[1.65] font-semibold md:text-[38px]">
              ليست درجةً فحسب،
              <br />
              إنها <span className="text-[var(--accent-text)]">أثر رحلتك.</span>
            </h2>
            <p className="mt-5 text-sm leading-8 text-[var(--muted)]">
              بطاقة تجمع ما اكتشفته، والأدلة التي استندت إليها، وما يمكنك تطويره. لتعرف كيف تفكّر، لا
              ما الذي تحفظه.
            </p>
            <Link prefetch={false}
              href="/majlis"
              className="mt-7 inline-flex items-center gap-3 text-sm font-medium"
            >
              ابدأ رحلتك نحو أول بطاقة{' '}
              <Icon name="arrow" className="size-4 text-[var(--accent-text)]" />
            </Link>
          </div>
        </div>
      </section>
      <section className="relative z-30 overflow-hidden bg-[var(--paper)] px-6 py-20 text-center">
        <Rosette className="absolute top-10 -right-12 size-52 text-[var(--accent-text)] opacity-10" />
        <span className="eyebrow">المجلس مفتوح، ومقعدك ينتظرك</span>
        <h2 className="mt-4 text-3xl leading-relaxed font-semibold md:text-[44px]">
          لكل نصّ حكاية. <span className="text-[var(--accent-text)]">اكتشف حكايتك معه.</span>
        </h2>
        <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
          ابدأ بسؤال، ودع فضولك يقود بقيّة الرحلة.
        </p>
        <Link prefetch={false} href="/majlis" className="primary-button mt-8 min-h-13 px-7!">
          ابدأ مجلسك الآن <Icon name="arrow" />
        </Link>
        <p className="mt-4 text-[10px] text-[var(--muted)]">
          النسخة الحالية: استكشف جليس واختر محاورك · المجلس الكامل قيد التطوير
        </p>
      </section>
    </main>
  )
}
