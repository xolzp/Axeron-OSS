import {core} from "./native";
import {collection,saveCollection} from "./storage";
import {app,Session,DownloadItem,shell,WebContents} from "electron";
import {join,basename} from "node:path";
import {randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from "node:fs";
function file(name:string){return join(app.getPath("userData"),name+".json")}
export function read<T>(name:string,fallback:T):T{
  try{return JSON.parse(readFileSync(file(name),"utf8"))}catch{return fallback}
}
export function save(name:string,data:unknown){
  const dest=file(name);
  writeFileSync(dest+".tmp",JSON.stringify(data));renameSync(dest+".tmp",dest)
}
export type Options={dockWidth?:number,rail:"on"|"off"|"auto",level:number,restore:boolean,minimal:boolean,game:boolean,hidden:string[],sites:string[],eco:boolean,autoEco:boolean,threshold:number};
export function options(){
  const defaults={scale:100,freeze:true,minutes:5,tabLimitOn:false,tabLimit:1024};
  const base:Options={rail:"on",level:2,restore:true,minimal:false,game:false,hidden:[],sites:[],eco:false,autoEco:false,threshold:25};
  const settings={...base,...defaults,...read<Partial<Options & typeof defaults>>("privacy",{})};
  if(!Number.isInteger(settings.scale)||settings.scale<85||settings.scale>125)settings.scale=100;
  if(!Number.isInteger(settings.minutes)||settings.minutes<1||settings.minutes>180)settings.minutes=5;
  if(!Number.isInteger(settings.tabLimit)||settings.tabLimit<256||settings.tabLimit>4096||settings.tabLimit%128!==0)settings.tabLimit=1024;
  settings.tabLimitOn=settings.tabLimitOn===true;
  return settings;
}
export function blockedBy(raw:string,type:string,origin:string,level:number){
  if(type==="mainFrame")return false;
  const u=new URL(raw);
  const external=level===4&&/^https?:/.test(origin)&&u.origin!==new URL(origin).origin;
  return core.block(u.hostname,u.pathname,type,level,external)
}
type Row={id:string,name:string,path:string,private:boolean,state:string,size:number,total:number};
export class Downloads{
  retired=new Set<string>();
  private loaded?:Row[];
  set rows(value:Row[]){this.loaded=value}
  get rows():Row[]{return this.loaded??=collection<Row>("downloads",[]).map(r=>({...r,state:["active","paused"].includes(r.state)?"interrupted":r.state}));}
  jobs=new Map<string,DownloadItem>();
  owners=new Map<string,number>();
  busy(id:number){
    if(this.owners.size)for(const owner of this.owners.values())if(owner===id)return true;
    return false;
  }
  persist(){try{saveCollection("downloads",this.rows.filter(r=>!r.private).slice(0,200))}catch{}}
  watch(s:Session,incognito:boolean,allowed:(w:WebContents)=>boolean,notify:()=>void,testing=false,install?:(path:string,site:string,w:WebContents)=>void){
    s.on("will-download",(ev,item,w)=>{
      if(!w||!allowed(w)||this.jobs.size>=10){ev.preventDefault();return}
      const dir=testing?join(app.getPath("userData"),"test-downloads"):app.getPath("downloads");
      const id=randomUUID();
      const name=core.downloadName(item.getFilename(),id.slice(0,8),this.rows.map(r=>r.name));
      const crx=!incognito&&/\.crx$/i.test(name)&&item.getURLChain().every(url=>url.startsWith("https://"))&&item.getURL().startsWith("https://");
      const site=crx?new URL(item.getURL()).origin:"";
      let path=join(dir,name);
      if(existsSync(path))path=join(dir,id+"-"+name);
      try{mkdirSync(dir,{recursive:true});item.setSavePath(path)}catch{ev.preventDefault();return}
      const row:Row={id,name:basename(path),path,private:incognito,state:"active",size:0,total:item.getTotalBytes()};
      this.rows.unshift(row);this.jobs.set(id,item);this.owners.set(id,w.id);
      item.on("updated",(_,state)=>{
        row.size=item.getReceivedBytes();row.total=item.getTotalBytes();
        row.state=item.isPaused()?"paused":state==="interrupted"?"interrupted":"active"
      });
      item.once("done",(_,state)=>{
        row.state=state;row.size=item.getReceivedBytes();this.jobs.delete(id);this.owners.delete(id);
        if(this.retired.delete(id))this.rows=this.rows.filter(r=>r.id!==id);
        if(!incognito)this.persist();
        if(crx&&state==="completed"&&allowed(w))install?.(path,site,w);
      });
      if(!incognito)this.persist();
      notify()
    })
  }
  command(action:string,id:string){
    const job=this.jobs.get(id),row=this.rows.find(r=>r.id===id);
    if(action==="pause"&&job&&row){job.pause();if(job.isPaused())row.state="paused"}
    if(action==="resume"&&job&&row&&job.canResume()){job.resume();row.state="active"}
    if(action==="cancel")job?.cancel();
    if(action==="folder"&&row&&row.state==="completed"&&existsSync(row.path))shell.showItemInFolder(row.path);
    if(action==="clear"){
      this.rows=this.rows.filter(r=>this.jobs.has(r.id));this.persist()
    }
  }
  clearRegular(){
    const next=this.rows.filter(r=>r.private||this.jobs.has(r.id));
    saveCollection("downloads",next.filter(r=>!r.private));
    this.rows=next;
  }
  forgetPrivate(){
    for(const row of this.rows)if(row.private&&this.jobs.has(row.id))this.retired.add(row.id);
    this.rows=this.rows.filter(r=>!r.private||this.jobs.has(r.id))
  }
}
