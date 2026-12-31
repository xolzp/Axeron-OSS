import {configureFont,configureTextSize,applySiteFont} from "./site-font";
import {listen,localAddresses,validLink} from "./nearby";
import {launchLink,settingsUri} from "./default-browser";
import {physical} from "./shortcuts";
import {core} from "./native";
import {collection,saveCollection} from "./storage";
import {ask} from "./prompt";
import {SiteWindows} from "./popups";
import {openTor} from "./tor";
import {latest,releases,UpdateInfo} from "./updates";
import {UpdatePolicy} from "./update-policy";
import {Analytics} from "./analytics";
import {Privacy} from "./privacy";
import {privacyWindow} from "./privacy-window";
import {startupUpdate} from "./startup-update";
import {install,stage,Package} from "./installer";
import {initMenu,showMenu,hideMenu,invalidateMenu,cleanLink,tabMenu,attachSite} from "./context";
import {battery,saving} from "./power";
import {options,save,read,Downloads,blockedBy} from "./features";
import {randomUUID} from "node:crypto";
import {tr,initLanguage,changeLanguage,resolveLanguage} from "./language";
import {
  app,
  shell,
  BrowserWindow,
  dialog,
  WebContentsView,
  ipcMain,
  session,
  WebContents,
} from "electron";
import { join } from "node:path";
import {scheduleIdleCleanup} from "./idle-cleanup";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createJob } from "./job";
import { createServer } from "node:http";
import { once } from "node:events";
import {Library} from "./library";
import {Profiles,initVault,openVault,retryMinutes,newCredential} from "./personal";
import {listing,storeHome} from "./webstore";
import {filter,cosmetics,filterState,loadFilters,refreshFilters,sessionFilter,releaseRules,prepareRules} from "./shield";
let downloading=false;
function offerInstall(run:()=>Promise<boolean>){
  if(downloading||closing)return;
  downloading=true;update(tr("Завантаження й перевірка підписів…"));
  void run().then(ok=>{
    downloading=false;update(ok?tr("Розширення додано. Оновіть відкриті сайти"):tr("Встановлення скасовано"))
  }).catch(err=>{downloading=false;update(tr("Не встановлено • ")+String(err.message).slice(0,115))});
}
function storeRequest(w:WebContents|undefined,id:string){
  if(!w||w!==active.view?.webContents||!id||listing(w.getURL())!==id)return;
  offerInstall(()=>library.fromStore(win,id));
}
ipcMain.on("store-request",(event,id)=>{
  if(event.senderFrame===event.sender.mainFrame)storeRequest(event.sender,id);
});
let popup:BrowserWindow|undefined;
function devTools(){
  const w=active.view?.webContents;
  if(!w){update(tr("Спочатку відкрийте сайт"));return}
  if(w.isDevToolsOpened())w.closeDevTools();
  else w.openDevTools({mode:"detach"});
}
async function openAction(id:string,right:number){
  const item=library.addons.find(a=>a.id===id&&id);
  if(!item)return;
  if(!item.popup){update(tr("Розширення не має доступної панелі або сторінки параметрів"));return}
  const base="chrome-extension://"+id+"/";
  const url=new URL(item.popup,base).href;
  if(!url.startsWith(base))return;
  popup?.destroy();
  const bounds=win.getContentBounds(),width=380;
  const panel=popup=new BrowserWindow({parent:win,show:false,frame:false,skipTaskbar:true,
    width,height:Math.min(510,bounds.height-dip(88)),x:bounds.x+Math.max(0,Math.min(dip(right),bounds.width)-width),y:bounds.y+dip(88),
    webPreferences:{partition,sandbox:true,contextIsolation:true,nodeIntegration:false}});
  panel.webContents.setWindowOpenHandler(({url})=>{if(online(url))add(url);return {action:"deny"}});
  panel.webContents.on("will-navigate",(e,url)=>{if(!url.startsWith(base)){e.preventDefault();if(online(url))add(url)}});
  panel.once("closed",()=>{if(popup===panel)popup=undefined});
  panel.on("blur",()=>{if(!panel.isDestroyed())panel.close()});
  try{
    await panel.loadURL(url);
    if(!panel.isDestroyed()&&!smoke)panel.show()
  }catch{if(!panel.isDestroyed())panel.destroy();update(tr("Не вдалося відкрити панель розширення"))}
}
function pinAction(id:string){
  try{library.pin(id);update()}catch{update(tr("Не вдалося зберегти закріплення"))}
}
function appMenu(){
  const page=(key:string)=>{
    panel="settings";layout();update();win.webContents.send("category",key);
  };
  const w=active.view?.webContents;
  tabMenu(win,win.getContentSize()[0]/win.webContents.getZoomFactor(),prefs,[
    {key:"newTab",text:"Нова вкладка",hot:"Ctrl+T",run:()=>add()},
    {key:"privateTab",text:"Інкогніто",hot:"Ctrl+Shift+N",run:()=>add("",false,true)},
    {key:"tor",text:"Інкогніто з Tor",run:()=>void openTor(win)},
    {key:"restoreTab",text:"Відновити закриту вкладку",hot:"Ctrl+Shift+T",enabled:!!recent.length,run:reopenTab},
    null,
    {key:"history",text:"Історія",hot:"Ctrl+H",run:openHistory},
    {key:"download",text:"Завантаження",hot:"Ctrl+J",run:()=>internal("downloads")},
    {key:"star",text:bookmarks.includes(active.url)?"Видалити закладку":"Додати закладку",hot:"Ctrl+D",enabled:!!active.url,run:()=>{toggleBookmark();update()}},
    {key:"extensions",text:"Розширення",run:()=>page("extensions")},
    {key:"fullscreen",text:win.isFullScreen()?"Вийти з повноекранного режиму":"На весь екран",hot:"F11",run:toggleFullscreen},
    {key:"print",text:"Друк",enabled:!!w&&!panel,run:()=>{if(w&&!w.isDestroyed())w.print()}},
    {key:"sync",text:"Axeron Sync",enabled:!active.private,run:()=>openPanel("sync")},
    {key:"tasks",text:"Диспетчер завдань",hot:"Shift+Esc",run:()=>openPanel("tasks")},
    {key:"tools",text:"DevTools",hot:"F12",enabled:!!w,run:devTools},
    null,
    {key:"profile",text:"Профілі",run:()=>page("profiles")},
    {key:"preferences",text:"Налаштування",run:()=>page("general")},
    {key:"reload",text:"Оновлення",run:()=>page("updates")},
    {key:"about",text:"Про Axeron Browser",run:()=>page("about")},
    null,
    {key:"exit",text:"Вийти",hot:"Alt+F4",run:()=>win.close()}
  ],85);
}
function extensionMenu(anchor?:{x:number,y:number}){
  const right=win.getContentSize()[0]*100/config.scale;
  const items:Parameters<typeof tabMenu>[3]=[
    {key:"open",text:"Chrome Web Store",run:()=>add(storeHome)},
    {key:"tools",text:"Керувати розширеннями",run:()=>{panel="settings";layout();update();win.webContents.send("scroll-addons")}},
  ];
  for(const a of library.addons.filter(a=>a.id)){
    items.push(null,{key:"open:"+a.id,text:a.name,run:()=>void openAction(a.id,right)},
      {key:"pinTab:"+a.id,text:a.pinned?"Відкріпити":"Закріпити",run:()=>pinAction(a.id)})
  }
  tabMenu(win,anchor?.x??right,prefs,items,anchor?.y??88);
}
let library:Library;
let historySent=-1;

app.setName("Axeron Browser");
// Reduce Chromium's resource cache budgets while retaining GPU acceleration.
app.commandLine.appendSwitch("enable-low-end-device-mode");
// Keep full color precision across raster tiles and solid-color backgrounds.
app.commandLine.appendSwitch("disable-rgba-4444-textures");
app.commandLine.appendSwitch("js-flags","--optimize-for-size");
// Keep the old Windows profile root and single-instance lock for existing installations.
const legacyRoot=join(app.getPath("appData"),"Browser X");
if(existsSync(legacyRoot))app.setPath("userData",legacyRoot);
for (const flag of [
  "disable-background-networking",
  "disable-domain-reliability",
  "disable-breakpad",
  "disable-logging",
])
  app.commandLine.appendSwitch(flag);
const smoke = process.argv.includes("--bx-test");
if(smoke)app.commandLine.appendSwitch("use-fake-device-for-media-stream");
const startupProbe=process.argv.includes("--bx-startup-check")&&/^[a-f0-9]{32}$/.test(process.env.BX_TEST_RUN||"");
if(startupProbe){
  const checkDir=join(app.getPath("temp"),"bx-launch-"+process.env.BX_TEST_RUN);
  mkdirSync(checkDir,{recursive:true});app.setPath("userData",checkDir);
}
const stress = process.argv.includes("--bx-20");
if(stress) app.setPath("userData",join(app.getPath("temp"),"bx-load-"+process.pid));
if (smoke) {
  const log = (value:string) => require("node:fs").appendFileSync(join(process.cwd(),"test-log.txt"),value+"\n");
  process.on("uncaughtException", error => {
    log(error.stack || String(error));
    app.exit(1);
  });
  process.on("unhandledRejection", error => log(String(error)));
  for(const event of ["before-quit","window-all-closed","will-quit","quit"]) {
    app.once(event as "quit",()=>{log(event);if(event==="window-all-closed")app.quit()});
  }
}
if (smoke){
  const run=process.env.BX_TEST_RUN||"";
  app.setPath("userData", join(app.getPath("temp"), "bx-test-" + (/^[a-f0-9]{32}$/.test(run)?run:process.pid)));
}
// Lock the common root before switching to the selected profile.
const firstLink=launchLink(process.argv);
const waitingLinks:string[]=firstLink?[firstLink]:[];
let acceptingLinks=false;
const primary=smoke||stress||app.requestSingleInstanceLock({link:firstLink||""});
if(!primary)app.exit(0);
function foreground(){
  const windows=BrowserWindow.getAllWindows();
  const target=windows.find(w=>w.isModal())||windows.find(w=>w.isVisible()||w.isMinimized());
  if(!target)return;
  if(target.isMinimized())target.restore();
  target.show();target.focus();
  if(startupProbe)writeFileSync(join(app.getPath("userData"),"reopened.txt"),String(target.isVisible()&&!target.isMinimized()))
}
app.on("second-instance",(_,args,_cwd,extra)=>{
  foreground();
  const raw=(extra as {link?:unknown})?.link;
  const url=typeof raw==="string"&&raw?launchLink(["--",raw]):launchLink(args);
  if(url&&!closing){
    if(acceptingLinks)add(url);
    else if(waitingLinks.length<32)waitingLinks.push(url);
  }
  if(startupProbe)setTimeout(()=>app.quit(),1000)
});
app.on("activate",foreground);
const profiles=new Profiles();
const privacy=new Privacy(join(app.getPath("appData"),"Axeron Privacy"));
let analytics:Analytics;
const installed=app.isPackaged&&process.platform==="win32"&&!process.env.PORTABLE_EXECUTABLE_FILE&&!smoke&&!stress&&!startupProbe;
let defaultState:"portable"|"unknown"|"yes"|"no"=installed?"unknown":"portable";
function checkDefault(){
  if(!installed)return;
  try{
    defaultState=app.isDefaultProtocolClient("http")&&app.isDefaultProtocolClient("https")?"yes":"no";
  }catch{defaultState="unknown"}
}
async function chooseDefault(){
  if(!installed)return;
  const uri=settingsUri(Number(require("node:os").release().split(".")[2]));
  try{await shell.openExternal(uri)}
  catch{try{await shell.openExternal("ms-settings:defaultapps")}catch{update(tr("Не вдалося відкрити параметри Windows"))}}
}
function monitorDefault(){
  if(!installed)return;
  const refresh=()=>{
    if(closing||win.isDestroyed())return;
    const before=defaultState;
    checkDefault();
    if(before!==defaultState)update();
  };
  win.on("focus",refresh);
  refresh();
  if(defaultState!=="no"||config.game||active.private||read<number>("default-reminder",0)>Date.now())return;
  void dialog.showMessageBox(win,{
    type:"question",title:"Axeron Browser",message:tr("Зробити Axeron браузером за замовчуванням?"),
    detail:tr("У параметрах Windows виберіть Axeron Browser для HTTP та HTTPS."),
    buttons:[tr("Відкрити параметри Windows"),tr("Пізніше")],cancelId:1,defaultId:0,
    checkboxLabel:tr("Більше не нагадувати")
  }).then(({response,checkboxChecked})=>{
    try{save("default-reminder",checkboxChecked?Number.MAX_SAFE_INTEGER:Date.now()+7*86400000)}catch{}
    if(response===0)void chooseDefault();
  }).catch(()=>{});
}
function reportUsage(){
  if(config.game){analytics.stop();return}
  void analytics.poll(app.isPackaged&&!smoke&&!stress&&!startupProbe&&!closing&&!!active&&!active.private);
}
const updatePolicy=new UpdatePolicy(profiles.root);
const siteWindows=new SiteWindows();
const config=options(),downloads=new Downloads();
let power=battery();
const eco=()=>saving(config,power);
let hovering=false,total=read("stats",0 as number),privateBlocked=0,privatePartition="";
let saved:ReturnType<typeof snapshot>|undefined,savedTotal=total,closing=false;
function restart(id:string){
  allowExit=true;
  profiles.choose(id);
  const portable=process.env.PORTABLE_EXECUTABLE_FILE;
  app.relaunch(portable&&app.isPackaged?{execPath:portable,args:[]}:{});app.quit()
}
function snapshot(){
  const regular=tabs.filter(t=>!t.private&&!t.downloads&&!t.history&&online(t.url));
  return {items:regular.map(t=>({url:t.url,title:t.title,pinned:!!t.pinned,muted:!!t.muted})),index:Math.max(0,regular.indexOf(active))}
}
// Compare immutable fields before building a snapshot. A URL that differs
// from the saved one still goes through the same platform validation.
function sessionChanged(){
  if(!saved)return true;
  if(!config.restore)return saved.items.length!==0;
  let count=0,index=0;
  for(const t of tabs){
    if(t.private||t.downloads||t.history||!t.url)continue;
    const row=saved.items[count];
    if(row?.url!==t.url){
      if(online(t.url))return true;
      continue;
    }
    if(t===active)index=count;
    if(row.title!==t.title||row.pinned!==!!t.pinned||row.muted!==!!t.muted)return true;
    count++;
  }
  return count!==saved.items.length||index!==saved.index;
}
function flush(){
  try{
    if(sessionChanged()){
      const data=config.restore?snapshot():{items:[],index:0};
      save("session",data);saved=data;
    }
    if(total!==savedTotal){save("stats",total);savedTotal=total}
  }catch{}
}
function restoreTabs(){
  const data=read<{items:{url:string,title:string}[],index:number}>("session",{items:[],index:0});
  if(config.restore&&Array.isArray(data.items)){
    for(const t of data.items)if(online(t.url))tabs.push({...t,id:++seq,last:Date.now()})
  }
  if(tabs.length)select(tabs[data.index]||tabs[0]);else add()
}
async function profileAction(action:string,x:string){
  const target=profiles.publicList.find(p=>p.id===x);
  if(action==="createProfile"){
    if(!x.trim())throw Error(tr("Перевірте назву профілю"));
    const reply=newCredential(await ask(win,{title:tr("Спосіб входу"),detail:x,mode:"new",ok:tr("Створити")}));
    if(reply!==null){await profiles.create(x,reply);update(tr("Профіль створено"))}
    return
  }
  if(!target)return;
  if(action==="changeProfilePassword"){
    if(!profiles.state.list.find(p=>p.id===x)?.hash){update(tr("Спочатку увійдіть у цей профіль і створіть пароль"));return}
    const current=await ask(win,{title:tr("Спосіб входу")+" · "+target.name,detail:profiles.isPin(x)?"PIN":tr("Чинний пароль"),pin:profiles.isPin(x),ok:tr("Далі"),mode:"password"});
    if(!current?.startsWith("pass:"))return;
    const changed=await profiles.changePassword(target.id,current.slice(5),async()=>{
      return newCredential(await ask(win,{title:tr("Спосіб входу")+" · "+target.name,detail:tr("Пароль від 8 символів або PIN із 4 цифр"),ok:tr("Зберегти"),mode:"new"}));
    });
    if(changed)update(tr("Пароль змінено"));
    return;
  }
  if(target.id===profiles.state.current)return;
  if(action==="deleteProfile"){
    if(!profiles.state.list.find(p=>p.id===x)?.hash){update(tr("Спочатку увійдіть у цей профіль і створіть пароль"));return}
    const reply=await ask(win,{title:tr("Видалити профіль")+" · "+target.name,detail:tr("Введіть пароль цього профілю. Дані буде переміщено до кошика."),pin:profiles.isPin(x),ok:tr("Видалити"),mode:"password"});
    if(reply?.startsWith("pass:")){await profiles.remove(x,reply.slice(5));update(tr("Профіль видалено"))}
    return
  }
  if(await ask(win,{title:tr("Перейти до профілю «")+target.name+"»?",detail:tr("Вкладки закриються. Збережіть незавершену роботу."),ok:tr("Перезапустити")}))restart(x)
}

