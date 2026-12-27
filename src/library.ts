import {tr} from "./language";
import {ask} from "./prompt";
import { app,dialog,BrowserWindow,Session,nativeImage } from "electron";
import {readFileSync,writeFileSync,renameSync,statSync,realpathSync} from "node:fs";
import {collection,saveCollection,appendVisits,mirrorHistory,latestVisit} from "./storage";
import {rm} from "node:fs/promises";
import {join,basename,resolve,sep} from "node:path";
import {download,unpack,verifyCRX} from "./webstore";
import {open} from "node:fs/promises";

export function store(name:string){
  return join(app.getPath("userData"),name+".json")
}
function read<T>(name:string,fallback:T):T{
  try{return JSON.parse(readFileSync(store(name),"utf8"))}catch{return fallback}
}
function save(name:string,data:unknown){
  const dest=store(name);
  writeFileSync(dest+".tmp",JSON.stringify(data));
  renameSync(dest+".tmp",dest)
}
const defaults=[
  {name:"Google",url:"https://www.google.com/search?q=%s"},
  {name:"DuckDuckGo",url:"https://duckduckgo.com/?q=%s"},
  {name:"Bing",url:"https://www.bing.com/search?q=%s"},
  {name:"Brave Search",url:"https://search.brave.com/search?q=%s"}
];
type Visit={url:string,title:string,time:number};
type Addon={path:string,name:string,id:string,error?:boolean,icon?:string,popup?:string,pinned?:boolean};
function iconData(root:string,m:any){
  try{
    const icons=(m.action||m.browser_action)?.default_icon||m.icons;
    const file=typeof icons==="string"?icons:icons[Object.keys(icons).sort((a,b)=>Math.abs(+a-32)-Math.abs(+b-32))[0]];
    const path=realpathSync(resolve(root,file.replace(/^\/+/,"")));
    if(!path.startsWith(realpathSync(root)+sep)||statSync(path).size>1024*1024)return;
    const image=nativeImage.createFromPath(path);
    if(!image.isEmpty())return image.resize({width:32,height:32}).toDataURL()
  }catch{}
}
export class Library {
  engines=read("engines",{items:defaults,index:0});
  private loaded?:Visit[];
  private recent?:Visit;
  private initialized=false;
  get latest(){
    if(!this.initialized){
      this.recent=latestVisit<Visit>();
      this.initialized=true;
    }
    return this.recent;
  }
  get visits(){
    if(!this.loaded){
      // Merge unsaved entries without forcing a synchronous write on UI access.
      this.loaded=collection<Visit>("history",[]);
      for(const v of this.queue)this.insert(v);
      this.recent=this.loaded[0];this.initialized=true;
    }
    return this.loaded;
  }
  releaseHistory(){this.loaded=undefined}
  private insert(visit:Visit){
    const rows=this.loaded;
    if(!rows)return;
    if(rows[0]?.url===visit.url)rows[0]=visit;
    else rows.unshift(visit);
    if(rows.length>1000)rows.length=1000;
  }
  addons:Addon[]=[];
  pins=read<string[]>("pinned",[]);
  pin(id:string){
    const item=this.addons.find(a=>a.id===id&&id);
    if(!item)return;
    const pins=item.pinned?this.pins.filter(p=>p!==id):[...this.pins,id];
    save("pinned",pins);this.pins=pins;item.pinned=!item.pinned;
  }
  version=0;
  constructor(private pages:Session){}
  search(text:string){
    const item=this.engines.items[this.engines.index];
    return item.url.replace("%s",encodeURIComponent(text))
  }
  engine(index:number,name?:string,url?:string){
    const items=this.engines.items.slice();
    if(name!==undefined){
      name=name.trim();url=url?.trim();
      if(!name||name.length>50||!url||url.split("%s").length!==2)throw Error(tr("Вкажіть назву і шаблон з одним %s"));
      const u=new URL(url.replace("%s","query"));
      if(u.protocol!=="https:"||u.username||u.password||!/[/?#].*%s/.test(url.slice(8)))throw Error(tr("Потрібна HTTPS-адреса з %s після домену"));
      if(items.some(i=>i.name.toLowerCase()===name!.toLowerCase()))throw Error(tr("Така назва вже існує"));
      index=items.push({name,url})-1;
    }
    if(!Number.isInteger(index)||!items[index])throw Error(tr("Виберіть пошуковик"));
    save("engines",{items,index});this.engines={items,index}
  }
  private pending?:NodeJS.Timeout;
  private queue:Visit[]=[];
  onHistoryError?:()=>void;
  private syncVisits(){
    if(!this.queue.length)return;
    appendVisits(this.queue);this.queue=[]
  }
  flushHistory(){
    clearTimeout(this.pending);this.pending=undefined;
    this.syncVisits();mirrorHistory(()=>this.visits)
  }
  private scheduleSave(){
    if(!this.pending)this.pending=setTimeout(()=>{
      this.pending=undefined;
      try{this.syncVisits()}catch{this.onHistoryError?.()}
    },400)
  }
  history(next:Visit[]){
    saveCollection("history",next);
    this.queue=[];this.loaded=next;this.initialized=true;this.recent=next[0];this.version++
  }
  record(raw:string,title:string){
    const url=new URL(raw);
    if(!["http:","https:"].includes(url.protocol))return;
    url.username=url.password="";
    const visit={url:url.href,title:title.slice(0,250)||url.hostname,time:Date.now()};
    // Import legacy history before the first append even when no history tab opened.
    if(!this.initialized)void this.latest;
    this.recent=visit;this.insert(visit);
    this.version++;this.queue.push(visit);this.scheduleSave();
  }
  async load(path:string){
    const ext=await this.pages.extensions.loadExtension(path,{allowFileAccess:false});
    const m=ext.manifest as any;
    const popup=(m.action||m.browser_action)?.default_popup||m.options_ui?.page||m.options_page;
    this.addons.push({name:ext.name,id:ext.id,path,popup,icon:iconData(path,m),pinned:this.pins.includes(ext.id)})
  }
  async restore(){
    for(const path of read<string[]>("extensions",[])){
      try{await this.load(path)}catch{this.addons.push({name:basename(path),path,id:"",error:true})}
    }
  }
  async install(win:BrowserWindow){
    const result=await dialog.showOpenDialog(win,{title:tr("Виберіть папку з manifest.json"),properties:["openDirectory"]});
    const path=result.filePaths[0];
    if(!path||result.canceled)return;
    if(this.addons.some(a=>a.path.toLowerCase()===path.toLowerCase()))throw Error(tr("Цю папку вже додано"));
    await this.approve(win,path);
  }
  async fromStore(win:BrowserWindow,id:string){
    if(this.addons.some(a=>a.id===id))throw Error(tr("Розширення вже встановлено"));
    return this.installPackage(win,await download(id,process.versions.chrome));
  }
  async fromFile(win:BrowserWindow,file:string,site:string){
    const handle=await open(file,"r");
    let pkg;
    try{
      const size=(await handle.stat()).size;
      if(size>64*1024*1024)throw Error(tr("Пакет понад 64 МіБ"));
      const bytes=Buffer.alloc(size);
      const result=await handle.read(bytes,0,size,0);
      pkg=verifyCRX(bytes.subarray(0,result.bytesRead));
    }finally{await handle.close()}
    return this.installPackage(win,pkg,site);
  }
  async installPackage(win:BrowserWindow,pkg:ReturnType<typeof verifyCRX>,site?:string){
    const id=pkg.id;
    if(this.addons.some(a=>a.id===id))throw Error(tr("Розширення вже встановлено"));
    const path=await unpack(join(app.getPath("userData"),"WebStore"),id,pkg);
    try{
      if(win.isDestroyed())return false;
      return await this.approve(win,path,site?site+" • "+id:id)
    }finally{
      if(!this.addons.some(a=>a.path===path))await rm(path,{recursive:true,force:true})
    }
  }
  async approve(win:BrowserWindow,path:string,id?:string){
    const manifest=JSON.parse(readFileSync(join(path,"manifest.json"),"utf8"));
    let name=String(manifest.name);
    if(/^__MSG_.+__$/.test(name)&&/^[a-zA-Z_0-9-]+$/.test(manifest.default_locale)){
      try{name=JSON.parse(readFileSync(join(path,"_locales",manifest.default_locale,"messages.json"),"utf8"))[name.slice(6,-2)].message}catch{}
    }
    const permissions=[...manifest.permissions??[],...manifest.host_permissions??[],...(manifest.content_scripts??[]).flatMap((s:any)=>s.matches??[])];
    const answer=await ask(win,{ok:tr("Додати"),
      title:tr("Додати розширення ")+name+"?",detail:(id?"Chrome Web Store • "+id+" • v"+manifest.version:path)+tr("\nРозширення може читати й змінювати сторінки. Додавайте лише довірені розширення.\n")+[...new Set(permissions)].join(", ")});
    if(!answer)return false;
    await this.attach(path);
    return true;
  }
  async attach(path:string){
    await this.load(path);
    try{save("extensions",this.addons.map(a=>a.path))}
    catch(e){this.pages.extensions.removeExtension(this.addons.pop()!.id);throw e}
  }
  remove(path:string){
    const item=this.addons.find(a=>a.path===path);
    if(!item)return;
    if(item.pinned)this.pin(item.id);
    const next=this.addons.filter(a=>a!==item);
    save("extensions",next.map(a=>a.path));
    if(item.id)this.pages.extensions.removeExtension(item.id);
    this.addons=next
  }
}
