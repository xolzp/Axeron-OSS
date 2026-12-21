import {tr,defaultProfileNames} from "./language";
import {app,BrowserWindow,ipcMain,powerMonitor,session,safeStorage} from "electron";
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from "node:fs";
import {randomUUID,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {shell} from "electron";
import {lstatSync} from "node:fs";
import {ask} from "./prompt";
import {join} from "node:path";

function atomic(file:string,data:unknown){
  writeFileSync(file+".tmp",JSON.stringify(data),{mode:0o600});
  renameSync(file+".tmp",file)
}
async function derive(password:string,salt:string){
  return new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024},(e,key)=>e?reject(e):resolve(key)))
}
function protect(text:string){
  if(process.platform!=="win32"||!safeStorage.isEncryptionAvailable())throw Error(tr("Потрібен захист Windows"));
  return safeStorage.encryptString(text).toString("base64");
}
function unprotect(data:string){return safeStorage.decryptString(Buffer.from(data,"base64"))}
type Credential=string|{pin:string};
export function newCredential(reply:string|null):Credential|null{
  if(reply?.startsWith("pin:"))return {pin:reply.slice(4)};
  return reply?.startsWith("pass:")?reply.slice(5):null;
}
async function digest(value:Credential){
  const pin=typeof value!=="string";
  const pass=pin?value.pin:value;
  if(pin?!/^[0-9]{4}$/.test(pass):[...pass].length<8||pass.length>256)throw Error(tr("Пароль від 8 символів або PIN із 4 цифр"));
  const salt=randomBytes(24).toString("hex");
  const hash=salt+":"+(await derive(pass,salt)).toString("hex");
  return pin?"pin:"+protect(hash):hash;
}
type Profile={name:string,id:string,hash?:string};
const nameKey=(name:string)=>name.trim().normalize("NFKC").toLowerCase();
export class Profiles{
  root=app.getPath("userData");
  file=join(this.root,"bx-profiles.json");
  state:{current:string,list:Profile[]}={current:"default",list:[{id:"default",name:tr("Основний")}]};
  get publicList(){
    const items=this.state.list.map(({id,name})=>({id,name:id==="default"?tr("Основний"):name}));
    return items.map(({id,name})=>({
      id,name:items.some(p=>p.id!==id&&nameKey(p.name)===nameKey(name))?name+" · "+id.slice(0,8):name
    }));
  }
  isPin(id:string){return !!this.state.list.find(p=>p.id===id)?.hash?.startsWith("pin:")}
  private verifying=new Set<string>();
  private pinDelay(id:string){
    const file=join(this.folder(id),"pin-delay.json");
    const state=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{until:0,failures:0};
    return {file,state};
  }
  async verify(id:string,pass:string){
    const hash=this.state.list.find(p=>p.id===id)?.hash;
    if(!hash||this.verifying.has(id))return false;
    const pin=hash.startsWith("pin:");
    const lock=pin?this.pinDelay(id):null;
    if(lock&&lock.state.until>Date.now())return false;
    const pair=(pin?unprotect(hash.slice(4)):hash).split(":");
    if(!pair||pair.length!==2)return false;
    const expected=Buffer.from(pair[1],"hex");
    this.verifying.add(id);
    try{
      const valid=expected.length===32&&timingSafeEqual(expected,await derive(pass,pair[0]));
      if(lock){
        mkdirSync(this.folder(id),{recursive:true});
        atomic(lock.file,valid?{until:0,failures:0}:{until:Date.now()+60000*retryMinutes(lock.state.failures),failures:Math.min(6,lock.state.failures+1)});
      }
      return valid;
    }finally{this.verifying.delete(id)}
  }
  async unlock(win:BrowserWindow,restart:(id:string)=>void){
    const id=this.state.current,item=this.state.list.find(p=>p.id===id)!;
    let failed=false;
    for(;;){
      const reply=await ask(win,{title:item.hash?tr("Увійти у профіль"):tr("Спосіб входу"),choices:this.publicList,selected:id,
        detail:(failed?tr("Неправильний пароль")+"\n":"")+this.publicList.find(p=>p.id===id)!.name,
        pin:this.isPin(id),until:this.isPin(id)?this.pinDelay(id).state.until:0,
        mode:item.hash?"password":"new",ok:tr("Відкрити")});
      if(!reply)return false;
      if(reply.startsWith("switch:")){restart(reply.slice(7));return false}
      if(!item.hash){
        const value=newCredential(reply);
        if(value===null)return false;
        item.hash=await digest(value);atomic(this.file,this.state);return true
      }
      if(!reply.startsWith("pass:"))return false;
      if(await this.verify(id,reply.slice(5)))return true;
      failed=true;
    }
  }
  constructor(){
    mkdirSync(this.root,{recursive:true});
    if(existsSync(this.file))this.state=JSON.parse(readFileSync(this.file,"utf8"));
    const dir=this.folder(this.state.current);
    mkdirSync(dir,{recursive:true});
    app.setPath("userData",dir);
    app.setPath("sessionData",dir);
  }
  folder(id:string){
    if(id==="default")return this.root;
    if(!/^[0-9a-f-]{36}$/.test(id)||!this.state.list.some(p=>p.id===id))throw Error(tr("Невідомий профіль"));
    return join(this.root,"BX-Profiles",id)
  }
  async create(name:string,pass:Credential){
    name=name.trim();
    const duplicate=()=>this.state.list.some(p=>nameKey(p.name)===nameKey(name))||
      (this.state.list.some(p=>p.id==="default")&&defaultProfileNames().some(n=>nameKey(n)===nameKey(name)));
    if(!name||name.length>40||duplicate())throw Error(tr("Виберіть іншу назву профілю"));
    const hash=await digest(pass);
    if(duplicate())throw Error(tr("Виберіть іншу назву профілю"));
    const next={...this.state,list:[...this.state.list,{id:randomUUID(),name,hash}]};
    atomic(this.file,next);this.state=next
  }
  async remove(id:string,pass:string){
    if(id===this.state.current||!await this.verify(id,pass))throw Error(tr("Неправильний пароль"));
    const dir=this.folder(id);
    if(existsSync(dir)){
      if(lstatSync(dir).isSymbolicLink())throw Error("Invalid profile path");
      if(id==="default"){
        const popupRules=join(dir,"popup-sites.json");
        if(existsSync(popupRules))await shell.trashItem(popupRules);
        // The legacy profile shares its root with the registry and other profiles.
        for(const name of ["browser-x.sqlite","browser-x.sqlite-journal","browser-x.sqlite-wal","browser-x.sqlite-shm","Partitions","WebStore","local-vault.json","bookmarks.json","history.json","settings.json","language.json","extensions.json","pinned.json","engines.json","shield.json","session.json","privacy.json","stats.json","downloads.json","Network","Local Storage","Session Storage","IndexedDB","Cache","Service Worker"]){
          const file=join(dir,name);
          if(existsSync(file))await shell.trashItem(file);
        }
      }else await shell.trashItem(dir);
    }
    const next={...this.state,list:this.state.list.filter(p=>p.id!==id)};
    atomic(this.file,next);this.state=next
  }
  async changePassword(id:string,current:string,requestNext:()=>Promise<Credential|null>){
    const before=this.state.list.find(p=>p.id===id);
    if(!before?.hash||!await this.verify(id,current))throw Error(tr("Неправильний пароль"));
    const next=await requestNext();
    if(next===null)return false;
    const hash=await digest(next);
    if(!this.state.list.includes(before))throw Error(tr("Невідомий профіль"));
    const state={...this.state,list:this.state.list.map(p=>p===before?{...p,hash}:p)};
    atomic(this.file,state);
    this.state=state;
    return true;
  }
  choose(id:string){
    mkdirSync(this.folder(id),{recursive:true});
    atomic(this.file,{...this.state,current:id})
  }
}

