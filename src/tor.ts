import {physical} from "./shortcuts";
import {app,BrowserWindow,ipcMain,session,WebContentsView,Session} from "electron";
import {randomUUID,createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,writeFile,rm,rename} from "node:fs/promises";
import {join} from "node:path";
import {spawn,execFile,ChildProcess} from "node:child_process";
import {promisify} from "node:util";
import {tr} from "./language";

const version="16.0.4";
const source="https://dist.torproject.org/torbrowser/"+version+"/tor-expert-bundle-windows-x86_64-"+version+".tar.gz";
const archiveHash="a604c095282582fb7a466a47c945715f0ea148cbe8bbfe71a070970c702dbbd9";
const binaryHash="67a4e82af0ff88e04d0cda06d185ce9f140001f182d485295f6e0442925abf43";
const digest=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
const check="https://check.torproject.org/api/ip";
// The exit check is a background API request only. It must never become a page.
export function torPageAllowed(raw:string){
  try{
    const url=new URL(raw);
    return ["http:","https:"].includes(url.protocol)&&url.hostname.replace(/\.+$/,"")!=="check.torproject.org";
  }catch{return false}
}
async function install(signal:AbortSignal,notify:()=>void){
  const base=join(app.getPath("userData"),"tor-"+version);
  await mkdir(base,{recursive:true});
  const exe=join(base,"tor.exe");
  if(await readFile(exe).then(b=>digest(b)===binaryHash,()=>false))return exe;
  notify();
  const tmp=await mkdtemp(join(base,"install-"));
  try{
    const res=await fetch(source,{signal:AbortSignal.any([signal,AbortSignal.timeout(180000)]),redirect:"error"});
    if(!res.ok||!res.body)throw Error("bundle");
    const chunks:Buffer[]=[];
    let bytes=0;
    for await(const chunk of res.body as any){
      if((bytes+=chunk.length)>32000000)throw Error("size");
      chunks.push(Buffer.from(chunk));
    }
    const data=Buffer.concat(chunks);
    if(digest(data)!==archiveHash)throw Error("integrity");
    const file=join(tmp,"bundle.tgz");
    await writeFile(file,data);
    await promisify(execFile)(join(process.env.SystemRoot!,"System32","tar.exe"),["-xzf",file,"-C",tmp,"tor/tor.exe","docs"],{windowsHide:true,signal});
    const binary=join(tmp,"tor","tor.exe");
    if(digest(await readFile(binary))!==binaryHash)throw Error("binary");
    await writeFile(join(base,"tor-license.txt"),await readFile(join(tmp,"docs","tor.txt")));
    await rename(binary,exe);
    return exe;
  }finally{await rm(tmp,{recursive:true,force:true}).catch(()=>{})}
}
export async function route(s:Session,port:number){
  if(!Number.isInteger(port)||port<1||port>65535)throw Error("port");
  await s.setProxy({mode:"fixed_servers",proxyRules:"socks5://127.0.0.1:"+port,proxyBypassRules:"<-loopback>"});
  await s.closeAllConnections();
  for(const u of [check,"http://127.0.0.1/","https://example.org/"]){
    if(await s.resolveProxy(u)!=="SOCKS5 127.0.0.1:"+port)throw Error("proxy");
  }
}
function bootstrap(child:ChildProcess,signal:AbortSignal,progress:(n:number)=>void){
  return new Promise<number>((resolve,reject)=>{
    let port=0,buffer="";
    const fail=()=>reject(Error("Tor disconnected"));
    child.once("error",fail);child.once("exit",fail);
    signal.addEventListener("abort",fail,{once:true});
    child.stdout!.on("data",chunk=>{
      buffer+=chunk.toString();
      const lines=buffer.split(/\r?\n/);
      buffer=lines.pop()!;
      for(const line of lines){
        const bound=/Socks listener listening on port (\d+)|Opened Socks listener connection .*127\.0\.0\.1:(\d+)/i.exec(line);
        if(bound)port=Number(bound[1]||bound[2]);
        const match=/Bootstrapped (\d+)%/.exec(line);
        if(match){progress(Number(match[1]));if(match[1]==="100"&&port)resolve(port)}
      }
    });
  });
}
let current:BrowserWindow|undefined;
export function openTor(owner:BrowserWindow){
  if(current&&!current.isDestroyed()){current.show();current.focus();return current}
  const win=current=new BrowserWindow({parent:owner,width:1120,height:780,minWidth:620,minHeight:400,
    title:"Axeron · Tor",autoHideMenuBar:true,backgroundColor:"#111116",show:false,
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:join(__dirname,"tor-preload.js")}});
  win.removeMenu();
  const shell=win.webContents;
  shell.setWindowOpenHandler(()=>({action:"deny"}));
  shell.on("will-navigate",e=>e.preventDefault());
  const abort=new AbortController(),signal=abort.signal;
  const s=session.fromPartition("tor-"+randomUUID(),{cache:false});
  let verified=false,child:ChildProcess|undefined,dir="",page:WebContentsView|undefined;
  const online=(u:string)=>/^https?:\/\//i.test(u);
  const status=(key:string,suffix="")=>{
    const error=signal.aborted||key==="Помилка завантаження"||key==="Сторінку заблоковано";
    if(!win.isDestroyed())shell.send("tor-state",{label:tr(key)+suffix,verified,browsing:!!page,error,url:page?.webContents.getURL()||""});
  };
  const closePage=()=>{
    if(page){
      const v=page;page=undefined;
      if(!win.isDestroyed())win.contentView.removeChildView(v);
      if(!v.webContents.isDestroyed())v.webContents.close({waitForBeforeUnload:false});
    }
    htmlFullscreen=false;
  };
  const stop=()=>{
    verified=false;abort.abort();
    closePage();
    if(child&&!child.killed&&child.exitCode===null)child.kill();
    void s.closeAllConnections().catch(()=>{});
    void s.clearStorageData().catch(()=>{});
  };
  const fail=()=>{if(!signal.aborted){stop();status("Tor недоступний. Доступ заблоковано.")}};
  s.webRequest.onBeforeRequest((d,cb)=>{
    const frame=d.resourceType==="mainFrame"||d.resourceType==="subFrame";
    let allowed=false;
    if(!verified)allowed=!frame&&d.url===check;
    else if(frame&&online(d.url))allowed=torPageAllowed(d.url);
    else if(d.resourceType!=="mainFrame")allowed=online(d.url)||/^(?:wss?:|data:|blob:|about:blank)/.test(d.url);
    cb({cancel:signal.aborted||!allowed});
  });
  const canExpand=(w:Electron.WebContents|null)=>verified&&!!w&&w===page?.webContents&&!w.isDestroyed()&&online(w.getURL());
  s.setPermissionRequestHandler((w,p,cb)=>cb(p==="fullscreen"&&canExpand(w)));
  s.setPermissionCheckHandler((w,p)=>p==="fullscreen"&&canExpand(w));
  s.on("will-download",e=>e.preventDefault());
  const layout=()=>{
    const [width,height]=win.getContentSize();
    const y=win.isFullScreen()?0:62;
    page?.setBounds({x:0,y,width,height:height-y});
  };
  win.on("resize",layout);
  win.on("enter-full-screen",layout);
  win.on("leave-full-screen",layout);
  let htmlFullscreen=false;
  const keys=(w:Electron.WebContents)=>w.on("before-input-event",(e,k)=>{
    if(k.type!=="keyDown"||k.isAutoRepeat)return;
    if(k.key==="F11"){e.preventDefault();win.setFullScreen(!win.isFullScreen())}
    if(k.key==="Escape"&&!htmlFullscreen&&win.isFullScreen())win.setFullScreen(false);
    if(k.control&&physical(k)==="l"){e.preventDefault();win.setFullScreen(false);shell.focus();shell.send("tor-focus")}
    if(k.control&&physical(k)==="w"){e.preventDefault();win.close()}
  });
  keys(shell);
  const command=(event:Electron.IpcMainEvent,action:string,input:string)=>{
    if(event.sender!==shell||event.senderFrame!==shell.mainFrame)return;
    if(action==="close"){win.close();return}
    if(!verified)return;
    if(action==="home"){
      closePage();shell.focus();status("Підключено до Tor");return;
    }
    if(action==="go"&&typeof input==="string"&&input.trim()){
      const value=input.trim();
      const url=online(value)?value:/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value)?"https://"+value:"https://duckduckgo.com/?q="+encodeURIComponent(value);
      if(!torPageAllowed(url)){status("Сторінку заблоковано");return}
      const w=(page??createPage()).webContents;
      status("Tor");
      void w.loadURL(url).catch((err)=>{
        if(page?.webContents!==w||err.code==="ERR_ABORTED")return;
        closePage();shell.focus();status("Помилка завантаження");
      });
      w.focus();return;
    }
    if(!page)return;
    const w=page.webContents,h=w.navigationHistory;
    if(action==="back"&&h.canGoBack())h.goBack();
    if(action==="forward"&&h.canGoForward())h.goForward();
    if(action==="reload")w.reload();
  };
  ipcMain.on("tor-command",command);
  const end=()=>win.destroy();
  owner.once("close",end);
  win.once("closed",()=>{
    owner.off("close",end);ipcMain.off("tor-command",command);stop();current=undefined;
  });
  void (async()=>{
    await win.loadFile(join(__dirname,"../ui/tor.html"));
    signal.throwIfAborted();win.show();
    status("Підключення до Tor");
    const exe=await install(signal,()=>status("Завантаження Tor з torproject.org"));
    signal.throwIfAborted();
    dir=await mkdtemp(join(app.getPath("temp"),"axeron-tor-"));
    const clean=()=>void rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
    if(signal.aborted){clean();return}
    const cfg=join(dir,"torrc");
    await writeFile(cfg,"SocksPort auto\nClientOnly 1\nAvoidDiskWrites 1\nLog notice stdout\n");
    if(signal.aborted){clean();return}
    child=spawn(exe,["-f",cfg,"--DataDirectory",dir,"--__OwningControllerProcess",String(process.pid)],{
      cwd:dir,windowsHide:true,stdio:["ignore","pipe","ignore"]
    });
    child.once("exit",fail);child.once("error",fail);child.once("close",clean);
    const timer=setTimeout(fail,300000);
    try{
      const port=await bootstrap(child,signal,n=>status("Підключення до Tor"," · "+n+"%"));
      await route(s,port);
      const result=await s.fetch(check,{credentials:"omit",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
      if(!result.ok||(await result.json() as {IsTor?:boolean}).IsTor!==true)throw Error("verification");
    }finally{clearTimeout(timer)}
    signal.throwIfAborted();
    verified=true;status("Підключено до Tor");
  })().catch(fail);
  function createPage(){
    const view=page=new WebContentsView({webPreferences:{session:s,sandbox:true,contextIsolation:true,nodeIntegration:false,
      devTools:false,disableBlinkFeatures:"WebRTC,WebBluetooth,WebUSB,WebSerial,WebHID,ServiceWorker"}});
    const w=view.webContents;
    w.on("enter-html-full-screen",()=>{htmlFullscreen=true;layout()});
    w.on("leave-html-full-screen",()=>{htmlFullscreen=false;layout()});
    w.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
    w.setWindowOpenHandler(()=>({action:"deny"}));
    w.on("will-navigate",(e,url)=>{if(!torPageAllowed(url))e.preventDefault()});
    w.on("will-redirect",(e,url)=>{if(!torPageAllowed(url))e.preventDefault()});
    w.on("did-navigate",()=>status("Tor"));
    w.on("did-navigate-in-page",()=>status("Tor"));
    w.on("render-process-gone",fail);
    keys(w);
    win.contentView.addChildView(view);layout();
    return view;
  }
  return win;
}
