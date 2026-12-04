import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const cost = value => Buffer.byteLength(value, 'utf8')
const stop = new Set(['في', 'من', 'ما', 'هل', 'عن', 'الي', 'علي', 'ثم', 'هذا', 'كيف'])
const synonyms = new Map([['صوره', 'تصوير'], ['تصوير', 'صوره'], ['لفظ', 'كلمه'], ['كلمه', 'لفظ']])
export function terms(text) {
  const normalized = text.normalize('NFKC').replace(/[\u064b-\u065f\u0670ـ]/gu, '')
    .replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase()
  return (normalized.match(/[\p{L}\p{N}]+/gu) ?? []).map(t => t.length > 4 ? t.replace(/^ال/u, '') : t)
    .filter(t => t.length > 1 && !stop.has(t))
}
export function build(chunks) {
  const ids = new Set()
  const postings = Object.create(null)
  const lengths = []
  for (const [i, chunk] of chunks.entries()) {
    const { id, lesson, stage, approved, text } = chunk
    if (Object.keys(chunk).sort().join() !== 'approved,id,lesson,stage,text' ||
      ![id, lesson].every(x => typeof x === 'string' && /^[a-z0-9-]{1,64}$/.test(x)) ||
      ids.has(id) || approved !== true || !Number.isInteger(stage) || stage < 0 || stage > 3 ||
      typeof text !== 'string' || !text.trim() || cost(text) > 8192) throw Error('Invalid reviewed chunk')
    ids.add(id)
    const tokens = terms(text)
    lengths.push(tokens.length)
    const counts = new Map()
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1)
    for (const [t, n] of counts) (postings[t] ??= []).push([i, n])
  }
  const data = { schema: 1, chunks, lengths, postings }
  return { ...data, version: digest(data) }
}
export function loadIndex(path, capacity = 128) {
  const data = JSON.parse(readFileSync(path, 'utf8'))
  const expected = build(data.chunks)
  if (JSON.stringify(expected) !== JSON.stringify(data)) throw Error('Index integrity failure')
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw Error('Invalid cache capacity')
  const { chunks, lengths, postings, version } = expected
  const avg = lengths.reduce((a,b) => a+b, 0) / chunks.length || 1
  const cache = new Map()
  return { version, search(query, lesson, stage, budget) {
    const tokens = [...new Set(terms(query))]
    const key = digest([version, tokens, lesson, stage, budget])
    const cached = cache.get(key)
    if (cached) {
      cache.delete(key)
      cache.set(key, cached)
      return { chunks: structuredClone(cached), hit: true }
    }
    const weights = new Map(tokens.map(t => [t, 1]))
    for (const t of tokens) {
      const alias = synonyms.get(t)
      if (alias && !weights.has(alias)) weights.set(alias, 0.35)
    }
    const scores = new Map()
    for (const [t, weight] of weights) {
      const rows = postings[t] ?? []
      const idf = Math.log1p((chunks.length - rows.length + 0.5) / (rows.length + 0.5))
      for (const [i, tf] of rows) {
        if (chunks[i].lesson !== lesson || chunks[i].stage !== stage) continue
        const score = weight * idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * lengths[i] / avg))
        scores.set(i, (scores.get(i) ?? 0) + score)
      }
    }
    const selected = []
    for (const [i] of [...scores].sort(([a,x],[b,y]) => y-x || a-b)) {
      const { id, text } = chunks[i]
      const size = cost(JSON.stringify({ id, text })) + 1
      if (size > budget) continue
      selected.push({ id, text })
      budget -= size
    }
    cache.set(key, selected)
    if (cache.size > capacity) cache.delete(cache.keys().next().value)
    return { chunks: structuredClone(selected), hit: false }
  } }
}