let expanded=false,shield=true;
const exceptions=new Set(read<string[]>("shield-sites",[])),privateExceptions=new Set<string>();
function hostname(url:string){
  const u=URL.parse(url);
  return u&&(u.protocol==="http:"||u.protocol==="https:")?u.hostname:"";
}
function exempt(url:string,incognito=false){
  const set=incognito?privateExceptions:exceptions;
  return set.size>0&&set.has(hostname(url));
}
const shieldPath=join(__dirname,"../shield").replace("app.asar\\","app.asar.unpacked\\");
const shieldFile=join(app.getPath("userData"),"shield.json");
try{shield=JSON.parse(readFileSync(shieldFile,"utf8"))!==false}catch{}
const baseCSS=readFileSync(join(shieldPath,"filter.css"),"utf8");
const file = join(app.getPath("userData"), "settings.json");
function bookmarkURL(raw:string){
  const u=new URL(raw);
  if(!["https:","http:"].includes(u.protocol)||u.username||u.password)throw Error("URL");
  return u.href;
}
let bookmarks=["www.youtube.com","github.com","uk.wikipedia.org","www.reddit.com"].map(h=>"https://"+h+"/");
function readMarks():string[]{return collection<string>("bookmarks",bookmarks).map(bookmarkURL)}
try{bookmarks=readMarks()}catch{}
function saveBookmark(raw:string,old?:string,remove=false){
  const next=bookmarks.slice();
  try{
    const href=bookmarkURL(raw);
    const index=old?next.indexOf(old):-1;
    if(remove){
      if(index<0)return;
      next.splice(index,1);
    }else{
      if(next.includes(href)&&next.indexOf(href)!==index){update(tr("Ця закладка вже є"));return}
      next[index<0?next.length:index]=href;
    }
    saveCollection("bookmarks",next);
    bookmarks=next;
    update(remove?tr("Закладку видалено"):index<0?tr("Закладку додано"):tr("Закладку оновлено"));
  }catch{update(tr("Не вдалося зберегти закладки"))}
}
function toggleBookmark(){
  if(active.url)saveBookmark(active.url,active.url,bookmarks.includes(active.url))
}
const themes = ["black", "slate", "light", "custom"];
let prefs = { theme: "light", accent: "#ffffff", enabled: true, limit: 2048 };
function valid(p: typeof prefs) {
  return (
    themes.includes(p.theme) &&
    /^#[a-f0-9]{6}$/i.test(p.accent) &&
    typeof p.enabled === "boolean" &&
    Number.isInteger(p.limit) &&
    p.limit >= 512 &&
    p.limit <= 8192 &&
    p.limit % 256 === 0
  );
}
try {
  const p = JSON.parse(readFileSync(file, "utf8"));
  if (valid(p)) {
    if(p.accent==="#a79aff"&&p.theme==="black"){p.theme="light";p.accent="#ffffff"}
    prefs = p;
  }
} catch {}
let applyLimit: ReturnType<typeof createJob> | undefined,
  status = "",
  hard = 0;
try {
  applyLimit = createJob();
} catch (e) {
  status = String(e);
}
function configure() {
  if (!applyLimit) return;
  const target = prefs.enabled ? prefs.limit : 0;
  try {
    applyLimit(target);
    hard = target;
    status = "";
  } catch (e) {
    status = String(e);
  }
}
configure();
type Tab = {
  pinned?:boolean;
  muted?:boolean;
  favicon?:string;
  frozen?:boolean;
  dirty?:boolean;keep?:boolean;
  changing?:boolean;
  history?:boolean;private?:boolean;downloads?:boolean;
  id: number;
  title: string;
  url: string;
  last: number;
  view?: WebContentsView;
};
let win: BrowserWindow,
  tabs: Tab[] = [],
  active: Tab,
  seq = 0,
  panel:"settings"|"tasks"|null = null,
  used = 0,
  electronMB = 0,
  blocked = 0;
const partition = "persist:pages";
function dip(css:number){return Math.round(css*config.scale/100)}
function applyScale(){
  win.webContents.setZoomFactor(config.scale/100);
  win.setTitleBarOverlay({height:dip(36)});
}
const online = (s: string) => {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
};
function address(input: string) {
  const s = input.trim();
  if (online(s)) return new URL(s).href;
  const kind=core.addressKind(s);
  if(kind){
    const u=(kind===1?"http://":"https://")+s;
    if (online(u)) return new URL(u).href;
  }
  return library.search(s);
}
let fullURL=read<boolean>("full-address",true);
function contextFor(w:WebContents,view?:WebContentsView){
  w.on("did-navigate",()=>invalidateMenu(win,w));
  w.on("destroyed",()=>invalidateMenu(win,w));
  w.on("context-menu",(event,p)=>{
    if(!active||closing||pendingMedia||view&&!eligible(w))return;
    event.preventDefault();
    if(!view&&p.y<dip(36))return;
    const privateTab=!!active.private;
    void showMenu(win,w,p,view,{
      theme:prefs.theme,accent:prefs.accent,full:fullURL,address:active.url,
      go:raw=>{panel=null;visit(active,address(raw));active.view?.webContents.focus()},
      open:link=>add(link,false,privateTab),
      search:text=>add(library.search(text),false,privateTab),
      saved:bookmarks.includes(active.url),
      bookmark:view&&view===active.view&&!privateTab?toggleBookmark:undefined,
      manage:()=>{panel="settings";layout();update();win.webContents.send("search-settings")},
      mode:()=>{
        try{save("full-address",!fullURL);fullURL=!fullURL;win.webContents.send("address-mode",fullURL);update()}
        catch{update(tr("Не вдалося зберегти"))}
      }
    });
  });
}
let release:UpdateInfo={status:process.argv.includes("--bx-update-failed")?"failed":"idle"};
let pendingPackage:Package|undefined;
async function checkRelease(){
  if(["checking","downloading","installing","ready"].includes(release.status)||closing)return;
  release={status:"checking"};
  update();
  release=await latest(app.getVersion());
  if(release.status==="current")updatePolicy.save({checked:Date.now(),attempted:""});
  if(release.status==="available"&&release.version&&app.isPackaged&&process.platform==="win32"&&!smoke&&!stress&&!closing){
    const version=release.version;
    release={status:"downloading",version,percent:0};update();
    try{
      pendingPackage=await stage(version,join(profiles.root,"Updates"),process.env.PORTABLE_EXECUTABLE_FILE,
        percent=>{release.percent=percent;update()});
      release={status:"ready",version};
      // Recheck the cached package on next launch even in three-day mode.
      updatePolicy.save({checked:0});
    }catch{release={status:"failed",version}}
  }
  update(release.status==="available"?tr("Доступне оновлення")+" · "+release.version:"");
}
async function restartUpdate(){
  if(closing||release.status!=="ready"||!pendingPackage)return;
  if(downloads.jobs.size){update(tr("Дочекайтеся завершення завантажень"));return}
  if(tabs.some(t=>t.dirty)&&!await confirmDrafts())return;
  release.status="installing";update();
  try{
    try{applyLimit?.(0)}catch{}
    await install(pendingPackage);
    allowExit=true;
    win.close();
    for(const other of BrowserWindow.getAllWindows())other.destroy();
    app.quit()
  }catch{configure();release.status="failed";update()}
}
function tabRow(t:Tab){
  return {id:t.id,title:t.title,url:t.url,pinned:!!t.pinned,muted:!!t.muted,
    frozen:!!t.frozen,incognito:t.private,favicon:t.favicon,sleep:!!t.url&&!t.view,protected:guarded(t)};
}
let sentMarks:string[]|undefined;
let sentTabs:ReturnType<typeof tabRow>[]=[];
function changedTabs(){
  if(sentTabs.length===tabs.length&&tabs.every((t,i)=>{
    const r=sentTabs[i];
    return r.id===t.id&&r.title===t.title&&r.url===t.url&&r.pinned===!!t.pinned&&r.muted===!!t.muted&&
      r.frozen===!!t.frozen&&r.incognito===t.private&&r.favicon===t.favicon&&
      r.sleep===(!!t.url&&!t.view)&&r.protected===guarded(t);
  }))return;
  return sentTabs=tabs.map(tabRow);
}
function update(message = "", focus = false) {
  if (closing||!active || win.isDestroyed()) return;
  if(panel!=="settings"||active.private)stopNearby?.();
  if(active.private)analytics.stop();
  const h = active.view?.webContents.navigationHistory;
  if(!active.history&&historySent!==-1){historySent=-1;library.releaseHistory()}
  const visits=active.history&&historySent!==library.version?library.visits:undefined;
  if(visits)historySent=library.version;
  win.webContents.send("update", {
    defaultState,fullURL,version:app.getVersion(),chromium:process.versions.chrome,release,updateMode:updatePolicy.mode,usage:analytics.enabled,network:privacy.choices,
    tabMB:active.view?tabBudget.mb(active.view.webContents.id)??undefined:undefined,
    popups:siteWindows.info(!!active.private,active.view?.webContents,dock?.view.webContents),
    eco:eco(),power,media:pendingMedia?.info,
    dock:dock&&!panel?{site:dock.site,url:dock.url,back:dock.view.webContents.navigationHistory.canGoBack()}:null,
    expanded,hovering,config,total:active.private?privateBlocked:total,incognito:!!active.private,
    downloadsTab:!!active.downloads,
    transfers:active.downloads?downloads.rows.map(({path,...row})=>row):[],running:downloads.jobs.size,
    profiles:{current:profiles.state.current,list:profiles.publicList},shield,cosmetic:!!baseCSS,
    filterState,exceptions:[...exceptions],siteOff:exempt(active.url,active.private),
    listing:listing(active.view?.webContents.getURL()||""),downloading,
    engines:library.engines,addons:library.addons,historyTab:!!active.history,visits,
    bookmarks:sentMarks===bookmarks?undefined:bookmarks,
    gameTarget:gameTarget(),
    tabs:changedTabs(),
    id: active.id,
    panel,settings:panel==="settings",
    prefs,
    used,
    residentMB,estimated,commitKnown,
    blocked:active.private?privateBlocked:blocked,
    status,
    hard,
    message,
    focus,
    back: h?.canGoBack(),
    forward: h?.canGoForward(),
  });
  sentMarks=bookmarks;
}
let dock:{view:WebContentsView,site:string,url:string,incognito:boolean}|undefined;
let fullscreenView:WebContentsView|undefined;
let manualFullscreen=false;
function stopVideoFullscreen(view?:WebContentsView){
  if(!view||fullscreenView!==view)return;
  fullscreenView=undefined;
  const w=view.webContents;
  if(!w.isDestroyed())void w.executeJavaScript("if(document.fullscreenElement)document.exitFullscreen()").catch(()=>{});
  if(!manualFullscreen&&!closing&&!win.isDestroyed())win.setFullScreen(false);
}
function watchFullscreen(view:WebContentsView){
  const w=view.webContents;
  const leave=()=>{
    if(fullscreenView!==view)return;
    fullscreenView=undefined;
    if(!closing&&!win.isDestroyed())layout();
  };
  w.on("enter-html-full-screen",()=>{
    fullscreenView=view;
    hideMenu(win);
    layout();
  });
  w.on("leave-html-full-screen",leave);
  w.on("render-process-gone",()=>stopVideoFullscreen(view));
  w.once("destroyed",()=>stopVideoFullscreen(view));
}
function closeDock(){
  if(!dock)return;
  stopVideoFullscreen(dock.view);
  const w=dock.view.webContents;
  win.contentView.removeChildView(dock.view);
  dock=undefined;
  if(!w.isDestroyed())w.close({waitForBeforeUnload:false});
}
function openDock(site:string){
  const same=dock?.site===site&&!panel;
  panel=null;
  closeDock();
  if(!same){
    const incognito=!!active.private;
    const view=new WebContentsView({webPreferences:{
      partition:incognito?privatePartition:partition,sandbox:true,contextIsolation:true,nodeIntegration:false
    }});
    dock={view,site,url:site,incognito};
    watchFullscreen(view);
    contextFor(view.webContents,view);
    view.setBorderRadius(14);
    attachSite(win,view);
    const w=view.webContents;
    siteWindows.attach(w,incognito,()=>eligible(w),()=>update(),(url,bg)=>add(url,false,incognito,bg),smoke);
    w.on("will-navigate",(e,url)=>{if(!online(url))e.preventDefault()});
    w.on("will-redirect",(e,url)=>{if(!online(url))e.preventDefault()});
    function sync(){
      if(dock?.view!==view||!online(w.getURL()))return;
      dock.url=w.getURL();update();
    }
    w.on("did-navigate",sync);
    w.on("did-navigate-in-page",sync);
    w.on("dom-ready",()=>{
      if(!incognito)void applySiteFont(w);
      const url=w.getURL();
      if(shield&&online(url)&&!exempt(url,incognito))
        void w.insertCSS(baseCSS+(config.level>=2?cosmetics(url):""),{cssOrigin:"user"}).catch(()=>{});
    });
    w.on("before-input-event",(e,k)=>{
      if(k.type==="keyDown"&&k.key==="F11"){e.preventDefault();if(!k.isAutoRepeat)toggleFullscreen();return}
      if(k.type!=="keyDown"||dock?.view!==view||k.alt||k.meta)return;
      if(k.shift&&((!k.control&&k.key==="Escape")||(k.control&&k.key==="Delete"))){
        e.preventDefault();openPanel(k.control?"cleanup":"tasks");return
      }
      if(!k.control||k.shift)return;
      if(physical(k)==="w"){e.preventDefault();closeDock();layout();update()}
      if(physical(k)==="r"){e.preventDefault();w.reload()}
    });
    w.on("render-process-gone",()=>{if(dock?.view===view){closeDock();layout();update(tr("Не вдалося завантажити сторінку"))}});
    void w.loadURL(site).catch(()=>{if(dock?.view===view)update(tr("Не вдалося завантажити сторінку"))});
  }
  layout();
}
const mediaUsers=new WeakSet<WebContents>();
let pendingMedia:{owner:WebContents,info:{id:string,origin:string,audio:boolean,video:boolean},done:(allowed:boolean)=>void}|undefined;
function eligible(w:WebContents){
  return !closing&&!panel&&!w.isDestroyed()&&(active?.view?.webContents===w||dock?.view.webContents===w);
}
function askMedia(w:WebContents,details:Electron.MediaAccessPermissionRequest,callback:(allowed:boolean)=>void){
  const types=details.mediaTypes||[];
  if(!w||!eligible(w)||pendingMedia||!details.isMainFrame||!types.length||
    !online(details.requestingUrl)||!online(w.getURL()))return callback(false);
  const u=new URL(details.requestingUrl);
  if((u.protocol!=="https:"&&!["localhost","127.0.0.1","[::1]"].includes(u.hostname))||
    u.origin!==new URL(w.getURL()).origin||
    (details.securityOrigin&&(!online(details.securityOrigin)||new URL(details.securityOrigin).origin!==u.origin)))return callback(false);
  const info={id:randomUUID(),origin:u.origin,audio:types.includes("audio"),video:types.includes("video")};
  const cancel=()=>done(false);
  function done(allowed:boolean){
    if(pendingMedia?.info!==info)return;
    pendingMedia=undefined;
    clearTimeout(timer);
    w.off("destroyed",cancel);w.off("did-start-navigation",navigate);
    const ok=allowed&&eligible(w)&&online(w.getURL())&&new URL(w.getURL()).origin===info.origin;
    if(ok){
      mediaUsers.add(w);
      w.once("did-navigate",()=>mediaUsers.delete(w));
    }
    callback(ok);
    if(!closing){layout();update()}
  }
  const navigate=(_e:Electron.Event,_url:string,inPage:boolean,main:boolean)=>{if(main&&!inPage)cancel()};
  const timer=setTimeout(cancel,45000);
  pendingMedia={owner:w,info,done};
  w.once("destroyed",cancel);w.on("did-start-navigation",navigate);
  layout();update();
}
function layout(preview?:number) {
  if(pendingMedia&&!eligible(pendingMedia.owner)){pendingMedia.done(false);return}
  const v = active?.view;
  if(fullscreenView&&fullscreenView===dock?.view&&win.isFullScreen()&&!panel&&!pendingMedia){
    const [width,height]=win.getContentSize();
    v?.setVisible(false);
    fullscreenView.setBorderRadius(0);
    fullscreenView.setBounds({x:0,y:0,width,height});
    fullscreenView.setVisible(true);
    return 0;
  }
  if(win.isFullScreen()&&v&&!panel&&!pendingMedia){
    dock?.view.setVisible(false);
    const [width,height]=win.getContentSize();v.setBounds({x:0,y:0,width,height});v.setVisible(true);return 0;
  }
  const inset=88+(pendingMedia?124:0),top=dip(inset);
  const [width, y] = win.getContentSize();
  const rail=config.rail==="off"?0:config.rail==="auto"?(hovering?204:6):expanded?204:54;
  const left=dip(rail);
  if(dock&&(config.rail==="off"||dock.incognito!==!!active?.private))closeDock();
  const preferred=typeof preview==="number"?preview:config.dockWidth;
  const requested=preferred&&Number.isFinite(preferred)?preferred:Math.min(440,width*32/config.scale);
  const size=dock&&!panel?Math.max(276,Math.min(Math.floor((width-left-160)*100/config.scale),Math.round(requested))):0;
  const edge=dip(rail+size);
  if(dock){
    dock.view.setBorderRadius(14);
    dock.view.setVisible(!panel);
    if(size){
      dock.view.setBounds({x:dip(rail+5),y:dip(inset+44),width:dip(rail+size-10)-dip(rail+5),height:Math.max(1,y-dip(inset+50))});
      win.webContents.send("dock-width",size);
    }
  }
  if(v){
    v.setBounds({ x:edge, y:top, width:Math.max(1,width-edge), height: Math.max(1, y - top) });
    v.setVisible(!panel);
  }
  return size;
}
function discard(t: Tab) {
  if (t === active || !t.view) return;
  const v = t.view;
  t.frozen=t.changing=false;
  t.view = undefined;
  win.contentView.removeChildView(v);
  v.webContents.close({ waitForBeforeUnload: false });
}
function toggleFullscreen(){
  hideMenu(win);
  manualFullscreen=!win.isFullScreen();
  if(fullscreenView&&!manualFullscreen)stopVideoFullscreen(fullscreenView);
  win.setFullScreen(manualFullscreen);
}
function guarded(t:Tab){
  return !!(t.dirty||t.keep||(config.game&&t.pinned)||(!t.private&&keepSites.size&&keepSites.has(hostname(t.url))));
}
const keepSites=new Set(read<string[]>("keep-sites",[]));
let stopNearby:(()=>void)|undefined;
let mobileTabs:string[]=[];

