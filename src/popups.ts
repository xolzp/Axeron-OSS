import {BrowserWindow,WebContents} from "electron";
import {read,save} from "./features";

type Policy="allow"|"block"|"auto";
export function site(raw:string){
  try{
    const u=new URL(raw);
    return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.origin:"";
  }catch{return ""}
}
const valid=(url:string)=>url==="about:blank"||!!site(url);

// Chromium includes noopener/noreferrer on ordinary links. Only explicit
// popup UI or geometry should turn a tab disposition into a separate window.
export function linkDestination(disposition:string,features:string){
  if(disposition==="new-window"||disposition==="other")return "window";
  const popup=features.split(",").some(item=>{
    const [name,value]=item.trim().toLowerCase().split(/\s*=\s*/);
    if(name==="popup")return !["0","no","false"].includes(value);
    return ["width","height","innerwidth","innerheight","left","top","screenx","screeny"].includes(name);
  });
  if(popup)return "window";
  return disposition==="background-tab"?"background":"foreground";
}

export class SiteWindows{
  private regular=new Map<string,Policy>();
  private temporary=new Map<string,Policy>();
  private blocked=new WeakMap<WebContents,string>();
  private children=new Map<WebContents,Set<BrowserWindow>>();
  constructor(){
    const saved=read<Record<string,string>>("popup-sites",{});
    for(const [key,val] of Object.entries(saved||{})){
      if(site(key)===key&&key&&(val==="allow"||val==="block"))this.regular.set(key,val);
    }
  }
  clearRegular(){save("popup-sites",{});this.regular.clear()}
  clearPrivate(){this.temporary.clear()}
  busy(w:WebContents){return this.children.has(w)}
  info(incognito:boolean,...views:(WebContents|undefined)[]){
    const list=incognito?this.temporary:this.regular;
    const denied=views.map(w=>w&&this.blocked.get(w)).find(Boolean);
    return {denied,rules:Array.from(list),sites:views.map(w=>w&&!w.isDestroyed()?site(w.getURL()):"").filter(Boolean)};
  }
  set(raw:string,mode:Policy,incognito:boolean,...views:(WebContents|undefined)[]){
    const origin=site(raw);
    if(!origin||!["allow","block","auto"].includes(mode))return;
    const list=incognito?this.temporary:this.regular;
    const next=new Map(list);
    if(mode==="auto")next.delete(origin);else next.set(origin,mode);
    if(incognito)this.temporary=next;
    else{save("popup-sites",Object.fromEntries(next));this.regular=next}
    for(const w of views)if(w&&this.blocked.get(w)===origin)this.blocked.delete(w);
  }
  attach(w:WebContents,incognito:boolean,eligible:()=>boolean,notify:()=>void,tab:(url:string,background:boolean)=>void,hidden=false){
    let until=0;
    const gesture=()=>{until=performance.now()+1500};
    w.on("before-mouse-event",(_,e)=>{
      if(e.type==="mouseDown"&&(e.button==="left"||e.button==="middle"))gesture();
    });
    w.on("before-input-event",(_,e)=>{
      if(e.type==="keyDown"&&!e.isAutoRepeat&&["Enter"," "].includes(e.key))gesture();
    });
    w.on("did-navigate",()=>{until=0;this.blocked.delete(w)});
    w.once("destroyed",()=>{
      for(const child of this.children.get(w)||[])if(!child.isDestroyed())child.destroy();
      this.children.delete(w);
    });
    w.setWindowOpenHandler(({url,disposition,features,postBody})=>{
      const origin=site(w.getURL());
      const clicked=performance.now()<until;
      until=0;
      if(!origin||!eligible()||!valid(url))return {action:"deny"};
      const policy=(incognito?this.temporary:this.regular).get(origin)||"auto";
      const destination=postBody||!site(url)?"window":linkDestination(disposition,features);
      if(policy==="block"||(!clicked&&policy==="auto")||(destination==="window"&&(this.children.get(w)?.size||0)>=3)){
        if(this.blocked.get(w)!==origin){this.blocked.set(w,origin);notify()}
        return {action:"deny"};
      }
      if(this.blocked.delete(w))notify();
      if(destination!=="window"){
        tab(url,destination==="background");return {action:"deny"};
      }
      return {action:"allow",overrideBrowserWindowOptions:{
        width:560,height:720,minWidth:340,minHeight:360,center:true,show:!hidden,
        title:"Axeron Browser · "+(site(url)||origin),frame:true,autoHideMenuBar:true,
        fullscreenable:false,alwaysOnTop:false,resizable:true,
        webPreferences:{session:w.session,sandbox:true,contextIsolation:true,nodeIntegration:false,
          nodeIntegrationInSubFrames:false,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false}
      }};
    });
    w.on("did-create-window",(child,details)=>{
      const c=child.webContents;
      if(c.session!==w.session){child.destroy();return}
      const group=this.children.get(w)||new Set<BrowserWindow>();
      group.add(child);this.children.set(w,group);
      child.once("closed",()=>{group.delete(child);if(!group.size)this.children.delete(w)});
      child.removeMenu();
      const title=(raw:string)=>child.setTitle("Axeron Browser · "+(site(raw)||site(w.getURL())));
      title(details.url);
      child.on("page-title-updated",e=>e.preventDefault());
      c.on("did-navigate",(_,raw)=>title(raw));
      c.on("will-navigate",(e,raw)=>{if(!valid(raw))e.preventDefault()});
      c.on("will-redirect",(e,raw)=>{if(!valid(raw))e.preventDefault()});
      c.setWindowOpenHandler(()=>({action:"deny"}));
      c.on("before-input-event",(event,key)=>{
        if(key.type==="keyDown"&&key.control&&key.key.toLowerCase()==="w"){event.preventDefault();child.close()}
      });
    });
  }
}
