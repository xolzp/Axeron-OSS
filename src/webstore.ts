import {tr} from "./language";
import {createHash,createVerify} from "node:crypto";
import {createWriteStream} from "node:fs";
import {mkdir,mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {join,dirname} from "node:path";
import {pipeline} from "node:stream/promises";


export const storeHome="https://chromewebstore.google.com/";
export function listing(raw:string){
  try{
    const u=new URL(raw);
    if(u.origin===new URL(storeHome).origin)
      return /^\/detail\/(?:[^/]+\/)?([a-p]{32})\/?$/.exec(u.pathname)?.[1];
  }catch{}
}
function check(ok:unknown):asserts ok {
  if(!ok)throw Error(tr("Пакет не пройшов перевірку Chrome Web Store"));
}
// CRX3 uses length-delimited protobuf fields in the header and key proofs.
function fields(data:Buffer){
  const map=new Map<number,Buffer[]>();
  let pos=0;
  function integer(){
    let n=0;
    for(let shift=0;shift<=28;shift+=7){
      check(pos<data.length);
      const b=data[pos++];
      n+=(b&127)*2**shift;
      if(b<128)return n;
    }
    throw Error(tr("Неправильний заголовок CRX"));
  }
  while(pos<data.length){
    const tag=integer();check(tag%8===2);
    const key=Math.floor(tag/8),len=integer();
    check(pos+len<=data.length);
    const list=map.get(key)??[];
    check(list.length<32);
    list.push(data.subarray(pos,pos+len));map.set(key,list);pos+=len;
  }
  return map;
}
function one(map:Map<number,Buffer[]>,key:number){
  const values=map.get(key);check(values?.length===1);return values[0];
}
export function verifyCRX(data:Buffer,id?:string){
  check(data.length>12&&data.toString("ascii",0,4)==="Cr24"&&data.readUInt32LE(4)===3);
  const end=12+data.readUInt32LE(8);
  check(end<Math.min(data.length,2**21));
  const header=fields(data.subarray(12,end)),signed=one(header,10000);
  const identity=one(fields(signed),1);
  const packageId=identity.toString("hex").replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)));
  check(identity.length===16&&(!id||packageId===id));
  const zip=data.subarray(end),size=Buffer.alloc(4);
  size.writeUInt32LE(signed.length);
  let developer="",publisher=false;
  for(const proof of [...header.get(2)??[],...header.get(3)??[]]){
    const pair=fields(proof),key=one(pair,1);
    const fingerprint=createHash("sha256").update(key).digest();
    const verifier=createVerify("SHA256");
    verifier.update("CRX3 SignedData\0").update(size).update(signed).update(zip);
    check(verifier.verify({key,format:"der",type:"spki"},one(pair,2)));
    if(fingerprint.subarray(0,16).equals(identity))developer=key.toString("base64");
    // Production publisher SPKI hash from Chromium components/crx_file/crx_verifier.cc
    if(fingerprint.toString("hex")==="61f7f2a6bfcf74cd0bc1fe2497cc9b04254c658f79f2145392867ea8366367cf")publisher=true;
  }
  check(developer&&publisher);
  return {zip,developer,id:packageId};
}
export async function download(id:string,version:string){
  check(/^[a-p]{32}$/.test(id));
  const url=new URL("https://clients2.google.com/service/update2/crx");
  url.search=new URLSearchParams({response:"redirect",prodversion:version,acceptformat:"crx3",x:"id="+id+"&installsource=ondemand&uc"}).toString();
  const res=await fetch(url,{signal:AbortSignal.timeout(90000),credentials:"omit"});
  if(res.status!==200||!res.body)throw Error(tr("Магазин не надав пакет (HTTP ")+res.status+")");
  const chunks:Buffer[]=[];
  let bytes=0;
  for await(const part of res.body as any){
    bytes+=part.length;
    if(bytes>64*1024*1024)throw Error(tr("Пакет понад 64 МіБ"));
    chunks.push(Buffer.from(part));
  }
  return verifyCRX(Buffer.concat(chunks),id);
}
export async function unpack(root:string,id:string,verified:ReturnType<typeof verifyCRX>){
  await mkdir(root,{recursive:true});
  const path=await mkdtemp(join(root,id+"-"));
  try{
    const {fromBufferPromise}:typeof import("yauzl")=require("yauzl");
    const archive=await fromBufferPromise(verified.zip,{lazyEntries:true,strictFileNames:true});
    let bytes=0,count=0;
    try{
      for await(const entry of archive.eachEntry()){
        const file=entry.fileName;
        check(++count<20000&&(bytes+=entry.uncompressedSize)<=256*1024*1024);
        check(!file.includes("\\")&&!file.includes(":")&&!file.startsWith("/")&&((entry.externalFileAttributes>>>16)&0xf000)!==0xa000);
        if(file.endsWith("/")||file.startsWith("_metadata/"))continue;
        check(file.split("/").every(s=>s&&!/[. ]$/.test(s)&&!/^(_?con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)));
        const dest=join(path,file);
        await mkdir(dirname(dest),{recursive:true});
        await pipeline(await archive.openReadStreamPromise(entry),createWriteStream(dest,{flags:"wx"}));
      }
    }finally{archive.close()}
    const file=join(path,"manifest.json");
    const manifest=JSON.parse((await readFile(file,"utf8")).replace(/^\uFEFF/,""));
    check(manifest.name&&manifest.version&&!manifest.theme);
    manifest.key=verified.developer;
    await writeFile(file,JSON.stringify(manifest));
    return path;
  }catch(e){await rm(path,{recursive:true,force:true});throw e}
}
