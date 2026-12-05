export const mascotExpressions = ['idle', 'curious', 'serious', 'confused', 'thinking', 'happy', 'concerned', 'calm'] as const
export type MascotExpression = typeof mascotExpressions[number]

// Only confirmed application events select an expression. No learner emotion inference.
export type MascotEvent = 'ready' | 'sending' | 'clarification' | 'accepted' | 'hint' | 'feedback' | 'insufficient_knowledge' | 'out_of_scope' | 'provider_error' | 'cancelled' | 'rest'
export function mascotFor(event: MascotEvent): MascotExpression {
  switch (event) {
    case 'sending': return 'thinking'
    case 'clarification': return 'curious'
    case 'accepted': return 'happy'
    case 'provider_error': return 'concerned'
    case 'hint': case 'feedback': case 'rest': return 'calm'
    default: return 'idle'
  }
}
