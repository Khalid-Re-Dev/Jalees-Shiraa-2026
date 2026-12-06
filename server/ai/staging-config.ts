import { createHash } from 'node:crypto'

/** Dedicated staging startup settings, validated before opening a listener. */
export function readStagingConfig(env: NodeJS.ProcessEnv) {
  const invalid = () => { throw new Error('Invalid protected staging configuration') }
  if (env.JALEES_DEPLOYMENT_MODE !== 'staging' ||
      env.AI_PROVIDER !== 'mock' || env.AI_LIVE !== 'false' ||
      env.AI_ADULT_SYNTHETIC_TEST !== 'true' ||
      env.CI || env.NODE_ENV === 'test' ||
      env.AI_LOCAL_ASSISTANT || env.AI_LOCAL_DYNAMIC_MOCK || env.AI_INTERNAL_TEST ||
      env.AI_INTERNAL_TOKEN || env.AI_INDEX || env.GROQ_API_KEY || env.GROQ_MODEL || env.OPENROUTER_API_KEY || env.OPENROUTER_MODEL || env.JALEES_COMMITTEE_DEMO ||
      Object.keys(env).some(k=>/^(?:JALEES_LIVE_PREVIEW|JALEES_HOSTED_LIVE)/.test(k)&&!!env[k])) return invalid()
  return readStagingNetworkConfig(env)
}

/** Network settings only; callers must first validate their distinct execution mode. */
export function readStagingNetworkConfig(env:NodeJS.ProcessEnv){
  const invalid=()=>{throw Error('Invalid protected staging configuration')}
  const origin = env.JALEES_STAGING_ORIGIN ?? ''
  if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/.test(origin) ||
      origin === 'https://jalees-shiraa-2026.onrender.com' ||
      origin === 'https://jalees-shiraa-2026-preview.onrender.com' ||
      env.NEXT_PUBLIC_JALEES_STAGING_ORIGIN !== origin ||
      (env.RENDER_EXTERNAL_URL !== undefined && env.RENDER_EXTERNAL_URL !== origin)) return invalid()

  const rawPort = env.PORT ?? ''
  const port = Number(rawPort)
  if (!/^[1-9][0-9]{0,4}$/.test(rawPort) || port > 65535 ||
      [18012, 18013, 19099].includes(port)) return invalid()

  const secret = env.JALEES_STAGING_ACCESS_SECRET ?? ''
  if (!/^[a-f0-9]{64}$/.test(secret)) return invalid()
  return { origin, port, accessDigest: createHash('sha256').update(secret, 'utf8').digest() }
}
