import assert from 'node:assert/strict'
import { createIdentityProvider, readIdentityConfig, IdentityFailure } from '../server/ai/identity.ts'

// Operator-only, manual live smoke. Never commit credentials or use real student accounts.
async function main(){
  const settings=readIdentityConfig(process.env)
  assert.ok(settings,'Explicit synthetic identity mode required')
  const provider=createIdentityProvider(settings)
  const accounts=['A','B'].map(suffix=>({
    email:process.env['JALEES_TEST_EMAIL_'+suffix],
    password:process.env['JALEES_TEST_PASSWORD_'+suffix],
    subject:process.env['JALEES_TEST_SUBJECT_'+suffix]
  }))
  assert.ok(accounts.every(a=>a.email&&a.password&&a.subject&&settings.allowedSubjects.has(a.subject)))
  assert.notEqual(accounts[0].subject,accounts[1].subject)
  const grants=[]
  try{
    for(const account of accounts){
      const grant=await provider.login(account.email,account.password)
      grants.push(grant)
      assert.equal(grant.identity.subject,account.subject)
      assert.deepEqual(await provider.verify(grant.token),grant.identity)
    }
    assert.notEqual(grants[0].identity.sessionId,grants[1].identity.sessionId)
    const parts=grants[0].token.split('.')
    const signature=Buffer.from(parts[2],'base64url')
    signature[0]^=1
    const forged=[parts[0],parts[1],signature.toString('base64url')].join('.')
    await assert.rejects(provider.verify(forged),error=>error instanceof IdentityFailure&&error.status===403)
    await assert.rejects(provider.verify('invalid-token'),error=>error instanceof IdentityFailure&&error.status===403)
    console.log('LIVE_AUTH_VERIFICATION_PASS: two distinct authenticated subjects and forged-token denial')
  }finally{
    const outcomes=await Promise.allSettled(grants.map(g=>provider.logout(g.token)))
    if(outcomes.some(r=>r.status==='rejected'))throw Error('Remote logout unconfirmed')
  }
  console.log('LIVE_AUTH_LOGOUT_REQUESTS_PASS')
  for(const grant of grants)
    await assert.rejects(provider.verify(grant.token),error=>error instanceof IdentityFailure&&error.status===403)
  console.log('LIVE_AUTH_REVOKED_SESSION_DENIAL_PASS')
}
try{await main()}catch{console.error('LIVE_AUTH_SMOKE_FAILED: review configuration, account state and Auth logs privately');process.exitCode=1}
