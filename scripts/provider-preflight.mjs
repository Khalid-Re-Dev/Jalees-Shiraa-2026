// Offline operator-evidence checklist. Never authorizes or performs inference.
export const candidateModel = '@cf/google/gemma-4-26b-a4b-it'
export const minimumTrialNeurons = 1000
const fields = ['checkedOn', 'country', 'plan', 'noPaymentMethod', 'noPaidServices', 'noGatewayCredits', 'model', 'modelAvailable', 'remainingNeurons', 'adultSyntheticTermsChecked']

export function assessProviderEvidence(evidence, utcDay) {
  const pending = []
  if (typeof utcDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(utcDay) || !Number.isFinite(Date.parse(utcDay)) || new Date(utcDay).toISOString().slice(0, 10) !== utcDay) return { evidenceComplete: false, pending: ['invalid_verification_date'] }
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence) || Object.keys(evidence).some(key => !fields.includes(key))) return { evidenceComplete: false, pending: ['invalid_evidence_shape'] }
  const own = Object.fromEntries(fields.map(key => [key, Object.hasOwn(evidence, key) ? evidence[key] : undefined]))
  const checks = [
    ['freshness', own.checkedOn === utcDay],
    ['country', own.country === 'YE'],
    ['free_plan', own.plan === 'workers-free'],
    ['no_payment_method', own.noPaymentMethod === true],
    ['no_paid_services', own.noPaidServices === true],
    ['no_gateway_credits', own.noGatewayCredits === true],
    ['fixed_model', own.model === candidateModel],
    ['account_model_availability', own.modelAvailable === true],
    ['remaining_quota', Number.isSafeInteger(own.remainingNeurons) && own.remainingNeurons >= minimumTrialNeurons && own.remainingNeurons <= 10000],
    ['adult_synthetic_terms', own.adultSyntheticTermsChecked === true],
  ]
  for (const [name, passed] of checks) if (!passed) pending.push(name)
  return { evidenceComplete: pending.length === 0, pending }
}
