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
export type Options={dockWidth?:number,rail:"on"|"off"|"auto",level:number,restore:boolean,summary:boolean,game:boolean,hidden:string[],sites:string[],eco:boolean,autoEco:boolean,threshold:number};
export function options(){
  const defaults={scale:100,freeze:true,minutes:5};
  const base:Options={rail:"on",level:2,restore:true,summary:true,game:false,hidden:[],sites:[],eco:false,autoEco:false,threshold:25};
  const settings={...base,...defaults,...read<Partial<Options & typeof defaults>>("privacy",{})};
  if(!Number.isInteger(settings.scale)||settings.scale<85||settings.scale>125)settings.scale=100;
  if(!Number.isInteger(settings.minutes)||settings.minutes<1||settings.minutes>180)settings.minutes=5;
  return settings;
}
export function blockedBy(raw:string,type:string,origin:string,level:number,domains:string[]){
  if(type==="mainFrame")return false;
  const u=new URL(raw);
  const matches=(list:string[])=>list.some(h=>u.hostname===h||u.hostname.endsWith("."+h));
  if(matches(level===1?domains.slice(0,3):domains))return true;
  if(level>=3&&(matches(["mixpanel.com","segment.io","amplitude.com","fullstory.com","ads.linkedin.com","snap.licdn.com","analytics.twitter.com","stats.wp.com","mouseflow.com","matomo.cloud"])||/\/(ads?|adserver|tracking|pixel|beacon)([./_-]|$)/i.test(u.pathname)))return true;
  if(level===4&&origin&&/^https?:/.test(origin)&&u.origin!==new URL(origin).origin)
    return ["ping","cspReport"].includes(type)||/analytics|telemetry|tracker|marketing|metrics|adservice|sponsor/i.test(u.hostname+u.pathname);
  return false
}
type Row={id:string,name:string,path:string,private:boolean,state:string,size:number,total:number};
export class Downloads{
  retired=new Set<string>();
  rows=read<Row[]>("downloads",[]).map(r=>({...r,state:["active","paused"].includes(r.state)?"interrupted":r.state}));
  jobs=new Map<string,DownloadItem>();
  owners=new Map<string,number>();
  busy(id:number){return [...this.owners.values()].includes(id)}
  persist(){try{save("downloads",this.rows.filter(r=>!r.private).slice(0,200))}catch{}}
  watch(s:Session,incognito:boolean,allowed:(w:WebContents)=>boolean,notify:()=>void,testing=false,install?:(path:string,site:string,w:WebContents)=>void){
    s.on("will-download",(ev,item,w)=>{
      if(!w||!allowed(w)||this.jobs.size>=10){ev.preventDefault();return}
      const dir=testing?join(app.getPath("userData"),"test-downloads"):app.getPath("downloads");
      const name=basename(item.getFilename()).replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,"_").replace(/[. ]+$/,"").slice(-120)||"download";
      const id=randomUUID();
      const crx=!incognito&&/\.crx$/i.test(name)&&item.getURLChain().every(url=>url.startsWith("https://"))&&item.getURL().startsWith("https://");
      const site=crx?new URL(item.getURL()).origin:"";
      let path=join(dir,name);
      if(existsSync(path)||this.rows.some(r=>r.path.toLowerCase()===path.toLowerCase())||/^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(name))path=join(dir,id.slice(0,8)+"-"+name);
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
  forgetPrivate(){
    for(const row of this.rows)if(row.private&&this.jobs.has(row.id))this.retired.add(row.id);
    this.rows=this.rows.filter(r=>!r.private||this.jobs.has(r.id))
  }
}
