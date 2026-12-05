import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readStagingConfig } from '../server/ai/staging-config.ts'

// Deliberately synthetic fixture, never used as an operational secret.
const secret = '0123456789abcdef'.repeat(4)
const origin = 'https://jalees-example-staging.onrender.com'
const base = {
  JALEES_DEPLOYMENT_MODE: 'staging', AI_PROVIDER: 'mock', AI_LIVE: 'false',
  AI_ADULT_SYNTHETIC_TEST: 'true', JALEES_STAGING_ORIGIN: origin,
  RENDER_EXTERNAL_URL: origin, NEXT_PUBLIC_JALEES_STAGING_ORIGIN: origin, PORT: '10000',
  JALEES_STAGING_ACCESS_SECRET: secret, NODE_ENV: 'production',
}
test('staging config accepts only explicit dedicated mock settings; does not return the secret', () => {
  const config = readStagingConfig(base)
  assert.equal(config.origin, origin)
  assert.equal(config.port, 10000)
  assert.deepEqual(config.accessDigest, createHash('sha256').update(secret).digest())
  assert.ok(!JSON.stringify(config).includes(secret))
})
test('staging config fails closed on missing settings, live/provider and local/internal modes', () => {
  for (const key of ['JALEES_DEPLOYMENT_MODE', 'AI_PROVIDER', 'AI_LIVE', 'AI_ADULT_SYNTHETIC_TEST',
    'JALEES_STAGING_ORIGIN', 'NEXT_PUBLIC_JALEES_STAGING_ORIGIN', 'PORT', 'JALEES_STAGING_ACCESS_SECRET']) {
    assert.throws(() => readStagingConfig({...base, [key]: undefined}), /^Error: Invalid protected staging configuration$/)
  }
  for (const override of [
    {AI_PROVIDER:'groq'}, {AI_LIVE:'true'}, {AI_ADULT_SYNTHETIC_TEST:'false'},
    {JALEES_DEPLOYMENT_MODE:'production'}, {AI_LOCAL_ASSISTANT:'true'},
    {AI_LOCAL_DYNAMIC_MOCK:'true'}, {AI_INTERNAL_TEST:'true'},
    {AI_INTERNAL_TOKEN:'synthetic'}, {AI_INDEX:'synthetic'}, {GROQ_API_KEY:'synthetic'},
    {GROQ_MODEL:'synthetic'}, {CI:'true'}, {NODE_ENV:'test'},
  ]) assert.throws(() => readStagingConfig({...base,...override}), /Invalid protected staging configuration/)
})
test('staging config rejects invalid origins, ports and secrets without echoing values', () => {
  for (const bad of ['http://jalees-example-staging.onrender.com', origin+'/', origin+'?x=1',
    'https://jalees-shiraa-2026.onrender.com', 'https://jalees-shiraa-2026-preview.onrender.com',
    'https://example.com', 'https://a.onrender.com.evil.example', 'https://a.onrender.com:443']) {
    assert.throws(() => readStagingConfig({...base, JALEES_STAGING_ORIGIN:bad, RENDER_EXTERNAL_URL:bad}), /Invalid protected staging configuration/)
  }
  assert.throws(() => readStagingConfig({...base, RENDER_EXTERNAL_URL:'https://other.onrender.com'}), /Invalid protected staging configuration/)
  assert.throws(() => readStagingConfig({...base, NEXT_PUBLIC_JALEES_STAGING_ORIGIN:'https://other.onrender.com'}), /Invalid protected staging configuration/)
  for (const PORT of ['0','65536','1e4','010000','-1','18012','18013','19099']) {
    assert.throws(() => readStagingConfig({...base, PORT}), /Invalid protected staging configuration/)
  }
  for (const value of ['', 'short-secret', 'z'.repeat(64)]) {
    assert.throws(() => readStagingConfig({...base, JALEES_STAGING_ACCESS_SECRET:value}),
      {message:'Invalid protected staging configuration'})
  }
})
