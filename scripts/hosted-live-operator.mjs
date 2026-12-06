// Never run sign without a fresh explicit approval and current Free/ZDR/quota checks.
// No network, no Groq key, no repository writes; private key and consumed approvals stay in home.
import { generateKeyPairSync,createPrivateKey,createHash,sign } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdir,readFile,writeFile,open } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { stdin,stdout } from 'node:process'
const directory=join(homedir(),'.jalees-hosted-live')
const keyPath=join(directory,'operator-private.pem')
const [mode,path,approvalId,rawRequests]=process.argv.slice(2)
try{
  await mkdir(directory,{recursive:true,mode:0o700})
  if(mode==='keygen'){
    const keys=generateKeyPairSync('ed25519')
    await writeFile(keyPath,keys.privateKey.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600})
    console.log('Public key only (configure on server):')
    console.log(keys.publicKey.export({format:'der',type:'spki'}).toString('base64url'))
    console.log('Keep private key outside the repository, protected by your account. Do not share it.')
  }else if(mode==='sign'){
    if(!path||!/^\w{32,80}$/.test(approvalId??'')||!/^([1-9]|10)$/.test(rawRequests??''))throw Error('Invalid approval arguments')
    const challenge=JSON.parse(await readFile(path,'utf8'))
    if(Object.keys(challenge).sort().join()!=='boot,model,origin,owner,purpose,serviceId'||
      !['jalees-hosted-synthetic-v1','jalees-hosted-open-education-v1'].includes(challenge.purpose)||challenge.origin!=='https://jalees-shiraa-2026-staging.onrender.com'||
      challenge.serviceId!=='srv-dca4ublg1s2s73aivjk0'||challenge.model!=='qwen/qwen3.8-27b'||
      !/^[a-f0-9]{64}$/.test(challenge.boot)||!(/^[a-f0-9-]{36}$/.test(challenge.owner)))throw Error('Unexpected challenge')
    const privateKey=createPrivateKey(await readFile(keyPath))
    if(privateKey.asymmetricKeyType!=='ed25519')throw Error('Unexpected private key')
    const rl=createInterface({input:stdin,output:stdout})
    let answer
    try{answer=await rl.question('Profile '+challenge.purpose+': fresh separate approval, lawful adult access, current Free plan, inference ZDR and quota verified? Type CONFIRM: ')}finally{rl.close()}
    if(answer!=='CONFIRM')throw Error('Not authorized')
    // Consume approval locally before printing. Never remove a marker after a failed activation.
    const marker=await open(join(directory,createHash('sha256').update(approvalId).digest('hex')+'.used'),'wx',0o600)
    await marker.close()
    const data=Buffer.from(JSON.stringify({...challenge,approvalId,requests:Number(rawRequests),expiresAt:Date.now()+25*60*1000}))
    const grant=data.toString('base64url')+'.'+sign(null,data,privateKey).toString('base64url')
    console.log('Paste this one-use grant privately into the protected activation form; do not share it:')
    console.log(grant)
  }else throw Error('Expected keygen or sign <challenge-file> <fresh-approval-id> <max-requests>')
}catch{console.error('Hosted live operator action rejected or already consumed. Do not retry or delete markers without review.');process.exitCode=1}
