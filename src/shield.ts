import {readFileSync,openSync,readSync,closeSync} from "node:fs";
import {join} from "node:path";
import {core} from "./native";
import {blockedBy} from "./features";
import {Worker} from "node:worker_threads";
import {writeFile,rename} from "node:fs/promises";
function decode(data:Buffer){return (require("./rules") as typeof import("./rules")).decode(data)}
let engine:ReturnType<typeof decode>|undefined;
const bundled:number[]=JSON.parse(readFileSync(join(__dirname,"versions.json"),"utf8"));
let versions=bundled;
export const filterState={busy:false,checked:0,failed:false};
let cache="";
let cached=false;
export function loadFilters(root:string){
  cache=join(root,"easy-v3.bin");
  try{
    const raw=Buffer.alloc(24),fd=openSync(cache,"r");
    try{if(readSync(fd,raw)!==raw.length)return}finally{closeSync(fd)}
    const next=[raw.readDoubleLE(8),raw.readDoubleLE(16)];
    if(next.some((v,i)=>!Number.isSafeInteger(v)||v<versions[i]))return;
    cached=true;
    versions=next;
    const time=raw.readDoubleLE(0);
    if(time<=Date.now()&&time>0)filterState.checked=time;
  }catch{/* Bundled rules remain available offline. */}
}
export async function refreshFilters(){
  if(filterState.busy)return;
  filterState.busy=true;
  try{
    const result=await new Promise<{versions:number[],data:Uint8Array}>((resolve,reject)=>{
      const worker=new Worker(join(__dirname,"filter-worker.js"),{workerData:versions});
      worker.once("message",message=>message?resolve(message):reject());
      worker.once("error",reject);
      worker.once("exit",()=>reject());
    });
    const time=Date.now(),header=Buffer.alloc(24);
    [time,...result.versions].forEach((n,i)=>header.writeDoubleLE(n,i*8));
    await writeFile(cache+".tmp",Buffer.concat([header,result.data]));
    await rename(cache+".tmp",cache);
    versions=result.versions;
    cached=true;
    // The worker already decoded and tested this snapshot. Reload on next use.
    engine=undefined;
    filterState.checked=time;
    filterState.failed=false;
  }catch{filterState.failed=true}
  finally{filterState.busy=false}
}
export function releaseRules(){engine=undefined}
export function prepareRules(){
  if(!engine)setImmediate(()=>{
    try{rules()}catch{filterState.failed=true}
  });
}
function rules(){
  if(!engine&&cached){
    try{engine=decode(readFileSync(cache).subarray(24))}
    catch{cached=false;versions=bundled;filterState.checked=0}
  }
  return engine??=decode(readFileSync(join(__dirname,"shield.bin")));
}
// Keep decisions in the session that made the request. A rule update invalidates them.
export function sessionFilter(){
  const decisions=new Map<string,boolean>();
  let previous=filterState.checked;
  return (url:string,type:string,source:string,level:number,method="GET")=>{
    if(previous!==filterState.checked){previous=filterState.checked;decisions.clear()}
    if(url.length+source.length>1536||url.includes("?")||source.includes("?"))
      return filter(url,type,source,level,method);
    const key=level+"\n"+method+"\n"+type+"\n"+source+"\n"+url;
    const cached=decisions.get(key);
    if(cached!==undefined)return cached;
    const result=filter(url,type,source,level,method);
    if(decisions.size>=512)decisions.clear();
    decisions.set(key,result);
    return result;
  };
}
export function filter(url:string,type:string,sourceUrl:string,level:number,method="GET"){
  if(type==="mainFrame")return false;
  // Avoid constructing JS URL objects or re-entering native code on normal requests.
  let decision=level<2||(!engine&&level===2)?core.basicDecision(url,sourceUrl,type,level):2;
  if(decision===2)decision=rules().network.decide(url,sourceUrl,type,method,level);
  if(decision>=0)return decision===1;
  // Non-canonical URLs retain the platform parser and original exception order.
  if(level>=2){
    if(level===2&&URL.canParse(sourceUrl)&&url.startsWith(new URL(sourceUrl).origin+"/"))
      return blockedBy(url,type,sourceUrl,level);
    const result=rules().network.check(url,sourceUrl||url,type,method,level===2);
    if(result!==0)return result===1;
  }
  return blockedBy(url,type,sourceUrl,level);
}
export function cosmetics(url:string){
  return rules().network.cosmetics(url);
}
