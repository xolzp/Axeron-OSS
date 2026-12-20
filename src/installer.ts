import {createHash,verify,randomUUID} from "node:crypto";
import {mkdir,rename,unlink,stat,readFile,writeFile} from "node:fs/promises";
import {createReadStream,createWriteStream} from "node:fs";
import {join} from "node:path";
import {pipeline} from "node:stream/promises";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {publicKey} from "./update-key";
import {releases} from "./updates";

type Asset={size:number,sha256:string};
export type Package=Asset & {path:string,portable?:string};

async function valid(path:string,asset:Asset){
  try{
    if((await stat(path)).size!==asset.size)return false;
    const hash=createHash("sha256");
    for await(const chunk of createReadStream(path))hash.update(chunk);
    return hash.digest("hex")===asset.sha256
  }catch{return false}
}

export async function stage(version:string,dir:string,portable:string|undefined,
  progress:(percent:number)=>void,request:typeof fetch=fetch,key=publicKey,cancel?:AbortSignal):Promise<Package>{
  if(!/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(version))throw Error("Invalid version");
  const base=releases.replace(/latest$/,"download/v"+version+"/");
  const name=portable?"Axeron-Browser.exe":"Axeron-Browser-Setup.exe";
  async function get(file:string,timeout=30000){
    const deadline=AbortSignal.timeout(timeout);
    const response=await request(base+file,{credentials:"omit",signal:cancel?AbortSignal.any([cancel,deadline]):deadline});
    if(!response.ok||!response.body)throw Error("Download failed");
    return response.body
  }
  async function small(file:string){
    const chunks:Buffer[]=[];
    let size=0;
    for await(const chunk of await get(file)){
      if((size+=chunk.length)>16384)throw Error("Manifest too large");
      chunks.push(Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }
  const [body,sig]=await Promise.all([small("update.json"),small("update.sig")]);
  if(!verify(null,body,key,Buffer.from(sig.toString(),"base64")))throw Error("Invalid signature");
  const metadata=JSON.parse(body.toString());
  const asset:Asset=metadata.files[name];
  if(metadata.version!==version||!Number.isSafeInteger(asset.size)||asset.size<1||
      asset.size>512*1024*1024||!/^\w{64}$/.test(asset.sha256))throw Error("Invalid manifest");
  await mkdir(dir,{recursive:true});
  const path=join(dir,name),tmp=path+"."+randomUUID()+".part";
  if(!await valid(path,asset)){
    try{
      const stream=await get(name,1800000);
      const hash=createHash("sha256");
      let size=0,last=-1;
      const out=createWriteStream(tmp,{flags:"wx"});
      const closed=new Promise<void>(resolve=>out.once("close",resolve));
      await pipeline(async function*(){
        for await(const data of stream){
          size+=data.length;
          if(size>asset.size)throw Error("Size exceeded");
          hash.update(data);
          const percent=Math.floor(size*100/asset.size);
          if(percent!==last)progress(last=percent);
          yield data
        }
      },out).finally(()=>closed);
      if(size!==asset.size||hash.digest("hex")!==asset.sha256)throw Error("Invalid package");
      await rename(tmp,path)
    }finally{await unlink(tmp).catch(()=>{})}
  }
  return {path,portable,size:asset.size,sha256:asset.sha256}
}

export async function install(pkg:Package){
  if(!await valid(pkg.path,pkg))throw Error("Package changed");
  const exe=pkg.path+".updater.exe";
  await writeFile(exe,await readFile(join(__dirname,"Axeron-Updater.exe")));
  const child=spawn(exe,[],{
    detached:true,
    windowsHide:true,stdio:["ignore","pipe","ignore"],cwd:join(pkg.path,".."),
    env:{...process.env,BX_SOURCE:pkg.path,BX_HASH:pkg.sha256,BX_TARGET:pkg.portable||"",
      BX_OLD:process.execPath,BX_PID:String(process.pid)}
  });
  const signal=AbortSignal.timeout(15000);
  try{
    const result=await Promise.race([
      once(child.stdout,"data",{signal}).then(([line])=>String(line).trim()),
      once(child,"exit",{signal}).then(()=>"")
    ]);
    if(result!=="ready")throw Error("Updater unavailable")
  }catch(e){child.kill();throw e}
  child.stdout.destroy();
  child.unref()
}
