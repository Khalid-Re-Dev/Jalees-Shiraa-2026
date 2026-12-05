import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export interface Evidence { id: string; text: string }
export interface Scope { mode: 'general' | 'majlis'; domain: string; mentor: string }
interface Metadata {
  provenance: string; reviewer: string; version: string; rights: string
  domain: string; modes: Scope['mode'][]; mentors: string[]; synthetic: boolean
}
export interface Chunk extends Evidence { lesson: string; stage: number; approved: boolean; metadata?: Metadata }

function validMetadata(chunk: Chunk) {
  const m = chunk.metadata
  const fields = Object.keys(chunk).sort().join()
  if (!m) return fields === 'approved,id,lesson,stage,text'
  const tags = (values: unknown): values is string[] => Array.isArray(values) &&
    values.every(v => typeof v === 'string' && /^[a-z0-9-]{1,64}$/.test(v))
  return fields === 'approved,id,lesson,metadata,stage,text' &&
    Object.keys(m).sort().join() === 'domain,mentors,modes,provenance,reviewer,rights,synthetic,version' &&
    [m.provenance,m.reviewer,m.version,m.rights,m.domain].every(v => typeof v === 'string' && v.trim() && v.length <= 512) &&
    typeof m.synthetic === 'boolean' && tags(m.mentors) && tags(m.modes) && m.modes.length > 0 &&
    new Set(m.modes).size === m.modes.length && new Set(m.mentors).size === m.mentors.length &&
    m.modes.every(v => v === 'general' || v === 'majlis') && (!m.modes.includes('majlis') || m.mentors.length > 0)
}

type SearchChunk = Pick<Chunk,'id'|'text'|'lesson'|'stage'> & {metadata?: Pick<Metadata,'domain'|'modes'|'mentors'>}

function eligible(chunk: SearchChunk, lesson: string, stage: number, scope?: Scope) {
  if (!scope) return chunk.lesson === lesson && chunk.stage === stage
  const m = chunk.metadata
  return m?.domain === scope.domain && m.modes.includes(scope.mode) &&
    (scope.mode === 'general' || (m.mentors.includes(scope.mentor) && chunk.lesson === lesson && chunk.stage === stage))
}

export const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const cost = (value: string) => Buffer.byteLength(value, 'utf8')
const stop = new Set(['في', 'من', 'ما', 'هل', 'عن', 'الي', 'علي', 'ثم', 'هذا', 'كيف'])
const synonyms = new Map([['صوره', 'تصوير'], ['تصوير', 'صوره'], ['لفظ', 'كلمه'], ['كلمه', 'لفظ']])
export function terms(text: string) {
  const normalized = text.normalize('NFKC').replace(/[\u064b-\u065f\u0670ـ]/gu, '')
    .replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase()
  return (normalized.match(/[\p{L}\p{N}]+/gu) ?? []).map(t => t.replace(/^(?:[وف]?[بك]?ال|[وف]?لل)(?=[\u0621-\u064a]{3,}$)/u, ''))
    .filter(t => t.length > 1 && !stop.has(t))
}
function collectPostings(chunks: readonly Evidence[]) {
  const postings: Record<string, [number, number][]> = Object.create(null)
  const lengths = []
  for (const [i, chunk] of chunks.entries()) {
    const tokens = terms(chunk.text)
    lengths.push(tokens.length)
    const counts = new Map<string,number>()
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1)
    for (const [t, n] of counts) (postings[t] ??= []).push([i, n])
  }
  return {lengths,postings}
}
export function build(chunks: Chunk[]) {
  const ids = new Set()
  for (const chunk of chunks) {
    const { id, lesson, stage, approved, text } = chunk
    if (!validMetadata(chunk) ||
      ![id, lesson].every(x => typeof x === 'string' && /^[a-z0-9-]{1,64}$/.test(x)) ||
      ids.has(id) || approved !== true || !Number.isInteger(stage) || stage < 0 || stage > 3 ||
      typeof text !== 'string' || !text.trim() || cost(text) > 8192) throw Error('Invalid reviewed chunk')
    ids.add(id)
  }
  const {lengths,postings}=collectPostings(chunks)
  const data = { schema: 1, chunks, lengths, postings }
  return { ...data, version: digest(data) }
}
export function loadIndex(path: string, capacity = 128) {
  const data = JSON.parse(readFileSync(path, 'utf8'))
  const expected = build(data.chunks)
  if (JSON.stringify(expected) !== JSON.stringify(data)) throw Error('Index integrity failure')
  const { chunks, lengths, postings, version } = expected
  return {version,syntheticOnly:chunks.length > 0 && chunks.every(chunk => chunk.metadata?.synthetic === true),
    search: makeSearch(chunks,lengths,postings,version,capacity)}
}

// Shared retrieval math. The review interface returns only a search function,
// never an approved runtime index, syntheticOnly flag, or serialized artifact.
function makeSearch(chunks: readonly SearchChunk[], lengths: number[], postings: Record<string,[number,number][]>, version:string, capacity:number) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw Error('Invalid cache capacity')
  const avg = lengths.reduce((a,b) => a+b, 0) / chunks.length || 1
  const cache = new Map<string, Evidence[]>()
  return function search(query: string, lesson: string, stage: number, budget: number, scope?: Scope) {
    const tokens = [...new Set(terms(query))]
    const key = digest([version, tokens, lesson, stage, budget, scope])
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
    const scores = new Map<number,number>()
    for (const [t, weight] of weights) {
      const rows = postings[t] ?? []
      const idf = Math.log1p((chunks.length - rows.length + 0.5) / (rows.length + 0.5))
      for (const [i, tf] of rows) {
        if (!eligible(chunks[i], lesson, stage, scope)) continue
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
    if (cache.size > capacity) cache.delete(cache.keys().next().value!)
    return { chunks: structuredClone(selected), hit: false }
  }
}

/** Offline editorial evaluation only. The runtime loader still requires approved chunks. */
export function createReviewSearch(input:readonly SearchChunk[]) {
  const chunks=structuredClone(input)
  const {lengths,postings}=collectPostings(chunks)
  return makeSearch(chunks,lengths,postings,digest(chunks),128)
}
