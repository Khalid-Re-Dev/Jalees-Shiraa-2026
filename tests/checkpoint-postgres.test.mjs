import test from 'node:test'
import assert from 'node:assert/strict'
import { readCheckpointConfig } from '../server/ai/checkpoint-postgres.ts'
const ref='abcdefghijklmnopqrst'
const origin='https://'+ref+'.supabase.co'
const good={
  JALEES_CHECKPOINT_MODE:'postgres-test',JALEES_IDENTITY_MODE:'supabase-test',
  JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',AI_ADULT_SYNTHETIC_TEST:'true',
  JALEES_CHECKPOINT_DB_URL:'postgresql://jalees_checkpoint_executor.'+ref+':'+('p'.repeat(32))+'@aws-0-us-west-1.pooler.supabase.com:5432/postgres',
  JALEES_CHECKPOINT_HMAC_KEY:'a'.repeat(64)
}
test('checkpoint transport is explicit, synthetic-only and bound to the identity project and restricted pooler role',()=>{
  assert.equal(readCheckpointConfig({},undefined),undefined)
  assert.equal(readCheckpointConfig({JALEES_CHECKPOINT_MODE:'off'},origin),undefined)
  const c=readCheckpointConfig(good,origin)
  assert.equal(c.username,'jalees_checkpoint_executor.'+ref)
  assert.equal(c.key.byteLength,32)
  for(const override of [
    {JALEES_CHECKPOINT_MODE:'off'},{JALEES_IDENTITY_MODE:'off'},{JALEES_DEPLOYMENT_MODE:'production'},
    {AI_PROVIDER:'groq'},{AI_LIVE:'true'},{AI_ADULT_SYNTHETIC_TEST:'false'},
    {JALEES_CHECKPOINT_HMAC_KEY:'short'},{NEXT_PUBLIC_JALEES_CHECKPOINT_DB_URL:'bad'},
    {JALEES_CHECKPOINT_DB_URL:good.JALEES_CHECKPOINT_DB_URL.replace('jalees_checkpoint_executor.','postgres.')},
    {JALEES_CHECKPOINT_DB_URL:good.JALEES_CHECKPOINT_DB_URL.replace(ref,'00000000000000000000')},
    {JALEES_CHECKPOINT_DB_URL:good.JALEES_CHECKPOINT_DB_URL.replace(':5432',':6543')},
    {JALEES_CHECKPOINT_DB_URL:good.JALEES_CHECKPOINT_DB_URL+'?sslmode=disable'},
    {JALEES_CHECKPOINT_DB_URL:good.JALEES_CHECKPOINT_DB_URL.replace('.pooler.supabase.com','.example.invalid')},
    {JALEES_CHECKPOINT_CA_PEM:'invalid'}
  ])assert.throws(()=>readCheckpointConfig({...good,...override},origin),/Invalid protected checkpoint configuration/)
  assert.throws(()=>readCheckpointConfig(good,undefined))
})
