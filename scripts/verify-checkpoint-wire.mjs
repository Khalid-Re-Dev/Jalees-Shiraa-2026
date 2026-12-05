import assert from 'node:assert/strict'
import postgres from 'postgres'
import { executeCheckpointCommand } from '../server/ai/checkpoint-postgres.ts'

// Ephemeral CI PostgreSQL only, never the Supabase project. No live credentials.
const sql=postgres({host:'127.0.0.1',port:5432,database:'postgres',username:'postgres',
  password:'local-ci-fixture-only',ssl:false,max:1,prepare:false,fetch_types:false,connect_timeout:5})
try{
  await sql.begin(async tx=>{
    await tx`create schema jalees_private`
    await tx`create function jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb)
      returns jsonb language plpgsql as $body$
      begin
        if jsonb_typeof($4) is distinct from 'object' then
          raise exception 'invalid command' using errcode='22023';
        end if;
        if $4->>'op'='list' then return '[]'::jsonb; end if;
        return $4;
      end $body$`
    const owner='00000000-0000-4000-8000-000000000001'
    const session='00000000-0000-4000-8000-000000000002'
    const expiry='2030-01-01T00:00:00.000Z'
    const [{result:empty}]=await executeCheckpointCommand(tx,owner,session,expiry,JSON.stringify({op:'list'}))
    assert.deepEqual(empty,[])
    const payload={op:'probe',value:'عربي "quoted" \\ slash',nested:{count:3},flag:true}
    const [{result:echo}]=await executeCheckpointCommand(tx,owner,session,expiry,JSON.stringify(payload))
    assert.deepEqual(echo,payload)
    await tx`drop schema jalees_private cascade`
  })
  console.log('CHECKPOINT_POSTGRES_WIRE_PASS')
}finally{await sql.end({timeout:2})}
