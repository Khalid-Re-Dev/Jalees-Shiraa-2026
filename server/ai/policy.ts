import { readFileSync } from 'node:fs'
import type { Scope } from './retrieval.ts'
import { isDomain } from './context.ts'

const mentorIds = ['al-jurjani','al-jahiz','ibn-tabataba'] as const
type MentorId = typeof mentorIds[number]
type Kind = 'explanation' | 'question' | 'hint' | 'feedback'
const exact = (v: unknown, keys: readonly string[]): v is Record<string,unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).sort().join('|') === [...keys].sort().join('|')
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && Buffer.byteLength(v,'utf8') <= max

/** Trusted, versioned internal prompt subset. No student or provider can supply this file. */
export function parsePolicy(raw: string) {
  if (Buffer.byteLength(raw,'utf8') > 8192) throw Error('Policy pack too large')
  const p: unknown = JSON.parse(raw)
  if (!exact(p,['schemaVersion','version','status','shared','general','majlis','mentors','review','limits']) ||
      p.schemaVersion !== 1 || p.version !== '1.0.0-internal' || p.status !== 'internal-synthetic-only' ||
      !text(p.shared,600) || !text(p.general,400) || !text(p.majlis,450) || !text(p.review,400) ||
      !exact(p.mentors,mentorIds) || !mentorIds.every(id=>text(p.mentors && (p.mentors as Record<string,unknown>)[id],250)) ||
      !exact(p.limits,['maxHints','maxCalls','scope','stages','publicEnabled']) ||
      p.limits.maxHints !== 2 || p.limits.maxCalls !== 2 || p.limits.scope !== 'literature' ||
      p.limits.stages !== 4 || p.limits.publicEnabled !== false) throw Error('Invalid internal policy pack')
  const mentors = p.mentors as Record<MentorId,string>
  return Object.freeze({
    version:p.version, shared:p.shared, general:p.general, majlis:p.majlis, review:p.review,
    mentors:Object.freeze({...mentors}), limits:Object.freeze({maxHints:2,maxCalls:2,scope:'literature',stages:4,publicEnabled:false}),
  })
}
export const internalPolicy = parsePolicy(readFileSync(new URL('./policies/internal/v1/policy.json',import.meta.url),'utf8'))

export function policyInstruction(scope: Scope, kind: Kind) {
  if (!isDomain(scope.domain) || (scope.mode === 'majlis' && scope.domain !== internalPolicy.limits.scope)) throw Error('Unsupported internal scope')
  if (scope.mode === 'general' && kind === 'explanation' && scope.mentor === '')
    return internalPolicy.shared+'\n'+internalPolicy.general
  if (scope.mode === 'majlis' && kind !== 'explanation' && mentorIds.some(id=>id===scope.mentor))
    return internalPolicy.shared+'\n'+internalPolicy.majlis+'\n'+internalPolicy.mentors[scope.mentor as MentorId]
  throw Error('Unsupported internal mode or mentor')
}
