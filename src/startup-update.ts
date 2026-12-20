import {app,BrowserWindow} from "electron";
import {join} from "node:path";
import {tr} from "./language";
import {UpdatePolicy} from "./update-policy";
import {latest,UpdateInfo} from "./updates";
import {stage,install} from "./installer";

export async function startupUpdate(policy:UpdatePolicy,root:string,unlockMemory:()=>void,request:typeof fetch=fetch):Promise<UpdateInfo>{
  const splash=new BrowserWindow({
    title:"Axeron Browser",width:356,height:324,show:false,frame:false,resizable:false,
    backgroundColor:"#101114",icon:join(__dirname,"../icon.ico"),
    webPreferences:{preload:join(__dirname,"update-preload.js"),sandbox:true,contextIsolation:true,nodeIntegration:false}
  });
  const controller=new AbortController();
  const signal=controller.signal;
  let locked=false;
  splash.on("close",event=>{
    event.preventDefault();
    if(!locked){controller.abort();splash.hide()}
  });
  const display=(text:string,percent?:number)=>{
    if(!signal.aborted&&!splash.isDestroyed())splash.webContents.send("progress",text,tr("Пропустити цього разу"),locked,percent);
  };
  try{
    await splash.loadFile(join(__dirname,"../ui/updating.html"));
    display(tr("Перевіряємо оновлення…"));
    splash.show();
    const result=await latest(app.getVersion(),request,AbortSignal.any([signal,AbortSignal.timeout(8000)]));
    signal.throwIfAborted();
    if(result.status==="current")policy.save({checked:Date.now(),attempted:""});
    if(result.status!=="available"||!result.version)return result;
    const version=result.version;
    // A failed installer can start the old binary again. Never loop unattended.
    if(policy.attempted===version)return {status:"failed",version};
    const progress=(n:number)=>display(tr("Завантаження")+" · "+n+"%",n);
    progress(0);
    const pkg=await stage(version,join(root,"Updates"),process.env.PORTABLE_EXECUTABLE_FILE,
      progress,request,undefined,signal);
    signal.throwIfAborted();
    if(!policy.save({attempted:version}))throw Error("Cannot persist update attempt");
    locked=true;
    display(tr("Встановлюємо оновлення…"),100);
    unlockMemory();
    await install(pkg);
    policy.save({checked:Date.now()});
    return {status:"installing",version};
  }catch{
    return {status:signal.aborted?"idle":"failed"};
  }finally{
    if(!splash.isDestroyed())splash.destroy();
  }
}
