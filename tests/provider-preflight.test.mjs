import test from 'node:test'
import assert from 'node:assert/strict'
import { assessProviderEvidence, candidateModel, minimumTrialNeurons } from '../scripts/provider-preflight.mjs'

const day = '2026-12-06'
const fixture = { checkedOn: day, country: 'YE', plan: 'workers-free', noPaymentMethod: true, noPaidServices: true, noGatewayCredits: true, model: candidateModel, modelAvailable: true, remainingNeurons: minimumTrialNeurons, adultSyntheticTermsChecked: true }

test('missing evidence stays pending; a complete synthetic fixture is only evidence-complete', () => {
  assert.equal(assessProviderEvidence({}, day).pending.length, 10)
  assert.deepEqual(assessProviderEvidence(fixture, day), { evidenceComplete: true, pending: [] })
})
test('every required account field is fail-closed if missing or invalid', () => {
  for (const key of Object.keys(fixture)) {
    const missing = { ...fixture }; delete missing[key]
    assert.equal(assessProviderEvidence(missing, day).evidenceComplete, false, key)
  }
  for (const patch of [{ plan: 'workers-paid' }, { country: 'US' }, { noPaymentMethod: 'true' }, { noPaidServices: false }, { noGatewayCredits: false }, { model: 'other' }, { modelAvailable: false }, { adultSyntheticTermsChecked: false }]) {
    assert.equal(assessProviderEvidence({ ...fixture, ...patch }, day).evidenceComplete, false)
  }
})
test('rejects stale evidence, invalid dates, impossible quotas and unexpected fields without echoing them', () => {
  assert.equal(assessProviderEvidence(fixture, '2026-12-07').evidenceComplete, false)
  assert.equal(assessProviderEvidence(fixture, '2026-02-30').evidenceComplete, false)
  for (const remainingNeurons of [NaN, Infinity, -1, 999, 1000.1, 10001, '1000']) assert.equal(assessProviderEvidence({ ...fixture, remainingNeurons }, day).evidenceComplete, false)
  assert.deepEqual(assessProviderEvidence({ ...fixture, unexpected: 'not returned' }, day), { evidenceComplete: false, pending: ['invalid_evidence_shape'] })
  assert.equal(assessProviderEvidence(null, day).evidenceComplete, false)
  assert.equal(assessProviderEvidence(Object.create(fixture), day).evidenceComplete, false)
})
