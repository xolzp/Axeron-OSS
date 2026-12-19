import {FiltersEngine,Request} from "@ghostery/adblocker";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {blockedBy} from "./features";
import {Worker} from "node:worker_threads";
import {readFile,writeFile,rename} from "node:fs/promises";
let engine:FiltersEngine;
let versions:number[]=JSON.parse(readFileSync(join(__dirname,"versions.json"),"utf8"));
export const filterState={busy:false,checked:0,failed:false};
let cache="";
export function loadFilters(root:string){
  cache=join(root,"easy-v1.bin");
  try{
    const raw=readFileSync(cache);
    const next=[raw.readDoubleLE(8),raw.readDoubleLE(16)];
    if(next.some((v,i)=>!Number.isSafeInteger(v)||v<versions[i]))return;
    engine=FiltersEngine.deserialize(raw.subarray(24));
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
    const next=FiltersEngine.deserialize(result.data);
    const time=Date.now(),header=Buffer.alloc(24);
    [time,...result.versions].forEach((n,i)=>header.writeDoubleLE(n,i*8));
    await writeFile(cache+".tmp",Buffer.concat([header,result.data]));
    await rename(cache+".tmp",cache);
    versions=result.versions;
    engine=next;
    filterState.checked=time;
    filterState.failed=false;
  }catch{filterState.failed=true}
  finally{filterState.busy=false}
}
function rules(){
  return engine??=FiltersEngine.deserialize(readFileSync(join(__dirname,"shield.bin")));
}
export async function warmRules(){
  if(engine)return;
  const data=await readFile(join(__dirname,"shield.bin"));
  engine??=FiltersEngine.deserialize(data);
}
// Keep decisions in the session that made the request. A rule update invalidates them.
export function sessionFilter(defaults:string[]){
  const decisions=new Map<string,boolean>();
  let previous=filterState.checked;
  return (url:string,type:Request["type"],source:string,level:number)=>{
    if(previous!==filterState.checked){previous=filterState.checked;decisions.clear()}
    if(url.length+source.length>1536||url.includes("?")||source.includes("?"))
      return filter(url,type,source,level,defaults);
    const key=level+"\n"+type+"\n"+source+"\n"+url;
    const cached=decisions.get(key);
    if(cached!==undefined)return cached;
    const result=filter(url,type,source,level,defaults);
    if(decisions.size>=512)decisions.clear();
    decisions.set(key,result);
    return result;
  };
}
export function filter(url:string,type:Request["type"],sourceUrl:string,level:number,defaults:string[]){
  if(type==="mainFrame")return false;
  if(level>=2){
    if(level===2&&URL.canParse(sourceUrl)&&url.startsWith(new URL(sourceUrl).origin+"/"))
      return blockedBy(url,type,sourceUrl,level,defaults);
    const request=Request.fromRawDetails({url,type,sourceUrl:sourceUrl||url});
    if(level>=3||request.isThirdParty){
      const result=rules().match(request);
      if(result.exception)return false;
      if(result.match)return true;
    }
  }
  return blockedBy(url,type,sourceUrl,level,defaults);
}
export function cosmetics(url:string){
  const {hostname,domain}=Request.fromRawDetails({url,type:"main_frame"});
  return rules().getCosmeticsFilters({url,hostname,domain,getInjectionRules:false,getExtendedRules:false}).styles;
}
