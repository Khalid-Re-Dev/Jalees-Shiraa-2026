import type { DebateTopic } from './types'
import { idOf } from './learning'

export interface DebateProvider {
  readonly mode: 'authored'
  eligibleMentors(topic: DebateTopic): string[]
  contribution(
    topic: DebateTopic,
    round: number,
    mentor: string,
  ): NonNullable<NonNullable<DebateTopic['rounds']>[number]['contributions']>[number] | undefined
}
// Live/user debates must implement their own authorization, moderation and
// persistence service; authored scenarios never impersonate such a service.
export const authoredDebate: DebateProvider = {
  mode: 'authored',
  eligibleMentors(topic) {
    const rounds = topic.rounds ?? []
    if (!rounds.length) return []
    return [
      ...new Set(
        (rounds[0].contributions ?? [])
          .map((c) => idOf(c.mentor))
          .filter((id): id is string => !!id),
      ),
    ].filter((id) => rounds.every((r) => r.contributions?.some((c) => idOf(c.mentor) === id)))
  },
  contribution(topic, round, mentor) {
    return topic.rounds?.[round]?.contributions?.find((c) => idOf(c.mentor) === mentor)
  },
}
