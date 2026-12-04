import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

// Compile these dependency-light domain modules in memory so the tests use
// their real implementation without requiring a running Next/Payload server.
async function domainModule(path, dependencies = {}) {
  const source = await fs.readFile(new URL(path, import.meta.url), 'utf8')
  let output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  for (const [specifier, target] of Object.entries(dependencies))
    output = output
      .replaceAll(`'${specifier}'`, JSON.stringify(target))
      .replaceAll(`"${specifier}"`, JSON.stringify(target))
  const url = `data:text/javascript;base64,${Buffer.from(output).toString('base64')}`
  return { module: await import(url), url }
}
const education = await domainModule('../src/lib/jalees/education.ts')
const learning = await domainModule('../src/lib/jalees/learning.ts', {
  './education': education.url,
})
const debate = await domainModule('../src/lib/jalees/debate.ts', { './learning': learning.url })
const features = await domainModule('../src/lib/jalees/features.ts')
const { canUseHint, sessionQuestion, evaluateInContext, learningIndicators, idOf } = learning.module
const { authoredDebate } = debate.module

test('guided assistance gives a light hint but delays explanations until attempts', () => {
  assert.equal(canUseHint(0, 0, 'explore', 'guided'), true)
  assert.equal(canUseHint(1, 0, 'explore', 'guided'), false)
  assert.equal(canUseHint(2, 1, 'explore', 'guided'), false)
  assert.equal(canUseHint(2, 2, 'explore', 'guided'), true)
})
test('practice and independent assistance require genuine preceding attempts', () => {
  assert.equal(canUseHint(0, 0, 'practice', 'guided'), false)
  assert.equal(canUseHint(0, 1, 'practice', 'guided'), true)
  assert.equal(canUseHint(2, 2, 'explore', 'independent'), false)
  assert.equal(canUseHint(2, 3, 'explore', 'independent'), true)
  assert.equal(canUseHint(3, 10, 'explore', 'guided'), false)
})
test('mentor, level and goal materially change the question', () => {
  const base = { question: 'ما معنى النص؟' }
  const profile = {
    stageQuestions: [{ foundation: 'كيف تتصل كلمتان؟', advanced: 'اختبر علاقة الإسناد بالتقييد.' }],
  }
  const simple = sessionQuestion(base, profile, 0, 'foundation', 'explore')
  const advanced = sessionQuestion(base, profile, 0, 'advanced', 'practice')
  assert.match(simple, /تتصل كلمتان/)
  assert.match(advanced, /الإسناد/)
  assert.match(advanced, /دعوى محددة/)
  assert.notEqual(simple, advanced)
  assert.equal(sessionQuestion(base, undefined, 0, 'foundation', 'explore'), base.question)
})
test('known misconceptions trigger a question only at the applicable stage', () => {
  const guide = {
    misconceptions: [{ stage: 0, phrase: 'العظيم ضخم الجسم', followUp: 'هل يتعلق الأمر بالهمة؟' }],
  }
  const answer = {
    response: 'أرى أن العظيم ضخم الجسم لأن الشاعر يصف الأشخاص',
    evidence: 'العظيم',
    help: 0,
  }
  assert.equal(evaluateInContext(answer, 'العظيم', 0, guide).feedback, 'هل يتعلق الأمر بالهمة؟')
  assert.equal(evaluateInContext(answer, 'العظيم', 1, guide).ready, true)
})
test('learning indicators describe observable actions, not correctness', () => {
  const result = learningIndicators(
    [
      {
        response: 'أرى أن الشاعر يربط الفكرة بالهمة في هذا البيت',
        evidence: 'العزم',
        help: 1,
        attempts: 2,
      },
      { response: 'رأي قصير', evidence: '', help: 0, attempts: 1 },
    ],
    'أهل العزم',
  )
  assert.deepEqual(result, { evidenced: 1, assisted: 1, revised: 1 })
})
test('relationship identity supports IDs and populated relationships', () => {
  assert.equal(idOf('abc'), 'abc')
  assert.equal(idOf({ id: 'abc', name: 'محاور' }), 'abc')
  assert.equal(idOf(null), undefined)
})
test('debates admit only participants with contributions in every round', () => {
  const topic = {
    rounds: [
      {
        contributions: [
          { mentor: 'a', claim: 'أ' },
          { mentor: { id: 'b' }, claim: 'ب' },
          { mentor: 'c' },
        ],
      },
      {
        contributions: [
          { mentor: 'a', claim: 'أ٢' },
          { mentor: 'b', claim: 'ب٢' },
        ],
      },
    ],
  }
  assert.deepEqual(authoredDebate.eligibleMentors(topic), ['a', 'b'])
  assert.equal(authoredDebate.contribution(topic, 1, 'b').claim, 'ب٢')
  assert.equal(authoredDebate.contribution(topic, 3, 'b'), undefined)
  assert.deepEqual(authoredDebate.eligibleMentors({ rounds: [] }), [])
})
test('future features never pretend to have a working entry point', () => {
  assert.ok(
    features.module.learningFeatures.some((f) => f.status === 'available' && f.href === '/debates'),
  )
  for (const feature of features.module.learningFeatures.filter((f) => f.status !== 'available'))
    assert.equal('href' in feature, false)
})
test('transfer evidence must come from the new text, not the previous session', () => {
  const answer = {
    response: 'أرى أن الصورة تحفز القارئ على طلب المعالي وعدم الاستسلام',
    evidence: 'أهل العزم',
    help: 0,
  }
  assert.equal(education.module.guidedDemo.evaluate(answer, 'فلا تقنع بما دون النجوم').ready, false)
})