function nearbyStatus(status:string){
  let image="";
  if(status.includes("/")){
    const qr:typeof import("qrcode-generator")=require("qrcode-generator");
    const symbol=qr(0,"M");
    symbol.addData("axeron-sync:v1:"+status,"Byte");
    symbol.make();
    image=symbol.createDataURL(6,24);
  }
  if(!closing&&!win.isDestroyed())win.webContents.send("nearby",status,mobileTabs,undefined,image);
}
function startNearby(host:string){
  stopNearby?.();
  if(active.private||panel!=="settings"||!localAddresses().includes(host)){
    nearbyStatus("error");return;
  }
  stopNearby=listen(host,()=>{
    if(active.private||panel!=="settings")throw Error("Closed");
    return {marks:bookmarks.filter(validLink),tabs:tabs.filter(t=>!t.private&&validLink(t.url)).map(t=>t.url).slice(0,500)};
  },data=>{
    const merged=core.mergeLinks(bookmarks,data.marks);
    if(merged.length>500)throw Error("Limit");
    saveCollection("bookmarks",merged);
    bookmarks=merged;mobileTabs=data.tabs;
    update();
  },status=>{
    if(!status.includes("/"))stopNearby=undefined;
    nearbyStatus(status);
  });
}
function openPanel(key:string){
  panel=key==="tasks"?"tasks":"settings";
  layout();update();win.webContents.focus();
  if(panel==="settings")win.webContents.send("category",key);
  else sendTasks();
}
function closeTasks(){
  if(panel!=="tasks")return;
  panel=null;layout();update();
  active.view?.webContents.focus();
}
let allowExit=false;
function confirmDrafts(){
  return ask(win,{title:tr("Незбережені зміни"),detail:tr("Введений текст може зникнути. Закрити все одно?"),ok:tr("Закрити")});
}
function sendTasks(){
  if(panel!=="tasks"||closing||win.isDestroyed())return;
  const samples:number[]=[], names=new Map<number,string>();
  for(const m of metrics){
    samples.push(m.pid,workingKiB.get(m.pid)??0,m.cpu.percentCPUUsage);
    names.set(m.pid,m.name||m.type);
  }
  const report=tabBudget.taskReport(samples);
  const processes=[];
  for(let i=2;i<report.length;i+=3){
    processes.push({pid:report[i],mb:report[i+1],cpu:report[i+2],name:names.get(report[i])});
  }
  const rows=tabs.filter(t=>!!t.private===!!active.private).map(t=>{
    const w=t.view?.webContents;
    return {id:t.id,title:t.title,pid:w&&!w.isDestroyed()?w.getOSProcessId():0,
      state:tr(t.dirty?"Незбережені зміни":guarded(t)?"Захищено":t===active?"Активна вкладка":
        t.frozen?"Заморожено":!w&&t.url?"Вивантажено":!w?"Внутрішня":w.isCurrentlyAudible()?"Аудіо":"Фонова"),
      unload:!t.changing&&idle(t),keep:t.keep,site:!t.private&&keepSites.has(hostname(t.url)),web:!!t.url};
  });
  win.webContents.send("tasks",{estimated,mb:report[0],cpu:report[1],processes,rows,private:!!active.private});
}
let cleaning=false;
async function clearBrowsing(x:{hours:number,keys:string[]}){
  if(cleaning||panel!=="settings"||!x||![0,1,24,168].includes(x.hours)||!Array.isArray(x.keys)||!x.keys.length)return;
  const labels:Record<string,string>={history:"Історія",recent:"Нещодавно закриті",downloads:"Історія завантажень",
    cookies:"Cookies",cache:"Кеш",storage:"Дані сайтів",rules:"Правила спливних вікон"};
  if(!x.keys.every(k=>typeof k==="string"&&Object.hasOwn(labels,k)))return;
  const has=(k:string)=>x.keys.includes(k);
  cleaning=true;
  try{
    const detail=x.keys.map(k=>tr(labels[k])+(k==="history"&&x.hours?" ("+x.hours+" "+tr("год")+")":"")).join(" · ");
    if(!await ask(win,{title:tr("Очистити дані"),detail,ok:tr("Видалити")}))return;
    const s=session.fromPartition(partition);
    if(has("history")){
      const cutoff=Date.now()-x.hours*3600000;
      library.history(x.hours?library.visits.filter(v=>v.time<cutoff):[]);
      historySent=-1;
    }
    if(has("recent"))recent.length=0;
    if(has("downloads"))downloads.clearRegular();
    if(has("rules"))siteWindows.clearRegular();
    const dataTypes:NonNullable<Electron.ClearDataOptions["dataTypes"]>=[];
    if(has("cookies"))dataTypes.push("cookies");
    if(has("cache"))dataTypes.push("cache");
    if(has("storage"))dataTypes.push("fileSystems","indexedDB","localStorage","serviceWorkers","webSQL","backgroundFetch");
    if(dataTypes.length)await s.clearData({dataTypes});
    if(has("storage"))await s.clearStorageData({storages:["cachestorage"]});
    update(tr("Дані очищено"));
  }catch{update(tr("Не всі дані вдалося очистити"))}
  finally{cleaning=false}
}

function keys(w: WebContents) {
  w.on("before-input-event", (e, k) => {
    if(k.type==="keyDown"&&k.key==="F11"){e.preventDefault();if(!k.isAutoRepeat)toggleFullscreen();return}
    if(k.type!=="keyDown"||k.alt||k.meta||k.isComposing)return;
    if(panel==="tasks"&&k.key==="Escape"&&!k.shift&&!k.control){
      e.preventDefault();closeTasks();return
    }
    if(k.shift&&((!k.control&&k.key==="Escape")||(k.control&&k.key==="Delete"))){
      e.preventDefault();if(!k.isAutoRepeat)openPanel(k.control?"cleanup":"tasks");return
    }
    if(k.type==="keyDown"&&(k.key==="F12"||(k.control&&k.shift&&physical(k)==="i"))){
      e.preventDefault();if(!k.isAutoRepeat)devTools();return;
    }
    if(k.type==="keyDown"&&win.isFullScreen()&&((k.key==="Escape"&&!fullscreenView)||k.control&&physical(k)==="l"))win.setFullScreen(false);
    if (k.type !== "keyDown" || !k.control) return;
    const key = physical(k);
    if(k.shift&&!["t","n","tab"].includes(key))return;
    if(k.isAutoRepeat&&["w","t","n","r"].includes(key)){e.preventDefault();return}
    if(k.shift&&key==="t"){e.preventDefault();if(!k.isAutoRepeat)reopenTab();return}
    if(k.shift&&key==="n"){e.preventDefault();add("",false,true);return}
    if(key==="j"){e.preventDefault();internal("downloads");return}
    if (!["l", "t", "w", "r", "tab","d","h"].includes(key)) return;
    if(key==="h")openHistory();
    if(key==="d"&&!k.isAutoRepeat)toggleBookmark();
    e.preventDefault();
    if (key === "l") {
      win.webContents.focus();
      update("", true);
    }
    if (key === "t") add("",false,!!active.private);
    if (key === "w") closeTab(active);
    if (key === "r") active.view?.webContents.reload();
    if (key === "tab")
      select(
        tabs[
          (tabs.indexOf(active) + (k.shift ? -1 : 1) + tabs.length) %
            tabs.length
        ],
      );
  });
}
function createPage(isPrivate=false){
  return new WebContentsView({webPreferences:{
    partition:isPrivate?privatePartition:partition,
    preload:join(__dirname,"store-button.js"),
    sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:true
  }});
}
function visit(t: Tab, url: string) {
  if (!online(url)) return;
  // Overlap connection setup with view creation only after navigation is requested.
  if(!config.game&&!t.view&&!t.private&&url.startsWith("https://")){
    try{session.fromPartition(partition).preconnect({url:new URL(url).origin,numSockets:1})}catch{}
  }
  t.history=t.downloads=false;
  t.url = url;
  if (!t.view) {
    const v=t.view=createPage(t.private);
    watchFullscreen(v);
    if(t!==active)v.setVisible(false);
    attachSite(win,v);
    const w = v.webContents;
    w.on("ipc-message",(event,channel)=>{
      if(channel!=="draft-edited"||t.view!==v||t.dirty||event.senderFrame!==w.mainFrame)return;
      t.dirty=true;reconcileFreeze();update();
    });
    w.setAudioMuted(!!t.muted);
    keys(w);
    contextFor(w,v);
    siteWindows.attach(w,!!t.private,()=>eligible(w),()=>update(),(url,bg)=>add(url,false,!!t.private,bg),smoke);
    w.on("will-navigate", (e, url) => {
      if (!online(url)) e.preventDefault();
    });
    w.on("will-redirect", (e, url) => {
      if (!online(url)) e.preventDefault();
    });
    function sync(force=false) {
      if (t.view !== v) return;
      const raw=w.getURL();
      const nextURL=online(raw)?raw:t.url;
      const title=w.getTitle()||new URL(nextURL).hostname;
      if(!force&&t.title===title&&t.url===nextURL)return;
      t.url=nextURL;t.title=title;
      update();
    }
    function record(){
      if(t.private||t.view!==v||!online(w.getURL()))return;
      try{library.record(w.getURL(),w.getTitle())}catch{update(tr("Не вдалося записати історію"))}
    }
    w.on("did-navigate",()=>{if(t.view===v){t.dirty=false;t.favicon=undefined}sync(true);record()});
    w.on("page-favicon-updated",(_,urls)=>{
      if(t.private||t.view!==v)return;
      const icon=urls.find(raw=>{
        if(raw.length>2048||!online(raw))return false;
        const icon=new URL(raw);
        return icon.protocol==="https:"&&!icon.username&&!icon.password;
      });
      if(t.favicon===icon)return;
      t.favicon=icon;
      update();
    });
    function showStoreButton(){
      if(t.view===v&&w.getURL().startsWith(storeHome))
        w.send("store-button",listing(w.getURL())||"",tr("Встановити"));
    }
    w.on("did-navigate-in-page",(_,__,main)=>{if(main){sync(true);record();showStoreButton()}});
    w.on("dom-ready",()=>{
      if(!t.private)void applySiteFont(w);
      showStoreButton();
      if(shield&&online(w.getURL())&&!exempt(w.getURL(),t.private)){
        const css=baseCSS+(config.level>=2?cosmetics(w.getURL()):"");
        if(css)void w.insertCSS(css,{cssOrigin:"user"}).catch(()=>{});
      }
    });
    w.on("did-finish-load",()=>{
      if(t.view===v&&!t.private&&library.latest?.url===w.getURL()&&w.getTitle()!==library.latest.title)record();
    });
    w.on("page-title-updated", () => setImmediate(sync));
    w.on("render-process-gone", () => {
      if (t.view === v) update(tr("Процес вкладки завершено. Натисніть Ctrl+R."));
    });
    w.on("destroyed", () => {
      if (t.view === v) {
        t.view = undefined;
        update();
      }
    });
  }
  layout();
  void t.view.webContents.loadURL(url).catch((e) => {
    if (t === active && e.code !== "ERR_ABORTED")
      update(tr("Не вдалося завантажити сторінку"));
  });
  update();
}
function select(t: Tab) {
  hideMenu(win);
  if (active&&active!==t) {
    stopVideoFullscreen(fullscreenView);
    active.last = Date.now();
    active.view?.setVisible(false);
  }
  active = t;
  if(t.frozen)void lifecycle(t,false);
  panel=null;
  const opening=t.url&&!t.view;
  if(opening)visit(t,t.url);
  else layout();
  if (t.view) t.view.webContents.focus();
  else win.webContents.focus();
  if(!opening)update();
}
function openHistory(){
  const tab=tabs.find(t=>t.history);
  historySent=-1;
  if(tab)select(tab);else add("",true)
}
let configureSession:(s:Electron.Session,incognito:boolean)=>void;
function internal(key:"downloads"){
  const prev=tabs.find(t=>t[key]);
  if(prev){select(prev);return}
  const tab={id:++seq,url:"",title:tr("Завантаження"),last:Date.now(),[key]:true};
  tabs.push(tab);select(tab)
}
function add(url = "",history=false,incognito=false,background=false) {
  if(incognito&&!privatePartition){
    const name=privatePartition="private-"+randomUUID();
    const s=session.fromPartition(name,{cache:false});
    configureSession(s,true);
  }
  const t = {
    history,private:incognito,
    id: ++seq,
    url,
    title: incognito&&!url?tr("Інкогніто"):history?tr("Історія"):url ? new URL(url).hostname : tr("Нова вкладка"),
    last: Date.now(),
  };
  tabs.push(t);
  if(background&&online(url))visit(t,url);
  else select(t);
}
type SavedTab=Pick<Tab,"url"|"title"|"history"|"downloads"|"muted"|"pinned"|"private">;
const recent:{tab:SavedTab,index:number}[]=[];
function describe({url,title,history,downloads,muted,pinned,private:incognito}:Tab):SavedTab{
  return {url,title,history,downloads,muted,pinned,private:incognito};
}
function pinCount(){return tabs.filter(tab=>tab.pinned).length}
function insertTab(tab:SavedTab,index:number){
  const entry={...tab,id:++seq,last:Date.now()};
  const boundary=pinCount();
  tabs.splice(tab.pinned?Math.min(index,boundary):Math.max(index,boundary),0,entry);
  if(entry.history)historySent=-1;
  select(entry);
}
function reopenTab(){
  const last=recent.pop();
  if(last)insertTab(last.tab,last.index);
}
function togglePin(t:Tab){
  tabs.splice(tabs.indexOf(t),1);
  t.pinned=!t.pinned;
  tabs.splice(pinCount(),0,t);
  update();
}
function toggleMute(t:Tab){
  t.muted=!t.muted;
  t.view?.webContents.setAudioMuted(t.muted);
  update();
}
function menuForTab(t:Tab,x:number){
  const others=()=>tabs.filter(other=>other!==t&&!other.pinned&&!!other.private===!!t.private);
  const valid=(fn:()=>void)=>()=>{if(tabs.includes(t))fn()};
  const side=config.sites.includes(t.url);
  tabMenu(win,x,prefs,[
    ...(t.url?[{key:"protect",text:t.keep?"Зняти захист вкладки":"Не вивантажувати вкладку",run:valid(()=>{t.keep=!t.keep;reconcileFreeze();update()})}]:[]),
    ...(t.url&&!t.private?[{key:"protectSite",text:keepSites.has(hostname(t.url))?"Зняти захист сайту":"Не вивантажувати сайт",run:valid(()=>{
      const host=hostname(t.url);if(!host)return;
      const next=new Set(keepSites);
      if(next.has(host))next.delete(host);else next.add(host);
      try{save("keep-sites",[...next]);keepSites.clear();for(const h of next)keepSites.add(h);reconcileFreeze();update()}
      catch{update(tr("Не вдалося зберегти"))}
    })}]:[]),
    {key:"duplicate",text:"Дублювати вкладку",run:valid(()=>insertTab({...describe(t),pinned:false},tabs.indexOf(t)+1))},
    {key:"pinTab",text:t.pinned?"Відкріпити вкладку":"Закріпити вкладку",run:valid(()=>togglePin(t))},
    {key:t.muted?"sound":"mute",text:t.muted?"Увімкнути звук":"Вимкнути звук",run:valid(()=>toggleMute(t))},
    ...(t.url&&!t.private?[{key:"sidebar",text:side?"Відкріпити з бічної панелі":"Закріпити на панелі",run:valid(()=>{
      try{pinSite(t.url,side);update()}catch{update(tr("Не вдалося зберегти"))}
    })}]:[]),
    null,
    {key:"closeTab",text:"Закрити вкладку",hot:t===active?"Ctrl + W":"",run:valid(()=>closeTab(t))},
    {key:"others",text:"Закрити інші вкладки",enabled:others().length>0,run:valid(()=>{
      select(t);
      const group=others().reverse();
      const close=()=>{for(const tab of group)closeTab(tab,true,true);update()};
      if(group.some(t=>t.dirty))void confirmDrafts().then(ok=>{if(ok)close()});else close();
    })},
    null,
    {key:"restoreTab",text:"Відновити закриту вкладку",hot:"Ctrl + Shift + T",enabled:!!recent.length,run:reopenTab}
  ]);
}
function pinSite(raw:string,remove:boolean){
  const url=bookmarkURL(raw);
  const sites=config.sites.filter(s=>s!==url);
  if(!remove)sites.push(url);
  save("privacy",{...config,sites});config.sites=sites;
  if(remove&&dock?.site===url){closeDock();layout()}
}
function closeTab(t: Tab,batch=false,confirmed=false) {
  if(t.dirty&&!confirmed){
    void confirmDrafts().then(ok=>{if(ok&&!closing)closeTab(t,batch,true)});
    return;
  }
  const i = tabs.indexOf(t);
  if(i<0)return;
  if(!t.private){
    recent.push({tab:describe(t),index:i});
    if(recent.length>30)recent.shift();
  }
  tabs.splice(i, 1);
  if (t === active) {
    if (tabs.length) select(tabs[Math.min(i, tabs.length - 1)]);
    else add();
  }
  discard(t);
  if(!t.private&&!dock&&!tabs.some(tab=>tab.view)){
    scheduleIdleCleanup(session.fromPartition(partition),()=>!win.isDestroyed()&&!dock&&!tabs.some(tab=>tab.view)&&!downloads.jobs.size);
  }
  if(t.private&&!tabs.some(a=>a.private)){
    const retired=session.fromPartition(privatePartition);
    privateExceptions.clear();
    siteWindows.clearPrivate();
    privatePartition="";privateBlocked=0;
    downloads.forgetPrivate();
    void retired.clearStorageData().catch(()=>{});
    void retired.clearCache().catch(()=>{});
    if(!downloads.jobs.size)void retired.closeAllConnections().catch(()=>{})
  }
  if(!batch)update();
}
let phase = 0,
  next = 0;