let panel:BrowserWindow|undefined;
export function retryMinutes(failures:number){return Math.min(180,5*2**Math.min(6,failures))}
export function initVault(){
  const file=join(app.getPath("userData"),"local-vault.json");
  const lock=join(app.getPath("userData"),"vault-delay.json");
  let attempt:number|undefined;
  ipcMain.handle("vault-guard",(event,action)=>{
    if(!panel||event.sender!==panel.webContents||event.senderFrame!==event.sender.mainFrame)throw Error("Denied");
    const state=existsSync(lock)?JSON.parse(readFileSync(lock,"utf8")):{until:0,failures:0};
    if(action==="success"&&attempt===event.sender.id){
      atomic(lock,{until:0,failures:0});attempt=undefined;return 0;
    }
    if(state.until>Date.now())return state.until;
    if(action==="begin"&&existsSync(file)){
      atomic(lock,{until:Date.now()+retryMinutes(state.failures)*60000,failures:Math.min(6,state.failures+1)});
      attempt=event.sender.id;
    }
    return 0;
  });
  ipcMain.handle("vault-file",(event,data?:any)=>{
    if(!panel||panel.isDestroyed()||event.sender!==panel.webContents||event.senderFrame!==panel.webContents.mainFrame)throw Error("Denied");
    if(data===undefined){
      if(!existsSync(file))return null;
      const stored=JSON.parse(readFileSync(file,"utf8"));
      if(stored.v===2)return {...JSON.parse(unprotect(stored.protected)),pin:true};
      return stored;
    }
    if(data.v!==1||![data.salt,data.iv,data.box].every(v=>typeof v==="string"&&/^[a-zA-Z0-9+/]+=*$/.test(v))||data.box.length>8000000)throw Error("Bad vault");
    const sealed={v:1,salt:data.salt,iv:data.iv,box:data.box};
    atomic(file,data.pin===true?{v:2,protected:protect(JSON.stringify(sealed))}:sealed);
    return true
  });
  for(const event of ["lock-screen","suspend"])powerMonitor.on(event as "suspend",()=>panel?.destroy())
}
export async function openVault(parent:BrowserWindow,kind:string,hidden=false){
  if(panel){panel.focus();return panel}
  const local=session.fromPartition("bx-vault-"+randomUUID(),{cache:false});
  local.setPermissionRequestHandler((_,__,cb)=>cb(false));
  local.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(_,cb)=>cb({cancel:true}));
  const w=panel=new BrowserWindow({parent,modal:!hidden,show:false,width:560,height:660,minWidth:460,minHeight:500,title:tr("Axeron Browser • Сховище"),
    webPreferences:{session:local,devTools:false,sandbox:true,nodeIntegration:false,contextIsolation:true,spellcheck:false,preload:join(__dirname,"secure.js")}});
  w.removeMenu();
  w.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  w.webContents.on("will-navigate",e=>e.preventDefault());
  let timeout:ReturnType<typeof setTimeout>;
  function reset(){clearTimeout(timeout);timeout=setTimeout(()=>w.destroy(),180000)}
  reset();w.webContents.on("before-input-event",reset);
  w.on("closed",()=>{clearTimeout(timeout);panel=undefined});
  await w.loadFile(join(__dirname,"../ui/vault.html"),{hash:kind==="cards"?"cards":"passwords"});
  if(!hidden)w.show();
  return w
}
