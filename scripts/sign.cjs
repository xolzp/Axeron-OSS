const {generateKeyPairSync,createPrivateKey,createHash,sign,verify}=require('node:crypto');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const dir=join(process.env.LOCALAPPDATA,'BrowserX-Release');
const keyFile=join(dir,'signing.dpapi');
function dpapi(operation,input){
  const command='Add-Type -AssemblyName System.Security; $ErrorActionPreference="Stop"; [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::'+operation+'([Convert]::FromBase64String([Console]::In.ReadToEnd()),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))';
  return execFileSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',command],{input,windowsHide:true,encoding:'utf8'}).trim()
}
const output=process.argv[2];
if(output==='init'){
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  mkdirSync(dir,{recursive:true});
  writeFileSync(keyFile,dpapi('Protect',privateKey.export({type:'pkcs8',format:'der'}).toString('base64')),{flag:'wx'});
  writeFileSync('src/update-key.ts','export const publicKey='+JSON.stringify(publicKey.export({type:'spki',format:'pem'}))+';\n',{flag:'wx'});
}else{
  const files={};
  for(const name of ['Axeron-Browser-Setup.exe','Axeron-Browser.exe']){
    const data=readFileSync(join(output,name));
    files[name]={size:data.length,sha256:createHash('sha256').update(data).digest('hex')};
  }
  const body=Buffer.from(JSON.stringify({version:require('../package.json').version,files}));
  const key=createPrivateKey({key:Buffer.from(dpapi('Unprotect',readFileSync(keyFile)),'base64'),type:'pkcs8',format:'der'});
  const signature=sign(null,body,key);
  if(!verify(null,body,require('../dist/update-key.js').publicKey,signature))throw Error('Wrong signing key');
  writeFileSync(join(output,'update.json'),body);
  writeFileSync(join(output,'update.sig'),signature.toString('base64'));
}