function gameMode(enabled:boolean){
  if(enabled===config.game)return;
  config.game=enabled;
  phase=next=0;
  if(enabled){
    analytics.stop();
    if(!active.history)library.releaseHistory();
    if(!dock&&!tabs.some(t=>t.view))releaseRules();
  }else{
    reportUsage();
    if(app.isPackaged&&!smoke&&!stress&&!startupProbe&&privacy.choices.updates&&updatePolicy.mode==="threeDays"&&updatePolicy.due())void checkRelease();
  }
  reconcileFreeze();
  // Re-evaluate existing idle tabs without waiting for the next periodic sample.
  if(enabled)setImmediate(()=>{if(!closing&&!win.isDestroyed()&&config.game)tick()});
}
function gameTarget(){return core.gameTarget(prefs.enabled,prefs.limit)}
function idle(t:Tab){
  const w=t.view?.webContents;
  return t!==active&&!guarded(t)&&!!w&&!w.isDestroyed()&&!siteWindows.busy(w)&&!mediaUsers.has(w)&&!w.isCurrentlyAudible()&&!w.isLoading()&&!w.isDevToolsOpened()&&!downloads.busy(w.id);
}
function policy(t:Tab,now:number){
  return core.lifecyclePolicy(now-t.last,config.freeze,config.game,eco(),config.minutes)
}
function shouldFreeze(t:Tab,now=Date.now()){
  return policy(t,now)>0&&idle(t)
}
function reconcileFreeze(){
  for(const t of tabs)if(t.frozen&&!shouldFreeze(t))void lifecycle(t,false);
}
async function lifecycle(t:Tab,freeze:boolean){
  const v=t.view;
  if(!v||t.changing||!!t.frozen===freeze)return;
  const w=v.webContents,d=w.debugger;
  if(freeze&&(!idle(t)||d.isAttached()))return;
  t.changing=true;
  try{
    if(!d.isAttached())d.attach();
    await d.sendCommand("Page.setWebLifecycleState",{state:freeze?"frozen":"active"});
    if(t.view===v)t.frozen=freeze;
  }catch{
    if(!freeze&&t.view===v)t.frozen=false;
  }finally{
    if(!freeze||!t.frozen){try{d.detach()}catch{}}
    if(t.view===v){
      t.changing=false;
      if(t.frozen&&!shouldFreeze(t))void lifecycle(t,false);
      update()
    }
  }
}
const tabBudget=new core.TabBudget();
function enforceTabLimit(memory:typeof tabBudget,now:number){
  const rows:number[]=[];
  for(const t of tabs){
    const w=t.view?.webContents;
    if(!w||w.isDestroyed())continue;
    const pid=w.getOSProcessId();
    if(pid<=0)continue;
    const eligible=config.tabLimitOn&&!t.changing&&idle(t);
    rows.push(w.id,pid,0,Number(eligible));
  }
  const id=memory.sampleMeasured(rows,dock?.view.webContents.getOSProcessId()??0,config.tabLimitOn?config.tabLimit:0,now);
  if(!id)return false;
  const victim=tabs.find(t=>t.view?.webContents.id===id);
  if(!victim||!idle(victim))return false;
  discard(victim);
  return true;
}
let noSitesSince=0,nextFilterCheck=0;
function maintainFilters(now:number){
  if(!dock&&!tabs.some(t=>t.view)){
    noSitesSince||=now;
    if(now-noSitesSince>=(config.game?2000:15000))releaseRules();
    return;
  }
  noSitesSince=0;
  if(config.game||smoke||stress||!privacy.choices.filters||!shield||filterState.busy||now<nextFilterCheck)return;
  if(now-filterState.checked>=86400000){
    nextFilterCheck=now+3600000;
    void refreshFilters();
  }
}
let metrics:Electron.ProcessMetric[]=[];
let residentMB=0,estimated=false,commitKnown=false;
const workingKiB=new Map<number,number>();
function tick() {
  const pairs:number[]=[];
  metrics=app.getAppMetrics();
  const resident=core.privateWorkingSets(metrics.map(m=>m.pid));
  workingKiB.clear();estimated=false;
  let fallbackKiB=0;
  metrics.forEach(({pid,memory},i)=>{
    if(workingKiB.has(pid))return;
    const fallback=memory.privateBytes??memory.workingSetSize;
    if(!(resident[i]>=0))estimated=true;
    const kib=resident[i]>=0?resident[i]:fallback;
    workingKiB.set(pid,kib);
    pairs.push(pid,kib);fallbackKiB+=fallback;
  });
  residentMB=tabBudget.measure(pairs);
  electronMB=Math.round(fallbackKiB/1024);
  let commit:number|null|undefined;
  try {commit=applyLimit?.commit()}catch{}
  commitKnown=commit!=null;
  used=commit??electronMB;
  const now = Date.now();
  const states:number[]=[];
  for(const t of tabs)states.push(t.last,(t!==active&&t.view?1:0)|(t.frozen?2:0)|(t.changing?4:0));
  const plan=core.tabActions(states,now,config.freeze,config.game,eco(),config.minutes);
  for(let i=0;i<plan.length;i+=2){
    const t=tabs[plan[i]],action=plan[i+1];
    if(!action||!idle(t)){if(t.frozen)void lifecycle(t,false);continue}
    if(action===2)discard(t);
    else if(!t.frozen)void lifecycle(t,true);
  }
  let notice=enforceTabLimit(tabBudget,now)?tr("Фонову вкладку вивантажено через ліміт ОЗП"):"";
  const pressure=core.pressure(used,prefs.enabled,prefs.limit,config.game,phase===1,now>=next);
  if(pressure===-1){phase=next=0}
  else if(pressure>0){
    if(pressure===1){
      phase = 1;
      next = now + 1500;
      // Disk cache is useful on revisits. Collect only idle renderers.
      for (const t of tabs) {
        if(!idle(t)||t.changing)continue;
        const d = t.view?.webContents.debugger;
        if (!d || d.isAttached()) continue;
        try {
          d.attach();
          void d
            .sendCommand("HeapProfiler.collectGarbage")
            .catch(() => {})
            .finally(() => {
              try {
                d.detach();
              } catch {}
            });
        } catch {}
      }
      notice = config.game?tr("Ігровий режим"):used >= prefs.limit
        ? tr("Досягнуто ліміт ОЗП — оптимізовано пам’ять")
        : tr("Наближення до ліміту ОЗП");
    } else {
      const candidates:number[]=[];
      for(const t of tabs)if(!t.changing&&idle(t))candidates.push(t.id,t.view!.webContents.getOSProcessId(),t.last);
      const target=tabBudget.reclaimTarget(candidates);
      const victim=target?tabs.find(t=>t.id===target):undefined;
      if (victim) {
        discard(victim);
          next = now + 1000;
      } else {
        next = now + 30000;
        phase = 0;
      }
    }
  }
  if(notice||!win.isMinimized())update(notice);
}
app.whenReady().then(async () => {
  if(!primary)return;
  initLanguage();
  initVault();
  win=new BrowserWindow({title:"Axeron Browser",width:1220,height:800,minWidth:720,minHeight:500,
    titleBarStyle:"hidden",titleBarOverlay:{color:"#202023",symbolColor:"#efeff0",height:36},
    backgroundColor:prefs.theme==="light"?"#ffffff":"#0b0b0d",icon:join(__dirname,"../icon.ico"),show:false,
    webPreferences:{preload:join(__dirname,"preload.js"),backgroundThrottling:!smoke,sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.removeMenu();
  if(app.isPackaged&&!smoke&&!stress&&!startupProbe){
    try{
      if(!privacy.load()){
        const choices=await privacyWindow();
        if(!choices){app.quit();return}
        privacy.initialize(choices);
      }
    }catch{
      dialog.showErrorBox("Axeron Browser","Could not load or save privacy settings. Check write access to %APPDATA% and run setup again.");
      app.quit();return;
    }
  }
  analytics=new Analytics(profiles.root,app.getPath("userData"),app.getVersion(),fetch,privacy.revision);
  if(privacy.choices.updates&&app.isPackaged&&process.platform==="win32"&&!smoke&&!stress&&!startupProbe&&
     release.status!=="failed"&&updatePolicy.due()){
    try{
      release=await startupUpdate(updatePolicy,profiles.root,()=>applyLimit?.(0));
      if(release.status==="installing"){app.quit();return}
    }catch{release={status:"failed"}}
    configure();
  }
  if(!smoke&&!stress){
    if(!startupProbe&&!existsSync(profiles.file)){
      const accepted=await ask(win,{welcome:true,title:tr("Вітаємо в Axeron Browser"),ok:tr("Почати"),
        detail:[tr("Закріплюйте сайти поруч із вкладкою в бічній панелі."),tr("Керуйте пам’яттю та ігровим режимом у розділі «Продуктивність»."),tr("Захист від реклами вже працює. Статистика використання добровільна."),tr("Далі створіть пароль або PIN для входу у свій профіль.")].join("\n")});
      if(!accepted){app.quit();return}
    }
    const auth=profiles.unlock(win,restart);
    if(startupProbe&&process.argv.includes("--bx-startup-check")){
      const prompt=BrowserWindow.getAllWindows().find(w=>w!==win)!;
      await new Promise(r=>setTimeout(r,700));
      const visible=prompt.isVisible()&&!prompt.getParentWindow();
      writeFileSync(join(app.getPath("userData"),"first-open.txt"),String(visible));
      setTimeout(()=>{if(!prompt.isDestroyed())prompt.destroy()},45000)
    }
    if(!await auth){app.quit();return}
    if(privacy.choices.ask&&!startupProbe&&app.isPackaged&&!analytics.decided){
      const answer=await ask(win,{title:tr("Допомогти покращити Axeron?"),
        detail:tr("Раз на 10 хвилин надсилати через Cloudflare випадковий ID встановлення та версію для підрахунку активних копій. Без історії та адрес сайтів. Дані зберігаються 30 днів. Можна вимкнути в розділі «Приватність»."),
        ok:tr("Дозволити")});
      analytics.choose(answer==="ok");
    }
  }
  if(!smoke){
    win.show();win.focus();
    // Only a profile that may need extension startup has a separate splash navigation.
    if(existsSync(join(app.getPath("userData"),"extensions.json")))
      await win.loadFile(join(__dirname,"../ui/start.html"));
  }
  const pages = session.fromPartition(partition);
  library=new Library(pages);
  library.onHistoryError=()=>update(tr("Не вдалося записати історію"));
  pages.setPermissionRequestHandler((_, __, cb) => cb(false));
  pages.setPermissionCheckHandler(() => false);
  configureSession=(s,incognito)=>{
    const check=sessionFilter();
    // Chromium still requires a user gesture and the frame's fullscreen policy.
    const canExpand=(w:WebContents|null)=>!!w&&eligible(w)&&!pendingMedia&&online(w.getURL())&&
      (w===active.view?.webContents?active.view.getVisible():!!dock?.view.getVisible());
    s.setPermissionRequestHandler((w,p,cb,d)=>p==="media"?askMedia(w,d,cb):cb(p==="fullscreen"&&canExpand(w)));
    s.setPermissionCheckHandler((w,p)=>p==="fullscreen"&&canExpand(w));
    s.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(d,cb)=>{
      if(!shield||d.resourceType==="mainFrame"){
        cb({cancel:false});
        if(shield&&config.level>=2&&!exempt(d.url,incognito))prepareRules();
        return;
      }
      let cancel=false;
      const source=d.webContents?.getURL()||d.referrer||"";
      if(exempt(source,incognito)){cb({cancel:false});return}
      try{cancel=incognito?filter(d.url,d.resourceType,source,config.level,d.method):check(d.url,d.resourceType,source,config.level,d.method)}
      catch{cancel=shield&&blockedBy(d.url,d.resourceType,"",config.level)}
      if(cancel){if(incognito)privateBlocked++;else{blocked++;total++}}
      cb({cancel});
    });
    downloads.watch(s,incognito,w=>dock?.view.webContents===w||tabs.some(t=>t.view?.webContents===w),()=>update(tr("Завантаження")+" · Ctrl+J"),smoke,
      (path,site,w)=>{if(w===active.view?.webContents)offerInstall(()=>library.fromFile(win,path,site))})
  };
  configureSession(pages,false);
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("did-finish-load",()=>{sentTabs=[];sentMarks=undefined;historySent=-1});
  keys(win.webContents);
  initMenu(win);
  contextFor(win.webContents);
  win.on("resize",()=>layout());
  win.on("enter-full-screen",()=>layout());
  win.on("leave-full-screen",()=>{manualFullscreen=false;layout()});
  win.on("close", event => {
    if(!allowExit&&tabs.some(t=>t.dirty)){
      event.preventDefault();
      void confirmDrafts().then(ok=>{
        if(ok&&!win.isDestroyed()){allowExit=true;win.close()}
      });
      return;
    }
    closing=true; stopNearby?.(); analytics.stop(); if(active)flush();
    pendingMedia?.done(false);
    try{library.flushHistory()}catch{}
    closeDock();
    for (const t of tabs) {
      const v = t.view;
      t.view = undefined;
      if (v && !v.webContents.isDestroyed()) {
        win.contentView.removeChildView(v);
        v.webContents.close({waitForBeforeUnload:false});
      }
    }
  });
  ipcMain.on("action", (e, a, x) => {
    if (
      closing || win.isDestroyed() || e.sender.isDestroyed() ||
      e.sender !== win.webContents ||
      e.senderFrame !== win.webContents.mainFrame
    )
      return;
    if(a==="siteFont"||a==="pageTextSize"){
      const configure=a==="siteFont"?configureFont:configureTextSize;
      void configure(x,()=>{
        for(const tab of tabs)if(!tab.private&&tab.view)void applySiteFont(tab.view.webContents);
        if(dock&&!dock.incognito)void applySiteFont(dock.view.webContents);
      });
      return;
    }
    if(!active)return;
    const t = tabs.find((t) => t.id === x);
    const w = active.view?.webContents;
    switch (a) {
      case "defaultBrowser":void chooseDefault();return;
      case "navigationIntent":
        if(shield&&config.level>=2&&!active.view){
          noSitesSince=Date.now();
          prepareRules();
        }
        return;
      case "resizeDock":{
        if(!dock||panel||!Number.isFinite(x?.width))return;
        const size=layout(x.width);
        if(x.commit){
          config.dockWidth=x.width===0?undefined:size;
          try{save("privacy",config)}catch{update(tr("Не вдалося зберегти"))}
        }
        return;
      }
      case "siteMenu":{
        if(pendingMedia||!config.sites.includes(x?.url)||!Number.isFinite(x.x)||!Number.isFinite(x.y))return;
        const url=x.url;
        tabMenu(win,x.x,prefs,[
          {key:"open",text:"Відкрити у вкладці",run:()=>add(url,false,!!active.private)},
          {key:"sidebar",text:"Відкріпити з бічної панелі",run:()=>{
            try{pinSite(url,true);update()}catch{update(tr("Не вдалося зберегти"))}
          }}
        ],x.y);
        return;
      }
      case "tabMenu":{
        const target=tabs.find(tab=>tab.id===x?.id);
        if(target&&Number.isFinite(x.x)&&!pendingMedia)menuForTab(target,x.x);
        return;
      }
      case "tabMove":{
        const i=tabs.findIndex(tab=>tab.id===x?.from),j=tabs.findIndex(tab=>tab.id===x?.to);
        if(i<0||j<0||i===j||!!tabs[i].pinned!==!!tabs[j].pinned)return;
        tabs.splice(j,0,tabs.splice(i,1)[0]);break;
      }
      case "mediaAnswer":
        if(pendingMedia&&x?.id===pendingMedia.info.id)pendingMedia.done(x.allow===true);
        return;
      case "incognito":add("",false,true);return;
      case "appMenu":appMenu();return;
      case "tor":void openTor(win);return;
      case "game":
        gameMode(!config.game);
        try{save("privacy",config)}catch{update(tr("Не вдалося зберегти"));return}
        break;
      case "downloads":internal(a);return;
      case "hover":hovering=!!x;layout();break;
      case "popupRule":
        if(x?.incognito!==!!active.private)return;
        try{siteWindows.set(x.origin,x.mode,!!active.private,active.view?.webContents,dock?.view.webContents)}
        catch{update(tr("Не вдалося зберегти"));return}
        update();return;
      case "checkRelease":void checkRelease();return;
      case "network":
        if(["updates","filters","icons"].includes(x?.key)&&typeof x.value==="boolean"){
          try{
            const choices={...privacy.choices,[x.key]:x.value};
            if(smoke||stress||startupProbe||!app.isPackaged)privacy.choices=choices;
            else privacy.save(choices);
            update();
          }catch{update(tr("Не вдалося зберегти"))}
        }
        return;
      case "usage":
        if(typeof x==="boolean"&&!active.private){
          const saved=analytics.choose(x);
          reportUsage();
          update(saved?"":tr("Не вдалося зберегти"));
        }
        return;
      case "updateMode":
        if(x==="launch"||x==="threeDays"){
          update(updatePolicy.save({mode:x})?"":tr("Не вдалося зберегти"));
        }
        return;
      case "restartUpdate":void restartUpdate();return;
      case "contact":
        if(x==="ideas"||x==="bugs")add("https://github.com/xolzp/Axeron-OSS/"+(x==="ideas"?"discussions":"issues/new"),false,!!active.private);
        if(x==="releases")add(releases,false,!!active.private);
        if(x==="mono")add("https://send.monobank.ua/jar/ABHBPZzEXz",false,!!active.private);
        if(x==="github")add("https://github.com/xolzp/Axeron-OSS",false,!!active.private);
        if(x==="license"||x==="privacy")add("https://github.com/xolzp/Axeron-OSS/blob/main/"+(x==="license"?"LICENSE":"PRIVACY.md"),false,!!active.private);
        if(x==="mail")void shell.openExternal("mailto:axeron.support@gmail.com").catch(()=>update("axeron.support@gmail.com"));
        if(x==="tg"||x==="x")add(x==="tg"?"https://t.me/Axeron_TG":"https://x.com/Axeron_Browser",false,!!active.private);
        return;
      case "options":
        if(Number.isInteger(x.scale)&&x.scale>=85&&x.scale<=125){
          config.scale=x.scale;applyScale();
        }
        if(typeof x.freeze==="boolean")config.freeze=x.freeze;
        if(typeof x.tabLimitOn==="boolean")config.tabLimitOn=x.tabLimitOn;
        if(Number.isInteger(x.tabLimit)&&x.tabLimit>=256&&x.tabLimit<=4096&&x.tabLimit%128===0)config.tabLimit=x.tabLimit;
        if(Number.isInteger(x.minutes)&&x.minutes>=1&&x.minutes<=180)config.minutes=x.minutes;
        if(typeof x.eco==="boolean")config.eco=x.eco;
        if(typeof x.autoEco==="boolean")config.autoEco=x.autoEco;
        if(Number.isInteger(x.threshold)&&x.threshold>=1&&x.threshold<=100)config.threshold=x.threshold;
        if(typeof x.minimal==="boolean")config.minimal=x.minimal;
        if(typeof x.game==="boolean"){
          gameMode(x.game);
        }
        reconcileFreeze();
        if(Array.isArray(x.hidden))config.hidden=x.hidden.filter((k:unknown)=>typeof k==="string").slice(0,40);
        if(["on","off","auto"].includes(x.rail))config.rail=x.rail;
        if([1,2,3,4].includes(x.level))config.level=x.level;
        if(typeof x.restore==="boolean")config.restore=x.restore;
        hovering=false;
        try{save("privacy",config);flush()}catch{update(tr("Не вдалося зберегти"));return}
        layout();break;
      case "sitePin":{
        try{
          pinSite(x.url,x.remove);
        }catch{update(tr("Введіть адресу HTTP або HTTPS без логіна та пароля"));return}
        break;
      }
      case "siteMove":{
        const sites=config.sites.slice();
        const i=sites.indexOf(x.from),j=sites.indexOf(x.to);
        if(i<0||j<0||i===j)return;
        sites.splice(j,0,sites.splice(i,1)[0]);
        try{save("privacy",{...config,sites});config.sites=sites}
        catch{update(tr("Не вдалося зберегти порядок"));return}
        break;
      }
      case "siteOpen":{
        if(!config.sites.includes(x))return;
        openDock(x);break;
      }
      case "dockClose":closeDock();layout();break;
      case "dockReload":dock?.view.webContents.reload();return;
      case "dockBack":dock?.view.webContents.navigationHistory.goBack();return;
      case "dockTab":{
        if(!dock)return;
        const {url,incognito}=dock;
        closeDock();add(url,false,incognito);return;
      }
      case "tasks":if(panel==="tasks")closeTasks();else openPanel("tasks");return;
      case "closeTasks":closeTasks();return;
      case "nearbyInfo":
        if(panel==="settings")win.webContents.send("nearby","idle",active.private?[]:mobileTabs,active.private?[]:localAddresses());
        return;
      case "nearbyStart":startNearby(x);return;
      case "nearbyStop":stopNearby?.();return;
      case "nearbyClear":mobileTabs=[];stopNearby?.();nearbyStatus("idle");return;
      case "nearbyOpen":if(!active.private&&mobileTabs.includes(x))add(x);return;
      case "taskReport":sendTasks();return;
      case "taskUnload":
        if(panel==="tasks"&&t&&!!t.private===!!active.private&&!t.changing&&idle(t)){discard(t);update()}
        sendTasks();return;
      case "clearBrowsing":void clearBrowsing(x);return;
      case "transfer":downloads.command(x.action,x.id);break;
      case "clearHistory":
        void ask(win,{title:tr("Очистити історію"),detail:tr("Видалити історію та список закритих вкладок?"),ok:tr("Видалити")}).then(reply=>{if(reply){library.history([]);recent.length=0;update()}}).catch(()=>update(tr("Не вдалося зберегти")));return;
      case "language":
        try{changeLanguage(x)}catch{update(tr("Не вдалося зберегти мову"));return}
        for(const tab of tabs)if(!tab.url)tab.title=tr(tab.private?"Інкогніто":tab.downloads?"Завантаження":tab.history?"Історія":"Нова вкладка");
        historySent=-1;
        win.webContents.once("did-finish-load",()=>{applyScale();layout();update()});
        win.webContents.reload();
        return;
      case "expand":expanded=!expanded;layout();break;
      case "vault":
        void openVault(win,x).catch(()=>update(tr("Сховище недоступне")));return;
      case "refreshFilters":void refreshFilters().then(()=>update());break;
      case "siteShield":
      case "restoreShield":{
        const restore=a==="restoreShield";
        const host=restore?x:hostname(w?.getURL()||"");
        if(!host||(restore?!exceptions.has(host):!shield||host!==x))return;
        const list=!restore&&active.private?privateExceptions:exceptions;
        const off=!restore&&!list.has(host);
        try{
          if(list===exceptions)save("shield-sites",off?[...list,host]:[...list].filter(h=>h!==host));
          if(off)list.add(host);else list.delete(host);
          if(host===hostname(active.url)&&(!restore||!active.private))w?.reload();
          if(dock&&hostname(dock.url)===host&&(!restore||!dock.incognito))dock.view.webContents.reload();
        }catch{update(tr("Не вдалося зберегти"));return}
        break;
      }
      case "shield":
        try{writeFileSync(shieldFile,JSON.stringify(!shield));shield=!shield;update(tr("Оновіть сторінки для застосування змін"))}
        catch{update(tr("Помилка Axeron Shield"))}return;
      case "openSettings":case "addSite":
        panel="settings";layout();break;
      case "profiles":
        panel="settings";layout();update();win.webContents.send("profiles");return;
      case "createProfile":case "deleteProfile":case "switchProfile":case "changeProfilePassword":
        void profileAction(a,x).catch(err=>update(err.message));return;
      case "devtools":devTools();return;
      case "extensions":extensionMenu(x);return;
      case "pin":pinAction(x);return;
      case "action":void openAction(x.id,x.right);return;
      case "store":add(storeHome);return;
      case "getExtension":{
        storeRequest(w,x);
        return;
      }
      case "history":openHistory();return;
      case "moveMark":{
        const i=bookmarks.indexOf(x.from),j=bookmarks.indexOf(x.to);
        if(i<0||j<0||i===j)return;
        const next=bookmarks.slice();
        next.splice(j,0,next.splice(i,1)[0]);
        try{saveCollection("bookmarks",next);bookmarks=next}
        catch{update(tr("Не вдалося зберегти порядок"));return}
        break;
      }
      case "install":
        void library.install(win).then(()=>update()).catch(()=>update(tr("Не вдалося додати розширення. Перевірте папку та manifest.json")));
        return;
      case "removeAddon":
      case "engine":
      case "forget":
        try{
          if(a==="engine")library.engine(x.index,x.name,x.url);
          if(a==="removeAddon")library.remove(x);

          if(a==="forget")library.history(library.visits.filter(v=>v.time!==x.time||v.url!==x.url));
        }catch(err){update(err instanceof Error?err.message:tr("Не вдалося зберегти"));return}
        break;
      case "tabList":
        tabMenu(win,win.getContentSize()[0]*100/config.scale-155,prefs,tabs.map(tab=>({
          key:"full:"+tab.id,hot:tab===active?"✓":"",
          text:(tab.private?"◈ ":"")+(tab.title||tab.url).slice(0,80),
          run:()=>{if(tabs.includes(tab))select(tab)}
        })));
        return;
      case "new":
        add("",false,!!active.private);
        break;
      case "select":
        if (t) select(t);
        break;
      case "close":
        if (t) closeTab(t);
        break;
      case "settings":
        panel=panel==="settings"?null:"settings";
        layout();
        break;
      case "go":
        if (typeof x === "string" && x.trim()) {
          panel=null;
          visit(active, address(x));
          active.view?.webContents.focus();
          return;
        }
        break;
      case "back":
        w?.navigationHistory.goBack();
        break;
      case "forward":
        w?.navigationHistory.goForward();
        break;
      case "reload":
        if (w) w.reload();
        else if (active.url) visit(active, active.url);
        break;
      case "star":toggleBookmark();return;
      case "bookmark":saveBookmark(x.href,x.old,x.remove);return;
      case "save":
        if (x && valid(x)) {
          prefs = x;
          configure();
          phase = next = 0;
          try {
            writeFileSync(file, JSON.stringify(prefs));
          } catch {
            update(tr("Не вдалося зберегти налаштування"));
            return;
          }
        }
    }
    update();
  });
  loadFilters(app.getPath("userData"));
  await Promise.race([
    library.restore(),
    new Promise<void>(resolve=>setTimeout(resolve,7000))
  ]);
  if(win.isDestroyed())return;
  await win.loadFile(join(__dirname, "../ui/index.html"));
  applyScale();
  if(!smoke){win.show();win.focus()}
  restoreTabs();
  acceptingLinks=true;
  for(const url of waitingLinks.splice(0)){
    if(tabs.length===1&&!active.url&&!active.history&&!active.downloads)visit(active,url);
    else add(url);
  }
  setImmediate(()=>{if(!closing&&!win.isDestroyed())monitorDefault()});
  reportUsage();
  if(!smoke&&!stress){
    const periodic=setInterval(()=>{
      if(!config.game&&privacy.choices.updates&&updatePolicy.mode==="threeDays"&&updatePolicy.due())void checkRelease();
    },3600000);
    win.once("closed",()=>clearInterval(periodic));
    nextFilterCheck=Date.now()+12000;
  }
  tick();
  const saver=setInterval(flush,2500);
  win.once("closed",()=>clearInterval(saver));
  let lastSample=performance.now();
  win.on("minimize",()=>library.releaseHistory());
  win.on("restore",()=>{
    if(closing||win.isDestroyed())return;
    lastSample=performance.now();tick();
  });
  const timer = setInterval(()=>{
    if(!config.game)reportUsage();
    maintainFilters(Date.now());
    const now=performance.now();
    const hidden=win.isMinimized();
    const savingPower=eco();
    let current=used;
    if((prefs.enabled||config.game)&&(hidden||savingPower)){
      // Without live commit data keep sampling at full speed.
      try{current=applyLimit?.commit()??8192}catch{current=8192}
    }
    const delay=core.sampleDelay(hidden,savingPower,config.game,config.tabLimitOn,
      phase!==0||downloads.jobs.size>0||!!pendingMedia,current,prefs.enabled?prefs.limit:0);
    if(delay>1000&&now-lastSample<delay-50)return;
    lastSample=now;tick();
  },1000);
  const powerTimer=setInterval(()=>{power=battery()},15000);
  win.once("closed",()=>clearInterval(powerTimer));
  win.on("closed", () => clearInterval(timer));
  if(stress){
    const report = join(process.env.PORTABLE_EXECUTABLE_DIR || process.cwd(),"load-"+process.pid+".jsonl");
    const log=(obj:object)=>require("node:fs").appendFileSync(report,JSON.stringify({time:Date.now(),...obj})+"\n");
    const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
    app.on("render-process-gone",(_,w,d)=>{if(d.reason!=="clean-exit")log({gone:d.reason,id:w.id})});
    app.on("child-process-gone",(_,d)=>log({child:d.reason,type:d.type}));
    prefs.enabled=true; prefs.limit=2048; configure();
    log({main:process.pid,status,hard});
    const sample=()=>{
      const metrics=app.getAppMetrics().map(m=>[m.pid,m.type,Math.round((m.memory.privateBytes??m.memory.workingSetSize)/1024)]);
      log({job:applyLimit?.inspect(),metrics,tabs:tabs.length,live:tabs.filter(t=>t.view).length,active:active.id,blocked});
    };
    const watch=setInterval(sample,500);
    win.once("closed",()=>clearInterval(watch));
    const hosts="www.wikipedia.org www.python.org www.mozilla.org www.iana.org www.w3.org www.gnu.org www.rust-lang.org nodejs.org www.debian.org www.kernel.org www.php.net www.postgresql.org www.sqlite.org www.openstreetmap.org www.bbc.com github.com developer.mozilla.org www.microsoft.com www.youtube.com www.google.com".split(" ");
    for(const host of hosts){
      if(win.isDestroyed())return;
      const url="https://"+host+"/";
      if(active.url)add(url);else visit(active,url);
      const w=active.view!.webContents;
      w.on("did-navigate",(_,__,code)=>log({host,code}));
      w.on("did-fail-load",(_,err,desc,__,main)=>{if(main)log({host,err,desc})});
      w.on("did-finish-load",()=>log({host,title:w.getTitle().slice(0,80)}));
      await sleep(2300);
    }
    await sleep(20000);
    if(!win.isDestroyed() && applyLimit && hard===2048){
      const before=applyLimit.inspect().commit;
      if(before && before>400 && before<2048){
        const request=2048-before+256;
        const probe=applyLimit.allocate(request);
        probe.release();
        log({before,request,winError:probe.error});
        const extra=Math.max(0,1720-before);
        if(extra){
          const pressure=applyLimit.allocate(extra);
          try{log({extra,error:pressure.error});await sleep(5000)}
          finally{pressure.release()}
        }
        await sleep(3000);
      }
    }
    if(!win.isDestroyed()){sample();log({done:true});win.close()}
  }
  if (smoke) {
    try {
      await win.webContents.executeJavaScript("window.wallReady");
      if(process.argv.includes("--bx-compare")&&/^\d{4,5}$/.test(process.env.BX_PORT||"")){
        visit(active,"http://127.0.0.1:"+process.env.BX_PORT+"/page/0");
        const guard=setTimeout(()=>app.exit(1),45000);
        active.view!.webContents.on("page-title-updated",(_,name)=>{
          if(name==="Benchmark complete"){clearTimeout(guard);win.close()}
        });
        return;
      }
      if(process.argv.includes("--bx-speed")){
        const result:number[]=[],switches:number[]=[];
        let assets=0;
        const server=createServer((req,res)=>{
          if(req.url?.startsWith("/asset")){
            assets++;
            res.writeHead(200,{"Cache-Control":"public,max-age=3600","Content-Type":"application/javascript"});
            res.end("window.n=(window.n||0)+1;");return;
          }
          res.writeHead(200,{"Cache-Control":"no-store","Content-Type":"text/html"});
          res.end("<title>Speed</title><h1>Axeron Browser</h1>"+Array.from({length:80},(_,i)=>'<script defer src="/asset'+i+'.js"></script>').join(""));
        });
        server.listen(0,"127.0.0.1");await once(server,"listening");
        const addr=server.address();if(!addr||typeof addr==="string")throw Error("Speed server");
        library.history(Array.from({length:1000},(_,i)=>({time:i,url:"https://example.org/"+i,title:"History "+i})));
        for(let i=0;i<14;i++){
          add();
          await new Promise(r=>setTimeout(r,350));
          const start=performance.now();
          visit(active,"http://127.0.0.1:"+addr.port+"/page"+i);
          const w=active.view!.webContents;
          await once(w,"did-finish-load");
          result.push(Math.round(performance.now()-start));
          if(await w.executeJavaScript("window.n")!==80)throw Error("Missing assets");
          if(tabs.length>4)closeTab(tabs[1]);
        }
        for(let i=0;i<30;i++){
          const start=performance.now();select(tabs[1+i%3]);
          await win.webContents.executeJavaScript("document.querySelector('.selected').dataset.id");
          switches.push(+(performance.now()-start).toFixed(2));
        }
        const median=(a:number[])=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
        writeFileSync(join(process.cwd(),"speed.json"),JSON.stringify({result,repeat:median(result.slice(1)),switchMs:median(switches),assets}));
        server.close();win.close();return;
      }
      const answerPrompt=async(accept:boolean)=>{
        for(let i=0;i<100;i++){
          await new Promise(r=>setTimeout(r,50));
          const prompt=BrowserWindow.getAllWindows().find(w=>w!==win&&w.webContents.getURL().endsWith("/prompt.html"));
          if(!prompt||prompt.webContents.isLoading())continue;
          if(await prompt.webContents.executeJavaScript("(()=>{if(!document.querySelector('p').textContent)return false;setTimeout(()=>document.querySelector('"+(accept?".primary":"button")+"').click(),10);return true})()"))return;
        }
        throw Error("No confirmation prompt");
      };
      const wallpaper=()=>win.webContents.executeJavaScript("document.querySelector('#home').classList.contains('photo')");
      if(process.argv.includes("--bx-alt")){
        if(siteWindows.info(false).rules.length)throw Error("Popup profile isolation");
        if(!await profiles.verify(profiles.state.current,"testNew8"))throw Error("Changed password not persisted");
        if(await wallpaper())throw Error("Wallpaper leaked to another profile");
        if(profiles.state.current==="default"||library.visits.length||library.addons.length||
          existsSync(join(app.getPath("userData"),"local-vault.json"))||
          (await pages.cookies.get({name:"bx-test-cookie"})).length||exceptions.size||!shield||prefs.theme!=="light")throw Error("Profile isolation failed");
        profiles.choose("default");
        writeFileSync(join(process.cwd(),"test-result.txt"),"OK isolated profile");
        win.close();return
      }
      if(process.argv.includes("--bx-recheck")){
        if(!siteWindows.info(false).rules.some(([key,value])=>key==="https://example.org"&&value==="allow"))throw Error("Popup rule not restored");
        if(read("vault-delay",{until:0}).until<=Date.now())throw Error("Missing vault delay after restart");
        if(!exceptions.has("127.0.0.1"))throw Error("Site exception not restored");
        if(process.argv.includes("--bx-filter-test")&&!filterState.checked)throw Error("Filter cache not restored");
        if(!config.minimal||!config.hidden.includes("history")||config.sites.length!==2||!config.sites[0].endsWith("/side-test")||config.game)throw Error("Customization persistence failed");
        if(!await wallpaper())throw Error("Wallpaper persistence failed");
        await win.webContents.executeJavaScript("document.querySelector('#customize').click();document.querySelector('#removeWall').click();document.querySelector('#saveWall').onclick()");
        if(await wallpaper())throw Error("Wallpaper reset failed");
        if(tabs.length!==2||tabs.some(t=>t.private||t.url.includes("secret-page"))||!total||downloads.rows.length!==1)throw Error("Restore failed");
        if(!tabs[0].pinned||!tabs[0].muted||!tabs[0].url.endsWith("/check-shield")||tabs[1].pinned)throw Error("Tab pin persistence");
        await new Promise(r=>setTimeout(r,500));
        if(!await win.webContents.executeJavaScript("document.documentElement.lang==='de' && document.querySelector('#language').value==='de'"))throw Error("Language not restored");
        const ok=await win.webContents.executeJavaScript(`document.querySelectorAll('.mark')[2]?.title==='https://www.youtube.com/' && document.querySelector('#engine').selectedIndex===4`);
        if(!ok||!library.visits.length||!library.addons[0]?.id||!library.addons[0].pinned||!await win.webContents.executeJavaScript("!!document.querySelector('#pins button')"))throw Error("Restart failed");
        if(!(await pages.cookies.get({name:"bx-test-cookie"})).length||!existsSync(join(app.getPath("userData"),"local-vault.json")))throw Error("Original profile missing");
        openPanel("cleanup");
        recent.push({tab:describe(active),index:0});
        const ancient={title:"past",time:1,url:"https://example.org/past"};
        library.history([...library.visits,ancient]);
        const action=clearBrowsing({hours:1,keys:["history","recent","cache","cookies","storage","rules","downloads"]});
        await answerPrompt(true);await action;
        if(recent.length||library.visits.length!==1||library.visits[0]?.time!==1||siteWindows.info(false).rules.length)throw Error("Cleanup range");
        if(downloads.rows.length||(await pages.cookies.get({name:"bx-test-cookie"})).length)throw Error("Cleanup data");
        library.remove(library.addons[0].path);
        writeFileSync(join(process.cwd(),"test-result.txt"),"OK restart: bookmarks, history, search, extension");
        win.close();return;
      }
      if (!applyLimit) throw Error(status);
      if(!await win.webContents.executeJavaScript("document.querySelector('[data-page=privacy] #usage')?.checked===false"))throw Error("Usage must default to off");
      const probeResult=await startupUpdate(updatePolicy,profiles.root,()=>{},async()=>{
        const popup=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("/updating.html"));
        if(!popup||!await popup.webContents.executeJavaScript(`document.querySelector("p").textContent && document.querySelector("button").textContent`))throw Error("Update splash");
        return Response.json({tag_name:"v"+app.getVersion(),draft:false,prerelease:false});
      });
      if(probeResult.status!=="current")throw Error("Startup check");
      const validUpdates=await win.webContents.executeJavaScript(`(()=>{
        document.querySelector("#openUpdates").click();
        const menu=document.querySelector("#updateMode");
        const ok=document.querySelector(".brand").textContent.trim()==="Axeron Browser" &&
          !menu.closest("[data-page]").hidden && menu.options.length===2;
        menu.value="threeDays";menu.dispatchEvent(new Event("change"));
        document.querySelector('[data-key="general"]').click();
        return ok;
      })()`);
      await new Promise(r=>setTimeout(r,150));
      if(!validUpdates||new UpdatePolicy(profiles.root).mode!=="threeDays")throw Error("Update preferences or brand");
      release={status:"ready",version:"99.0.0"};update();
      await new Promise(r=>setTimeout(r,250));
      if(!await win.webContents.executeJavaScript(`(()=>{
        const button=document.querySelector("#restartUpdate");
        const label=document.querySelector("#checkRelease").textContent;
        const box=button.getBoundingClientRect(), icon=button.querySelector("svg").getBoundingClientRect();
        return label && button.title===label && button.getAttribute("aria-label")===label &&
          !button.textContent.trim() && icon.width>0 && icon.left>=box.left && icon.right<=box.right &&
          icon.top>=box.top && icon.bottom<=box.bottom && button.scrollWidth<=button.clientWidth;
      })()`))throw Error("Restart button");
      release={status:"idle"};update();
      const appearance=await win.webContents.executeJavaScript(`(async()=>{
        const get=id=>document.getElementById(id);
        const canvas=document.createElement("canvas");
        canvas.width=600;canvas.height=400;
        const ctx=canvas.getContext("2d");
        ctx.fillStyle="#195563";ctx.fillRect(0,0,600,400);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve));
        const data=new DataTransfer();data.items.add(new File([blob],"sample.png",{type:"image/png"}));
        get("customize").click();
        get("photo").files=data.files;
        await get("photo").onchange();
        get("shade").value="35";get("shade").oninput();
        await get("saveWall").onclick();
        await get("wall").decode();
        const area=get("home").getBoundingClientRect(),bar=document.querySelector("#shortcuts form").getBoundingClientRect();
        const gap=Math.abs(area.y+area.height/2-bar.y-bar.height/2);
        return [get("wall").naturalWidth,get("wall").style.filter,gap]
      })()`);
      if(appearance[0]!==600||appearance[1]!=="brightness(65%)"||appearance[2]<0||appearance[2]>2)throw Error("Wallpaper layout "+JSON.stringify(appearance));
      applyLimit(8192);
      applyLimit(0);
      await win.webContents.executeJavaScript("window.browserX.send('new')");
      await new Promise((r) => setTimeout(r, 400));
      if (tabs.length !== 2 || !used) throw Error("IPC or metrics failed");
      if(process.argv.includes("--bx-filter-test")){
        await refreshFilters();
        if(!filterState.checked||filterState.failed)throw Error("Filter refresh failed");
      }
      let hits=0;
      const server = createServer((req, res) => {
        if(req.url==="/ads/banner.png"){hits++;res.end();return}
        if(req.url==="/check-shield"){
          res.setHeader("Content-Type","text/html");
          res.end('<title>BX local</title><div class="ad-banner">ad</div><img src="/ads/banner.png">');return
        }
        if(req.url==="/test.txt"){
          res.setHeader("Content-Disposition","attachment; filename=bx-test.txt");
          res.end("download fixture");return
        }
        res.setHeader("Content-Type", "text/html");
        res.end('<title>BX local</title><div class="ad-banner">ad</div><img src="https://doubleclick.net/bx-test">');
      });
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const addr = server.address();
      if (!addr || typeof addr === "string") throw Error("Local test failed");
      const target = address("127.0.0.1:" + addr.port);
      if(!baseCSS)throw Error("Shield styles not loaded");
      const welcome=ask(win,{welcome:true,title:tr("Вітаємо в Axeron Browser"),detail:"1\n2\n3\n4",ok:tr("Почати")},true);
      const intro=BrowserWindow.getAllWindows().find(w=>w!==win)!;
      await intro.webContents.executeJavaScript(`new Promise((resolve,reject)=>{
        let n=0;const timer=setInterval(()=>{
          if(++n>100){clearInterval(timer);reject(Error("Welcome failed"));return}
          if(document.querySelectorAll("p span").length!==4)return;
          clearInterval(timer);resolve(true);setTimeout(()=>document.querySelector(".primary").click(),50)
        },50)
      })`);
      if(await welcome!=="ok")throw Error("Welcome dismissed");
      const login=profiles.unlock(win,()=>{});
      const gate=BrowserWindow.getAllWindows().find(w=>w!==win)!;
      await gate.webContents.executeJavaScript(`new Promise((resolve,reject)=>{
        let n=0;const id=setInterval(()=>{
          if(++n>100){clearInterval(id);reject(Error("No password prompt"));return}
          if(!document.querySelector("#pass")?.required)return;
          clearInterval(id);document.querySelector("#pass").value=document.querySelector("#again").value="temporary fixture 123";resolve(true);setTimeout(()=>document.querySelector("form").requestSubmit(),50)
        },50)
      })`);
      if(!await login)throw Error("Login failed");
      await profiles.create("Delete test","discard test 123");
      const removeTest=profiles.state.list[1].id;
      await profiles.remove(removeTest,"wrong").then(()=>{throw Error("Wrong password accepted")},()=>{});
      await profiles.remove(removeTest,"discard test 123");
      await win.webContents.executeJavaScript("document.querySelector('#side-expand').click()");
      await profiles.create("BX test","test fixture only 123");
      if(await profiles.verify(profiles.state.list[1].id,"wrong")||!await profiles.verify(profiles.state.list[1].id,"test fixture only 123"))throw Error("Profile auth failed");
      if(!expanded||profiles.state.list.length!==2||profiles.folder(profiles.state.list[1].id)===app.getPath("userData"))throw Error("Profile/side menu failed");
      const testID=profiles.state.list[1].id;
      for(const name of ["Default","основний"," Principal ","Standard","BX TEST"]){
        await profiles.create(name,"testOnly8").then(()=>{throw Error("Ambiguous name accepted")},()=>{});
      }
      const unchanged=readFileSync(profiles.file,"utf8");
      for(const wrong of ["invalid","temporary fixture 123"]){
        let asked=false;
        await profiles.changePassword(testID,wrong,async()=>{asked=true;return "12345678"}).then(()=>{throw Error("Wrong account accepted")},()=>{});
        if(asked)throw Error("New password requested before verification");
      }
      await profiles.changePassword(testID,"test fixture only 123",async()=>"1234567").then(()=>{throw Error("Short password accepted")},()=>{});
      if(await profiles.changePassword(testID,"test fixture only 123",async()=>null)||unchanged!==readFileSync(profiles.file,"utf8"))throw Error("Cancelled change wrote profile");
      const flow=profileAction("changeProfilePassword",testID);
      for(const [index,value] of ["test fixture only 123","testNew8"].entries()){
        let sent=false;
        for(let i=0;i<100&&!sent;i++){
          await new Promise(r=>setTimeout(r,60));
          const dialog=BrowserWindow.getAllWindows().find(w=>w!==win&&w.webContents.getURL().endsWith("/prompt.html"));
          if(!dialog)continue;
          sent=await dialog.webContents.executeJavaScript(`(()=>{
            const pass=document.querySelector("#pass"),again=document.querySelector("#again");
            if(!pass?.required||!document.querySelector("h1").textContent.includes("BX test")||again.hidden!==${index===0})return false;
            pass.value=again.value=${JSON.stringify(value)};
            setTimeout(()=>document.querySelector("form").requestSubmit(),20);
            return true
          })()`);
        }
        if(!sent)throw Error("Profile password prompt "+index);
      }
      await flow;
      if(!await profiles.verify("default","temporary fixture 123"))throw Error("Changed unrelated profile");
      if(await profiles.verify(testID,"test fixture only 123")||!await profiles.verify(testID,"testNew8"))throw Error("Profile change failed");
      await profiles.changePassword(testID,"testNew8",async()=>({pin:"0167"}));
      if(!profiles.isPin(testID)||!await profiles.verify(testID,"0167"))throw Error("PIN verification");
      await profiles.changePassword(testID,"0167",async()=>"testNew8");
      await profiles.create("PIN test",{pin:"0462"});
      const pinID=profiles.state.list.at(-1)!.id;
      if(await profiles.verify(pinID,"1234")||await profiles.verify(pinID,"0462"))throw Error("PIN delay");
      writeFileSync(join(profiles.folder(pinID),"pin-delay.json"),JSON.stringify({until:0,failures:1}));
      await profiles.remove(pinID,"0462");
      for(const [step,kind] of ["passwords","cards","passwords","cards","passwords","cards","passwords","cards"].entries()){
        const secure=await openVault(win,kind,true);
        const count=await secure.webContents.executeJavaScript(`(async()=>{
          async function waitFor(fn){
            for(let i=0;i<160;i++){if(fn())return;await new Promise(r=>setTimeout(r,50))}
            throw Error("Vault timeout "+document.getElementById("error").textContent)
          }
          const get=k=>document.getElementById(k);
          await waitFor(()=>!get("unlock").hidden);
          const step=${step};
          if(step===5||step===7){
            get("change").click();
            get("method").value=step===5?"pin":"password";
            get("method").dispatchEvent(new Event("change"));
            get("master").value=step===5?"newPass8":"0429";
            get("newMaster").value=get("again").value=step===5?"0429":"newPass8";
          }else if(step===6){
            if(get("master").inputMode!=="numeric")throw Error("PIN field");
            get("master").value="0429";
          }else if(step===2){
            get("change").click();
            get("master").value="test-profile-fixture-only";
            get("newMaster").value=get("again").value="1234567";
            get("unlock").requestSubmit();
            await waitFor(()=>!!get("error").textContent);
            get("newMaster").value=get("again").value="newPass8";
          }else get("master").value=get("again").value=step>2?"newPass8":"test-profile-fixture-only";
          get("unlock").requestSubmit();
          await waitFor(()=>!get("inside").hidden);
          if(step>=2&&!document.querySelector(".record"))throw Error("Record missing after password change");
          if(!document.querySelector(".record")){
            get("add").click();
            get("label").value="local-test-record";get("user").value="test";
            get("value").value=location.hash==="#cards"?"4242424242424242":"fake-secret-marker";
            if(location.hash==="#cards"){
              get("expiry").value="1235";get("expiry").dispatchEvent(new Event("input"));
              if(!get("cvv").disabled)throw Error("CVV default");
              get("rememberCode").click();get("cvv").value="012";
            }
            get("entry").requestSubmit();
            await waitFor(()=>!!document.querySelector(".record"));
          }
          if(step===1||step===3){
            for(const n of [12,24]){
              const phrase=Array.from({length:n},(_,i)=>"fakeWalletTest"+i).join(" ");
              if(step===1){
                get("addWallet").click();get("walletName").value="test"+n;
                get("phrase").value="invalid";get("wallet").requestSubmit();
                await waitFor(()=>!!get("error").textContent);
                get("phrase").value=phrase;get("wallet").requestSubmit();
                await waitFor(()=>get("wallet").hidden);
              }
              if(get("list").textContent.includes("fakeWalletTest"))throw Error("Wallet list leak");
              const row=[...document.querySelectorAll(".record")].find(x=>x.textContent.startsWith("test"+n));
              row.querySelector("button").click();
              if(get("phrase").type!=="password"||get("phrase").value!==phrase)throw Error("Wallet restore");
              get("reveal").click();window.dispatchEvent(new Event("blur"));
              if(get("phrase").type!=="password")throw Error("Wallet masking");
              get("cancelWallet").click();
              if(get("phrase").value)throw Error("Wallet residual input");
            }
          }
          document.querySelector(".record:not([data-kind=wallet]) button").click();
          if(location.hash==="#cards"&&(get("expiry").value!=="12/35"||get("cvv").value!=="012"||get("cvv").type!=="password"))throw Error("Card fields");
          if(get("value").value!==(location.hash==="#cards"?"4242424242424242":"fake-secret-marker"))throw Error("Incorrect decrypted data");
          return document.querySelectorAll(".record").length
        })()`);
        secure.destroy();
        if(count!==(kind==="cards"?3:1)||/fakeWalletTest|local-test-record|fake-secret-marker|4242424242424242/.test(readFileSync(join(app.getPath("userData"),"local-vault.json"),"utf8")))throw Error("Vault persistence failed");
      }
      if([0,1,2,3,4,5,6,7].map(retryMinutes).join()!=="5,10,20,40,80,160,180,180")throw Error("Retry schedule");
      const denied=await openVault(win,"cards",true);
      await denied.webContents.executeJavaScript(`(async()=>{
        while(document.querySelector("#unlock").hidden)await new Promise(r=>setTimeout(r,30));
        document.querySelector("#master").value="test-profile-fixture-only";document.querySelector("#unlock").requestSubmit()
      })()`);
      await new Promise(r=>setTimeout(r,900));
      if(!await denied.webContents.executeJavaScript("document.querySelector('#master').disabled&&document.querySelector('#inside').hidden"))throw Error("Vault delay");
      denied.destroy();
      const locked=await openVault(win,"passwords",true);
      if((await locked.webContents.executeJavaScript("window.disk.guard('status')"))-Date.now()<285000)throw Error("Vault persistent delay");
      locked.destroy();
      const clickUI=async(script:string,count:number)=>{
        await win.webContents.executeJavaScript(script);
        await new Promise(r=>setTimeout(r,250));
        if(bookmarks.length!==count||readMarks().length!==count)
          throw Error("Bookmark test failed: "+script);
      };
      await clickUI("document.querySelector('#plus').click();document.querySelector('#site').value='example.com';document.querySelector('#saveMark').click()",5);
      await clickUI("document.querySelectorAll('.more')[4].click();document.querySelector('#site').value='example.org';document.querySelector('#saveMark').click()",5);
      if(bookmarks[4]!=="https://example.org/")throw Error("Bookmark edit failed");
      await clickUI("document.querySelectorAll('.more')[4].click();document.querySelector('#delete').click()",4);
      const first=bookmarks[0];
      await clickUI(`(()=>{
        const marks=document.querySelectorAll('.mark'), dataTransfer=new DataTransfer();
        for(const [node,type] of [[marks[0],'dragstart'],[marks[2],'dragover'],[marks[2],'drop']])
          node.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
      })()`,4);
      if(readMarks()[2]!==first||bookmarks[2]!==first)throw Error("Drag persistence failed");
      await clickUI(`document.querySelector('#engineName').value='Test';document.querySelector('#engineURL').value='https://example.org/find?q=%s';document.querySelector('#engineForm').requestSubmit()`,4);
      if(address("a & b")!=="https://example.org/find?q=a%20%26%20b")throw Error("Custom search failed");
      for(const selector of ["#url","#home input"]){
        add();
        await clickUI(`(()=>{const input=document.querySelector('${selector}');input.value='bx test';input.form.requestSubmit()})()`,4);
        if(active.url!=="https://example.org/find?q=bx%20test")throw Error("Search field "+selector);
        closeTab(active);
      }
      library.history([]);
      const addon=join(app.getPath("userData"),"fixture");
      mkdirSync(addon,{recursive:true});
      writeFileSync(join(addon,"manifest.json"),JSON.stringify({manifest_version:3,name:"BX fixture",version:"1.0",action:{default_popup:"popup.html",default_icon:"icon.png"},content_scripts:[{matches:["http://127.0.0.1/*"],js:["check.js"],run_at:"document_end"}]}));
      writeFileSync(join(addon,"popup.html"),"<title>BX panel</title>");
      writeFileSync(join(addon,"icon.png"),require("electron").nativeImage.createFromPath(join(__dirname,"../icon.ico")).toPNG());
      writeFileSync(join(addon,"check.js"),"document.documentElement.dataset.extension='yes'");
      await library.attach(addon);
      const loaded = async (t: Tab) => {
        const w = t.view!.webContents;
        await Promise.race([
          once(w, "did-finish-load"),
          new Promise((_, reject) =>
            setTimeout(() => reject(Error("Load timeout")), 8000),
          ),
        ]);
        if (w.getTitle() !== "BX local" || !blocked)
          throw Error("Page or filter failed");
      };
      visit(active, target);
      await loaded(active);
      const loginTest=async(w:WebContents,incognito:boolean)=>{
        const origin=new URL(target).origin;
        const wait=async(fn:()=>boolean,label:string)=>{
          for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,50))}
          throw Error("Popup timeout: "+label);
        };
        const parent=active,tabCount=tabs.length;
        await w.executeJavaScript(`(()=>{
          const a=document.createElement('a');
          a.id='linkTest';a.target='_blank';a.rel='noopener noreferrer';a.href='/link-target';
          a.style='position:fixed;top:0;left:0;width:90px;height:60px;z-index:2147483647';
          document.body.append(a);
        })()`);
        w.focus();
        for(const type of ["mouseMove","mouseDown","mouseUp"] as const)w.sendInputEvent({type,x:25,y:25,button:"left",clickCount:1});
        await new Promise(r=>setTimeout(r,120));
        if(tabs.length===tabCount&&!siteWindows.busy(w))await w.executeJavaScript("document.querySelector('#linkTest').click();true",true);
        await wait(()=>tabs.length===tabCount+1,"ordinary link must open a tab");
        const linked=tabs[tabs.length-1];
        if(linked!==active||!linked.url.endsWith("/link-target")||siteWindows.busy(w)||
          linked.view?.webContents.session!==w.session||!!linked.private!==incognito)throw Error("Link tab isolation");
        select(parent);closeTab(linked);
        await w.executeJavaScript("document.querySelector('#linkTest').remove();true");
        const open="Boolean(window.open('about:blank','_blank','popup,width=480,height=500'))";
        if(await w.executeJavaScript(open))throw Error("Unsolicited popup");
        await wait(()=>siteWindows.info(incognito,w).denied===origin,"blocked badge");
        await w.executeJavaScript(`(()=>{
          const b=document.createElement('button');
          b.id='popupTest';b.style='position:fixed;top:0;left:0;width:90px;height:60px;z-index:2147483647';
          b.onclick=()=>{
            const child=window.open("about:blank","_blank","popup,width=490,height=500");
            window.popupResult=child?"opened":"blocked";
            if(child)child.location="/login-callback";
          };
          window.onmessage=e=>{if(e.origin===location.origin&&e.data==="signed-in")window.popupResult="done"};
          document.body.append(b);
        })()`);
        async function clickLogin(){
          w.focus();
          await w.executeJavaScript("window.popupResult=null");
          for(const type of ["mouseMove","mouseDown","mouseUp"] as const)w.sendInputEvent({type,x:25,y:25,button:"left",clickCount:1});
          // A hidden WebContentsView can receive native input without a DOM hit test.
          await w.executeJavaScript("if(!window.popupResult)document.querySelector('#popupTest').click();true",true);
        }
        const created=once(w,"did-create-window");
        await clickLogin();
        await wait(()=>siteWindows.busy(w),"clicked login "+incognito);
        const [child]=await created as [BrowserWindow,...unknown[]];
        const c=child.webContents;
        await wait(()=>c.getURL().endsWith("/login-callback")&&!c.isLoading(),"redirect");
        if(c.session!==w.session||!await c.executeJavaScript("!!window.opener && typeof require==='undefined'"))throw Error("Popup opener or session");
        await c.executeJavaScript("window.opener.postMessage('signed-in',location.origin);setTimeout(()=>window.close(),20);true");
        await wait(()=>!siteWindows.busy(w),"close");
        if(await w.executeJavaScript("window.popupResult")!=="done")throw Error("Missing popup result");
        siteWindows.set(origin,"block",incognito,w);
        await clickLogin();
        await wait(()=>siteWindows.info(incognito,w).denied===origin,"explicit block");
        if(siteWindows.busy(w))throw Error("Blocked popup opened");
        siteWindows.set(origin,"allow",incognito,w);
        const auto=once(w,"did-create-window");
        if(!await w.executeJavaScript(open))throw Error("Allowed popup failed");
        (await auto)[0].destroy();
        await w.executeJavaScript("document.querySelector('#popupTest').remove();window.onmessage=null;true");
      };
      await loginTest(active.view!.webContents,false);
      siteWindows.set(new URL(target).origin,"auto",false);
      await clickUI("document.querySelector('#popupURL').value='https://example.org/path';document.querySelector('#popupForm').requestSubmit()",4);
      if(!siteWindows.info(false).rules.some(([origin])=>origin==="https://example.org"))throw Error("Popup settings form");
      if(resolveLanguage("uk-UA")!=="uk"||resolveLanguage("ru-RU")!=="ru"||resolveLanguage("es-MX")!=="es"||resolveLanguage("zh-CN")!=="en")throw Error("Locale resolution");
      const originalView=active.view;
      if(cleanLink("https://example.org/a?utm_campaign=bx&v=a%20b&fbclid=x#part")!=="https://example.org/a?v=a%20b#part")throw Error("Clean URL");
      const testContext=async(owner:WebContents,x:number,y:number,action:string)=>{
        const wait=(n:number)=>new Promise(r=>setTimeout(r,n));
        owner.focus();
        await wait(150);
        let detail="no event";
        owner.once("context-menu",(_,p)=>{detail="event "+p.isEditable+" "+p.mediaType});
        if(owner===win.webContents){
          [x,y]=await owner.executeJavaScript(`(()=>{
            const url=document.querySelector("#url");
            url.focus();
            if(!url.value)throw Error("Empty test address");
            url.select();
            const rect=url.getBoundingClientRect();
            return [Math.round(rect.x+parseFloat(getComputedStyle(url).paddingLeft)+8),Math.round(rect.y+rect.height/2)];
          })()`);
          await wait(100);
          for(const type of ["mouseDown","mouseUp"] as const)owner.sendInputEvent({type,x,y,button:"right",clickCount:1});
        }else{
          owner.emit("context-menu",{preventDefault(){} } as Electron.Event,{
            x,y,isEditable:false,selectionText:"",linkURL:"",mediaType:"none",editFlags:{}
          } as Electron.ContextMenuParams);
        }
        for(let i=0;i<50;i++){
          await wait(70);
          const layer=win.contentView.children.find(c=>c instanceof WebContentsView&&c.webContents.getURL().endsWith("/context.html")) as WebContentsView|undefined;
          if(!layer||!await layer.webContents.executeJavaScript("!!document.querySelector('[data-action="+action+"]:enabled')"))continue;
          if(!await layer.webContents.executeJavaScript("(()=>{const m=document.querySelector('#menu'),b=m.getBoundingClientRect();return b.width>0&&b.right<=innerWidth&&b.bottom<=innerHeight&&[...m.querySelectorAll('span')].every(n=>n.scrollWidth<=n.clientWidth+1)})()"))throw Error("Menu layout "+action);
          await layer.webContents.executeJavaScript("document.querySelector('[data-action="+action+"]').click()");
          await wait(200);
          return;
        }
        const menu=win.contentView.children.find(c=>c instanceof WebContentsView&&c.webContents.getURL().endsWith("/context.html")) as WebContentsView|undefined;
        throw Error("Missing context action "+action+" "+detail+" "+await menu?.webContents.executeJavaScript("Array.from(document.querySelectorAll('button')).map(b=>b.dataset.action)"));
      };
      await new Promise(r=>setTimeout(r,300));
      if(!await win.webContents.executeJavaScript(`['incognito','tor','tasks'].every(id=>
        document.querySelector('#side-'+id)?.getBoundingClientRect().width>0 &&
        document.querySelector('#featureList input[value="'+id+'"]')
      )`))throw Error("Missing private browsing sidebar controls");
      for(const command of ["tasks","sync","preferences"]){
        await win.webContents.executeJavaScript("document.querySelector('#appMenu').click()");
        let testedMenu=false;
        for(let i=0;i<50&&!testedMenu;i++){
          await new Promise(r=>setTimeout(r,70));
          const layer=win.contentView.children.at(-1);
          if(!(layer instanceof WebContentsView)||!layer.webContents.getURL().endsWith("/context.html"))continue;
          testedMenu=await layer.webContents.executeJavaScript(`(()=>{
            const button=key=>document.querySelector('[data-action="'+key+'"]:enabled');
            if(!['preferences','history','download','tasks','fullscreen','tor','privateTab','extensions'].every(button))return false;
            button('${command}').click();return true;
          })()`);
        }
        await new Promise(r=>setTimeout(r,150));
        const selector=command==="tasks"?"#tasks":command==="sync"?"#syncHost":"#settings";
        if(!testedMenu||!await win.webContents.executeJavaScript("document.querySelector('"+selector+"').offsetWidth>0"))throw Error("Main menu "+command);
        if(command==="tasks")await clickUI("document.querySelector('[data-a=closeTasks]').click()",4);
      }
      panel=null;layout();update();
      const pressF11=()=>active.view!.webContents.emit("before-input-event",{preventDefault(){}} as Electron.Event,{type:"keyDown",key:"F11"} as Electron.Input);
      pressF11();
      await new Promise(r=>setTimeout(r,450));
      if(!win.isFullScreen()||active.view!.getBounds().y!==0)throw Error("F11 entry");
      pressF11();
      await new Promise(r=>setTimeout(r,450));
      if(win.isFullScreen()||active.view!.getBounds().y===0)throw Error("F11 exit");
      await testContext(win.webContents,180,62,"delete");
      if(await win.webContents.executeJavaScript("document.querySelector('#url').value"))throw Error("Address delete");
      await win.webContents.executeJavaScript("document.querySelector('#url').blur()");
      await testContext(active.view!.webContents,44,75,"all");
      if(!saving({...config,autoEco:true},{onBattery:true,percent:25})||
        saving({...config,autoEco:true},{onBattery:true,percent:26})||
        saving({...config,autoEco:true},{onBattery:false,percent:15}))throw Error("Battery settings");
      await clickUI("document.querySelector('#eco').click()",4);
      if(!eco())throw Error("Eco on");
      await clickUI("document.querySelector('#eco').click()",4);
      for(const allow of [false,true]){
        const page=active.view!.webContents;
        const request=page.executeJavaScript("navigator.mediaDevices.getUserMedia({audio:true,video:true}).then(s=>{s.getTracks().forEach(t=>t.stop());return s.getTracks().length===2},()=>false)");
        for(let i=0;i<70&&!pendingMedia;i++)await new Promise(r=>setTimeout(r,50));
        if(!pendingMedia)throw Error("Missing media prompt");
        await new Promise(r=>setTimeout(r,350));
        if(!await win.webContents.executeJavaScript("!document.querySelector('#mediaAsk').hidden&&document.querySelector('#mediaWho').textContent.includes('127.0.0.1')"))throw Error("Media identity");
        if(process.env.BX_CAPTURE&&!allow){
          await win.webContents.capturePage(undefined,{stayHidden:true});
          await new Promise(r=>setTimeout(r,750));
          writeFileSync(join(process.cwd(),"media.png"),(await win.webContents.capturePage({x:0,y:0,width:win.getContentSize()[0],height:212},{stayHidden:true})).toPNG());
        }
        await win.webContents.executeJavaScript("document.getElementById('"+(allow?"allowMedia":"noMedia")+"').click()");
        if(await request!==allow)throw Error("Media decision "+allow);
      }
      await loadedAfterReload();
      async function loadedAfterReload(){
        const ready=loaded(active);active.view!.webContents.reload();await ready;
      }
      for(const code of ["en","uk","ru","es","auto","de"]){
        const ready=once(win.webContents,"did-finish-load");
        await win.webContents.executeJavaScript(`(()=>{const select=document.querySelector("#language");select.value="${code}";select.dispatchEvent(new Event("change"))})()`);
        await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("Language change timeout")),5000))]);
        const state=await win.webContents.executeJavaScript(`[document.documentElement.lang,document.querySelector("#language").value,document.querySelector("#settings h1").textContent,document.querySelector("#side-history").title]`);
        if(state[1]!==code||state[0]!== (code==="auto"?resolveLanguage(app.getPreferredSystemLanguages()[0]||app.getSystemLocale()):code)||!state[2].includes(tr("Налаштування"))||state[3]!==tr("Історія")||originalView!==active.view)throw Error("Language failed "+JSON.stringify(state));
      }
      if(!await active.view!.webContents.executeJavaScript("getComputedStyle(document.querySelector('.ad-banner')).display==='none'"))throw Error("Shield filtering failed");
      await pages.cookies.set({url:target,name:"bx-test-cookie",value:"test",expirationDate:Date.now()/1000+3600});
      await pages.cookies.flushStore();
      if(!await active.view!.webContents.executeJavaScript("document.documentElement.dataset.extension==='yes'"))throw Error("Extension did not run");
      if(!library.addons[0].icon)throw Error("Missing extension icon");
      await clickUI("document.querySelector('#addons button').click()",4);
      await clickUI("document.querySelector('#pins button').click()",4);
      if(!popup||popup.webContents.getTitle()!=="BX panel")throw Error("Popup failed");
      popup.destroy();
      const inspected=active.view!.webContents;
      const opened=once(inspected,"devtools-opened");
      inspected.openDevTools({mode:"detach",activate:false});
      await Promise.race([opened,new Promise((_,reject)=>setTimeout(()=>reject(Error("DevTools timeout")),8000))]);
      devTools();
      library.remove(addon);
      if(!filter("https://ads.yahoo.com/test.js","script",target,2)||
          filter("https://cdn.example.org/test.js","script",target,2)||
          filter("https://ads.yahoo.com/","mainFrame",target,4)||
          !cosmetics("https://example.org/"))throw Error("EasyList");
      if(process.argv.includes("--bx-store-test")){
        const id="aapbdbdomjkkjkaonfhkkikfgjllcleb";
        add(storeHome+"detail/google-translate/"+id);
        const shop=active.view!.webContents;
        await Promise.race([once(shop,"did-navigate"),new Promise((_,reject)=>setTimeout(()=>reject(Error("Store timeout")),25000))]);
        await new Promise(r=>setTimeout(r,700));
        if(listing(shop.getURL())!==id||!await win.webContents.executeJavaScript("!document.querySelector('#getExtension').hidden"))throw Error("Store button missing");
        if(!await shop.executeJavaScript("!!document.getElementById('axeron-install')"))throw Error("Inline install missing");
        const {download,unpack}=await import("./webstore");
        const path=await unpack(app.getPath("userData"),id,await download(id,process.versions.chrome));
        if(!JSON.parse(readFileSync(join(path,"manifest.json"),"utf8")).key)throw Error("Store package failed");
        closeTab(active);
      }
      const restored=new Library(pages);
      if(restored.engines.index!==4||!restored.visits.some(v=>v.url===target))throw Error("Settings/history persistence failed");
      const page=active;
      await clickUI("document.querySelector('[data-a=history]').click()",4);
      if(!active.history||!await win.webContents.executeJavaScript("document.querySelector('#visits .entry')!==null"))throw Error("History tab failed");
      await clickUI("document.querySelector('#visits .entry button:last-child').click()",4);
      if(library.visits.length!==restored.visits.length-1)throw Error("History deletion failed");
      closeTab(active);select(page);
      if(process.env.BX_TEST_RUN){await library.attach(addon);library.pin(library.addons[0].id)}
      await clickUI("document.querySelector('#star').click()",5);
      await clickUI("document.querySelector('#star').click()",4);
      const old = active;
      await clickUI("document.querySelector('#side-addSite').click()",4);
      if(!panel||!await win.webContents.executeJavaScript("document.querySelector('#sideURL').offsetWidth>0"))throw Error("Add site shortcut");
      await clickUI("document.querySelector('#pinCurrent').click();document.querySelector('#featureList input[value=history]').click()",4);
      if(!await win.webContents.executeJavaScript(`(()=>{
        const keys=[...document.querySelectorAll('#categories button')].map(b=>b.dataset.key);
        return !!document.querySelector('#railSites button')&&document.querySelector('#side-history').hidden&&
          keys.length===new Set(keys).size&&['general','look','sidebar','performance','search','privacy','profiles','extensions','support','updates','about']
          .every(key=>keys.includes(key)&&document.querySelector('[data-page="'+key+'"]'));
      })()`))throw Error("Sidebar controls");
      await clickUI("document.querySelector('[data-key=updates]').click()",4);
      if(!await win.webContents.executeJavaScript("document.querySelector('#checkRelease').offsetWidth>0&&document.querySelector('#updateMode').value==='threeDays'"))throw Error("Update controls");
      await clickUI("document.querySelector('[data-key=support]').click()",4);
      if(!await win.webContents.executeJavaScript(`document.querySelector('[data-contact=mono]').offsetWidth>0&&document.querySelectorAll('[data-wallet]').length===2&&[...document.querySelectorAll('[data-wallet]')].every(b=>document.getElementById(b.dataset.wallet).textContent==="0xf375524BF4529d70Bf01fCc944b763c367530910")`))throw Error("Support section");
      await clickUI("document.querySelector('[data-key=about]').click()",4);
      if(!await win.webContents.executeJavaScript("document.querySelector('#versions').offsetWidth>0&&document.querySelector('[data-contact=github]').href==='https://github.com/xolzp/Axeron-OSS'&&document.querySelector('.identity img').offsetWidth===54&&document.querySelector('.identity img').offsetHeight===54&&[...document.querySelectorAll('select')].every(el=>getComputedStyle(el).appearance==='base-select')"))throw Error("About and pickers");
      await clickUI("document.querySelector('[data-key=search]').click()",4);
      await win.webContents.executeJavaScript("document.querySelector('#engine').showPicker()",true);
      await new Promise(r=>setTimeout(r,300));
      if(!await win.webContents.executeJavaScript("document.querySelector('#engine').matches(':open')&&getComputedStyle(document.querySelector('#engine'),'::picker(select)').borderRadius==='15px'"))throw Error("Custom search picker");
      win.webContents.sendInputEvent({type:"keyDown",keyCode:"Escape"});
      win.webContents.sendInputEvent({type:"keyUp",keyCode:"Escape"});
      for(const scale of [125,85,100]){
        await clickUI("document.querySelector('[data-key=look]').click();document.querySelector('#scale').value='"+scale+"';document.querySelector('#scale').dispatchEvent(new Event('change'))",4);
        if(Math.abs(win.webContents.getZoomFactor()-scale/100)>.001||old.view!.getBounds().y!==Math.round(88*scale/100)||old.view!.webContents.getZoomFactor()!==1||options().scale!==scale)throw Error("Interface zoom "+scale);
      }
      await clickUI("document.querySelector('[data-key=look]').click();document.querySelector('#minimal').click()",4);
      if(!config.minimal||!await win.webContents.executeJavaScript("document.querySelector('#home.minimal') && !document.querySelector('#summaryDock') && !!document.querySelector('[data-page=statistics] #totals')"))throw Error("Minimal home");
      await clickUI("document.querySelector('[data-key=performance]').click();document.querySelector('#gamingMode').click()",4);
      if(!panel||!await win.webContents.executeJavaScript("document.getElementById('gaming').getBoundingClientRect().height>0"))throw Error("Performance page");
      if(process.env.BX_CAPTURE){
        await win.webContents.capturePage(undefined,{stayHidden:true});
        await new Promise(r=>setTimeout(r,850));
        writeFileSync(join(process.cwd(),"performance.png"),(await win.webContents.capturePage(undefined,{stayHidden:true})).toPNG());
        writeFileSync(join(process.cwd(),"strip.png"),(await win.webContents.capturePage({x:0,y:0,width:win.getContentSize()[0],height:88},{stayHidden:true})).toPNG());
      }
      await clickUI("document.querySelector('#sideURL').value="+JSON.stringify(new URL("/side-test",target).href)+";document.querySelector('#addSite').requestSubmit()",4);
      await clickUI(`(()=>{
        const [a,b]=document.querySelectorAll("#railSites button"),dataTransfer=new DataTransfer();
        for(const [el,name] of [[b,"dragstart"],[a,"dragover"],[a,"drop"],[b,"dragend"]])
          el.dispatchEvent(new DragEvent(name,{dataTransfer,bubbles:true,cancelable:true}));
      })()`,4);
      if(!config.sites[0].endsWith("/side-test"))throw Error("Site order");
      const beforeDock=tabs.length;
      await clickUI("document.querySelector('#railSites button').click()",4);
      if(!config.game||active!==old||panel)throw Error("Site switch");
      if(!dock||dock.view.webContents.getTitle()!=="BX local"||tabs.length!==beforeDock||
        old.view!.getBounds().x!==dock.view.getBounds().width+219)throw Error("Dock layout");
      await loginTest(dock.view.webContents,false);
      siteWindows.set(new URL(target).origin,"auto",false);
      for(const delta of [60,-60]){
        const start=dock.view.getBounds().width;
        const owner=win.webContents;
        owner.focus();
        const [x,y]=await owner.executeJavaScript(`(()=>{
          const r=document.querySelector("#dockGrip").getBoundingClientRect();
          return [Math.round(r.x+5),Math.round(r.y+r.height/2)]
        })()`);
        owner.sendInputEvent({type:"mouseMove",x,y});
        owner.sendInputEvent({type:"mouseDown",x,y,button:"left",clickCount:1});
        owner.sendInputEvent({type:"mouseMove",x:x+delta,y,modifiers:["leftbuttondown"]});
        owner.sendInputEvent({type:"mouseUp",x:x+delta,y,button:"left",clickCount:1});
        const deadline=Date.now()+5000;
        while(Date.now()<deadline&&(dock.view.getBounds().width!==start+delta||config.dockWidth!==start+delta+15))
          await new Promise(r=>setTimeout(r,50));
        if(dock.view.getBounds().width!==start+delta||options().dockWidth!==start+delta+15)
          throw Error("Resize dock "+[x,y,start,delta,dock.view.getBounds().width,options().dockWidth]);
      }
      await rightClickUI("#railSites button","open");
      if(active===old||active.url!==config.sites[0])throw Error("Sidebar menu open");
      closeTab(active);
      select(old);
      await clickUI("document.querySelector('[data-a=dockClose]').click()",4);
      if(dock||old.view!.getBounds().x!==204)throw Error("Close dock");
      const lastSite=config.sites.at(-1)!;
      await rightClickUI("#railSites button:last-child","sidebar");
      if(config.sites.includes(lastSite))throw Error("Sidebar menu unpin");
      pinSite(lastSite,false);
      update();
      const original=old.view!.webContents;
      await original.executeJavaScript("document.addEventListener('freeze',()=>window.didFreeze=true); document.addEventListener('resume',()=>window.didResume=true);true");
      add();old.last=Date.now()-11000;
      tick();
      await new Promise(r=>setTimeout(r,700));
      if(!old.frozen||active.frozen)throw Error("Game freeze");
      select(old);
      await new Promise(r=>setTimeout(r,500));
      if(old.frozen||!await original.executeJavaScript("!!window.didFreeze&&!!window.didResume"))throw Error("Game thaw");
      add();old.last=Date.now()-121000;tick();
      if(old.view||active===old)throw Error("Game discard");
      select(old);await loaded(old);
      await clickUI("document.querySelector('#side-game').click()",4);
      if(config.game)throw Error("Game toggle");
      await clickUI("document.querySelector('#eco').click()",4);
      add();old.last=Date.now()-62000;tick();
      await new Promise(r=>setTimeout(r,700));
      if(!old.frozen||active.frozen)throw Error("Eco freeze");
      closeTab(active);select(old);
      await clickUI("document.querySelector('#eco').click()",4);
      if(eco()||old.frozen)throw Error("Eco resume");
      add();
      if(!config.freeze||config.minutes!==5)throw Error("Freeze defaults");
      old.last=Date.now()-290000;tick();
      if(old.changing||old.frozen)throw Error("Early freeze");
      old.last=Date.now()-301000;tick();
      await new Promise(r=>setTimeout(r,650));
      if(!old.frozen||active.frozen)throw Error("Five minute freeze");
      await clickUI("document.querySelector('#minutes').value=10;document.querySelector('#minutes').dispatchEvent(new Event('change'))",4);
      if(old.frozen||options().minutes!==10)throw Error("Custom freeze delay");
      old.last=Date.now()-601000;tick();
      await new Promise(r=>setTimeout(r,550));
      if(!old.frozen)throw Error("Custom freeze");
      await clickUI("document.querySelector('#freeze').click()",4);
      old.last=0;tick();
      if(old.frozen||!old.view||options().freeze)throw Error("Disable freeze");
      await clickUI("document.querySelector('#freeze').click()",4);
      old.last = 0;
      tick();
      if (old.view) throw Error("Sleep failed");
      select(old);
      await loaded(old);
      await clickUI("document.querySelector('#tabLimitOn').click();document.querySelector('#tabLimit').value=512;document.querySelector('#tabLimit').dispatchEvent(new Event('change'))",4);
      if(!options().tabLimitOn||options().tabLimit!==512)throw Error("Tab limit settings");
      const fakeMetrics=new core.TabBudget();
      fakeMetrics.measure([active.view!.webContents.getOSProcessId(),700*1024]);
      const startLimit=Date.now();
      if(enforceTabLimit(fakeMetrics,startLimit)||enforceTabLimit(fakeMetrics,startLimit+6000))throw Error("Active tab discarded");
      add();
      if(enforceTabLimit(fakeMetrics,startLimit)||enforceTabLimit(fakeMetrics,startLimit+4999)||!enforceTabLimit(fakeMetrics,startLimit+5001)||old.view)throw Error("Background tab limit");
      await clickUI("document.querySelector('#tabLimitOn').click()",4);
      closeTab(active);select(old);
      await loaded(old);
      add();
      visit(active, target);
      await loaded(active);
      prefs.enabled = true;
      prefs.limit = 1;
      tick();
      await new Promise(r=>setTimeout(r,1000));
      next = 0;
      tick();
      if (old.view || !active.view) throw Error("Watchdog failed");
      prefs.enabled=false;
      active.view.webContents.downloadURL(new URL("/test.txt",target).href);
      for(let i=0;i<100&&downloads.rows[0]?.state!=="completed";i++)await new Promise(r=>setTimeout(r,60));
      if(!downloads.rows[0]||readFileSync(downloads.rows[0].path,"utf8")!=="download fixture")throw Error("Download failed");
      const before=library.visits.length;
      add(new URL("/secret-page",target).href,false,true);
      await loaded(active);
      if(siteWindows.info(true).rules.length)throw Error("Inherited private permissions");
      await loginTest(active.view!.webContents,true);
      flush();
      if(active.view!.webContents.session.isPersistent()||library.visits.length!==before||JSON.stringify(snapshot()).includes("secret-page")||(await active.view!.webContents.session.cookies.get({name:"bx-test-cookie"})).length)throw Error("Incognito leak");
      closeTab(active);
      if(siteWindows.info(true).rules.length)throw Error("Private popup rules retained");
      const checks=["doubleclick.net","hotjar.com","mixpanel.com","telemetry.example.org"];
      for(const level of [1,2,3,4]){
        const result=checks.map(host=>blockedBy("https://"+host+"/test","image",target,level));
        if(!result.every((blocked,i)=>blocked===(i<level)))throw Error("Filter level "+level);
      }
      for(const [rail,expected] of [["off",0],["auto",6],["on",204]] as const){
        await win.webContents.executeJavaScript(`document.querySelector('#rail').value='${rail}';document.querySelector('#rail').dispatchEvent(new Event('change'))`);
        await new Promise(r=>setTimeout(r,300));
        if(active.view?.getBounds().x!==expected)throw Error("Rail "+rail);
        if(rail==="auto"){
          await win.webContents.executeJavaScript("document.querySelector('#side').dispatchEvent(new MouseEvent('mouseenter'))");
          await new Promise(r=>setTimeout(r,300));
          if(active.view?.getBounds().x!==204)throw Error("Rail hover");
        }
      }
      config.level=3;
      visit(active,new URL("/check-shield",target).href);
      await loaded(active);
      if(hits)throw Error("Network filter failed");
      for(const disabled of [true,false,true]){
        const ready=loaded(active);
        await clickUI("document.querySelector('#siteShield').click()",4);
        await ready;
        const visible=await active.view!.webContents.executeJavaScript("getComputedStyle(document.querySelector('.ad-banner')).display!=='none'");
        if(visible!==disabled||exceptions.has("127.0.0.1")!==disabled||exempt(target,true))throw Error("Site switch");
      }
      if(Number(hits)!==2)throw Error("Site network exception "+hits);
      const tabAction=async(id:number,key:string)=>{
        await rightClickUI('#tabs [data-id="'+id+'"]',key);
      };
      async function rightClickUI(selector:string,key:string){
        const owner=win.webContents;
        owner.focus();
        const [x,y]=await owner.executeJavaScript(`(()=>{
          const el=document.querySelector(${JSON.stringify(selector)});
          el.scrollIntoView({block:"nearest",inline:"nearest"});
          const r=el.getBoundingClientRect();
          return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];
        })()`);
        owner.sendInputEvent({type:"mouseMove",x,y});
        await new Promise(r=>setTimeout(r,100));
        for(const type of ["mouseDown","mouseUp"] as const)owner.sendInputEvent({type,x,y,button:"right",clickCount:1});
        for(let n=0;n<60;n++){
          await new Promise(r=>setTimeout(r,50));
          const menu=win.contentView.children.find(c=>c instanceof WebContentsView&&c.webContents.getURL().endsWith("/context.html")) as WebContentsView|undefined;
          if(!menu||!menu.getVisible()||!await menu.webContents.executeJavaScript("!!document.querySelector('[data-action="+key+"]:enabled')"))continue;
          if(win.contentView.children.at(-1)!==menu)throw Error("Covered menu "+key);
          await new Promise(r=>setTimeout(r,200));
          const [mx,my]=await menu.webContents.executeJavaScript(`(()=>{
            const rect=document.querySelector('[data-action=${key}]').getBoundingClientRect();
            return [Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)];
          })()`);
          for(const type of ["mouseDown","mouseUp"] as const)menu.webContents.sendInputEvent({type,x:mx,y:my,button:"left",clickCount:1});
          await new Promise(r=>setTimeout(r,250));return;
        }
        throw Error("Missing menu "+key+" at "+x+","+y)
      };
      const sourceTab=active;
      await tabAction(sourceTab.id,"duplicate");
      const duplicate=active;
      if(duplicate===sourceTab||duplicate.url!==sourceTab.url||duplicate.view===sourceTab.view)throw Error("Duplicate tab");
      await clickUI(`(()=>{
        const [a,b]=document.querySelectorAll("#tabs .tab"),dataTransfer=new DataTransfer();
        for(const [el,name] of [[b,"dragstart"],[a,"dragover"],[a,"drop"],[b,"dragend"]])
          el.dispatchEvent(new DragEvent(name,{dataTransfer,bubbles:true,cancelable:true}));
      })()`,4);
      if(tabs[0]!==old||active!==duplicate||!await win.webContents.executeJavaScript("document.querySelector('#tabs .tab').dataset.id==="+JSON.stringify(String(old.id))))throw Error("Drag tabs");
      await tabAction(sourceTab.id,"mute");
      if(!sourceTab.view?.webContents.isAudioMuted()||duplicate.view?.webContents.isAudioMuted())throw Error("Mute tab");
      await tabAction(sourceTab.id,"sound");
      if(sourceTab.view?.webContents.isAudioMuted())throw Error("Unmute tab");
      await tabAction(sourceTab.id,"mute");
      await tabAction(sourceTab.id,"pinTab");
      if(tabs[0]!==sourceTab||active!==duplicate||!sourceTab.pinned)throw Error("Pin tab");
      await tabAction(duplicate.id,"others");
      if(Number(tabs.length)!==2||!tabs.includes(sourceTab))throw Error("Close others");
      await tabAction(duplicate.id,"closeTab");
      if(!await win.webContents.executeJavaScript(`(()=>{
        const pin=document.querySelector("#tabs .selected.pinned");
        if(!pin)return false;
        const a=pin.getBoundingClientRect(),b=pin.querySelector("i").getBoundingClientRect();
        return Math.abs(a.x+a.width/2-b.x-b.width/2)<1;
      })()`))throw Error("Pinned icon alignment");
      await tabAction(sourceTab.id,"restoreTab");
      if(Number(tabs.length)!==2||active.url!==duplicate.url||active.id===duplicate.id)throw Error("Reopen tab");
      closeTab(active);
      win.webContents.focus();
      for(const type of ["keyDown","keyUp"] as const)win.webContents.sendInputEvent({type,keyCode:"T",modifiers:["control","shift"]});
      await new Promise(r=>setTimeout(r,400));
      if(Number(tabs.length)!==2||active===sourceTab||active.url!==duplicate.url)throw Error("Ctrl Shift T");
      // Exercise the actual isolated preload, including trusted input.
      const testPage=sourceTab.view!.webContents;
      select(sourceTab);
      await testPage.executeJavaScript("document.body.appendChild(document.createElement('textarea')).focus()");
      await testPage.insertText("draft-168");
      await new Promise(r=>setTimeout(r,180));
      if(!sourceTab.dirty)throw Error("Draft not detected");
      add();sourceTab.last=0;tick();
      if(!sourceTab.view||idle(sourceTab)||JSON.stringify(snapshot()).includes("draft-168"))throw Error("Draft guard");
      const shortcut=(key:string,code:string,control=true,shift=true)=>win.webContents.emit("before-input-event",{preventDefault(){}} as Electron.Event,{type:"keyDown",key,code,control,shift} as Electron.Input);
      shortcut("Escape","Escape",false);
      await new Promise(r=>setTimeout(r,300));
      sendTasks();
      await new Promise(r=>setTimeout(r,200));
      if(!await win.webContents.executeJavaScript("!document.querySelector('#tasks').hidden&&document.querySelector('#settings').hidden&&!document.querySelector('[data-key=tasks]')&&document.querySelectorAll('#taskRows>div').length>=2&&document.querySelector('#processes tbody tr')!==null&&document.querySelectorAll('#keyList kbd').length>=17"))throw Error("Task manager");
      shortcut("Escape","Escape",false,false);
      await new Promise(r=>setTimeout(r,150));
      if(!await win.webContents.executeJavaScript("document.querySelector('#tasks').hidden"))throw Error("Close tasks");
      await clickUI("document.querySelector('#side-tasks').click()",4);
      if(!await win.webContents.executeJavaScript("!document.querySelector('#tasks').hidden&&document.querySelector('#settings').hidden"))throw Error("Sidebar tasks");
      shortcut("Delete","Delete");
      await new Promise(r=>setTimeout(r,200));
      if(!await win.webContents.executeJavaScript("!document.querySelector('[data-page=cleanup]').hidden&&document.querySelector('#wipeNow').disabled"))throw Error("Cleanup shortcuts");
      closeTab(sourceTab);
      await answerPrompt(false);
      await new Promise(r=>setTimeout(r,180));
      if(!tabs.includes(sourceTab)||!sourceTab.dirty)throw Error("Draft close cancelled");
      shortcut("ц","KeyW",true,false);
      if(tabs.length!==2)throw Error("Physical shortcut");
      sourceTab.dirty=false;
      server.close();
      writeFileSync(
        join(process.cwd(), "test-result.txt"),
        "OK " + used + " MB, blocked " + blocked,
      );
        if(process.argv.includes("--bx-switch"))profiles.choose(profiles.state.list[1].id);
        setTimeout(() => win.close(), 500);
    } catch (e) {
      writeFileSync(join(process.cwd(), "test-result.txt"), String(e));
      app.exit(1);
    }
  }
}).catch(error=>{
  if(!smoke)dialog.showErrorBox("Axeron Browser",String(error));
  app.exit(1)
});

