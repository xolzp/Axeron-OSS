import {parentPort,workerData} from "node:worker_threads";
import {compileRules} from "./rules";

async function getList(name:string){
  const response=await fetch("https://easylist.to/easylist/"+name+".txt",{
    credentials:"omit",redirect:"error",signal:AbortSignal.timeout(120000)
  });
  if(response.status!==200||!response.body)throw Error("HTTP "+response.status);
  const parts:Buffer[]=[];
  let bytes=0;
  for await(const part of response.body as any){
    if((bytes+=part.length)>12*1024*1024)throw Error("List too large");
    parts.push(Buffer.from(part));
  }
  const text=Buffer.concat(parts).toString("utf8");
  const version=Number(/^! Version: (\d{12})\s*$/m.exec(text)?.[1]);
  if(!text.startsWith("[Adblock Plus")||bytes<500000||!version||
      !new RegExp("^! Title: "+name+"\\s*$","im").test(text))throw Error("Invalid list");
  return {text,version};
}
async function refresh(){
  const lists=await Promise.all(["easylist","easyprivacy"].map(getList));
  const versions=lists.map(l=>l.version);
  if(versions.some((v,i)=>v<workerData[i]))throw Error("Older snapshot");
  const data=compileRules(lists.map(l=>l.text).join("\n"));
  parentPort!.postMessage({versions,data},[data.buffer as ArrayBuffer]);
}
void refresh().catch(()=>parentPort!.postMessage(null));
