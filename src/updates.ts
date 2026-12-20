const api="https://api.github.com/repositories/1503459358/releases/latest";
export const releases="https://github.com/xolzp/Axeron-OSS/releases/latest";
export type UpdateInfo={status:"idle"|"checking"|"current"|"available"|"error"|"downloading"|"ready"|"installing"|"failed",version?:string,percent?:number};

function parse(tag:string){
  if(typeof tag!=="string"||!/^v?\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(tag))throw Error("Invalid version");
  return tag.replace(/^v/,"").split(".").map(Number);
}
export async function latest(current:string,request:typeof fetch=fetch,signal=AbortSignal.timeout(12000)):Promise<UpdateInfo>{
  try{
    const response=await request(api,{
      headers:{Accept:"application/vnd.github+json","User-Agent":"Axeron-Browser-Update-Check"},
      redirect:"error",credentials:"omit",signal
    });
    if(!response.ok)throw Error("Release unavailable");
    const data=await response.json() as {tag_name:string,draft:boolean,prerelease:boolean};
    if(data.draft!==false||data.prerelease!==false)throw Error("Not a stable release");
    const local=parse(current),remote=parse(data.tag_name);
    const index=local.findIndex((n,i)=>n!==remote[i]);
    if(index!==-1&&remote[index]>local[index])return {status:"available",version:remote.join(".")};
    return {status:"current"};
  }catch{return {status:"error"}}
}
