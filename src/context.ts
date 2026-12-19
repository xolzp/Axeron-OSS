import {BrowserWindow,clipboard,ContextMenuParams,ipcMain,WebContents,WebContentsView} from "electron";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {tr} from "./language";

function web(raw:string){
  try{return /^https?:$/.test(new URL(raw).protocol)}catch{return false}
}
export function cleanLink(raw:string){
  if(!web(raw))return "";
  const url=new URL(raw);
  url.username=url.password="";
  const fields=url.search.slice(1).split("&");
  url.search=fields.filter(field=>{
    const key=new URLSearchParams(field).keys().next().value||"";
    return !/^(utm_.+|fbclid|gclid|dclid|msclkid|twclid|ttclid|igshid|mc_cid|mc_eid|_ga|_gl|gbraid|wbraid)$/i.test(key);
  }).join("&");
  return url.href;
}
type Environment={
  theme:string,accent:string,full:boolean,address:string,
  go:(raw:string)=>void,search:(text:string)=>void,open:(url:string)=>void,
  manage:()=>void,mode:()=>void,bookmark?:()=>void,saved:boolean
};
type Row={key:string,text:string,hot:string,enabled:boolean,extra:string};
let overlay:WebContentsView|undefined,ready:Promise<void>|undefined;
// A site opened while a menu is visible must never cover that menu.
export function attachSite(win:BrowserWindow,site:WebContentsView){
  const host=win.contentView;
  const index=overlay?host.children.indexOf(overlay):-1;
  if(index<0)host.addChildView(site);
  else host.addChildView(site,index);
}
let current:{id:string,owner:WebContents,commands:Map<string,()=>void>}|undefined;
let expiry:NodeJS.Timeout|undefined;
export function hideMenu(win:BrowserWindow,dispose=false){
  clearTimeout(expiry);
  if(!overlay){current=undefined;return}
  if(current){
    current=undefined;
    if(!win.isDestroyed())overlay.setVisible(false);
    if(!overlay.webContents.isDestroyed())overlay.webContents.send("menu-clear");
  }
  if(dispose){
    if(!win.isDestroyed())win.contentView.removeChildView(overlay);
    const w=overlay.webContents;overlay=undefined;ready=undefined;
    if(!w.isDestroyed())w.close({waitForBeforeUnload:false});
  }else expiry=setTimeout(()=>hideMenu(win,true),12000);
}
export function initMenu(win:BrowserWindow){
  win.on("blur",()=>hideMenu(win));
  win.on("resize",()=>hideMenu(win));
  win.on("close",()=>hideMenu(win,true));
  ipcMain.on("menu-pick",(event,id,key)=>{
    if(!current||event.sender!==overlay?.webContents||event.senderFrame!==event.sender.mainFrame||current.id!==id)return;
    const {owner,commands}=current;
    hideMenu(win);
    if(owner.isDestroyed())return;
    owner.focus();commands.get(key)?.();
  });
}
export function invalidateMenu(win:BrowserWindow,w:WebContents){
  if(current?.owner===w)hideMenu(win);
}
export async function showMenu(win:BrowserWindow,w:WebContents,p:ContextMenuParams,view:WebContentsView|undefined,env:Environment){
  // Ignore browser chrome handled by the shell before touching a pending menu.
  if(!view&&!p.isEditable&&!p.selectionText.trim())return;
  hideMenu(win);
  const rows:Row[]=[],commands=new Map<string,()=>void>();
  const item=(key:string,label:string,run:()=>void,enabled=true,hot="",extra="")=>{
    rows.push({key,text:tr(label),enabled,hot,extra});
    if(enabled)commands.set(key,run);
  };
  const sep=()=>{if(rows.length&&rows.at(-1)?.key)rows.push({key:"",text:"",enabled:false,hot:"",extra:""})};
  const bar=!view&&p.isEditable&&p.y>=36&&p.y<88;
  const f=p.editFlags;
  const selected=p.selectionText.trim();
  const id=randomUUID();
  clearTimeout(expiry);
  current={id,owner:w,commands};
  const copy=(value:string)=>()=>void clipboard.writeText(value).catch(()=>{});
  if(view&&web(p.linkURL)){
    item("open","Відкрити у вкладці",()=>env.open(p.linkURL));
    item("link","Копіювати адресу посилання",copy(p.linkURL));
    item("clean","Копіювати чисте посилання",copy(cleanLink(p.linkURL)));
    item("download","Завантажити за посиланням",()=>w.downloadURL(p.linkURL));
    sep();
  }
  if(view&&p.mediaType==="image"){
    if(web(p.srcURL)){
      item("image","Відкрити зображення у вкладці",()=>env.open(p.srcURL));
      item("imageLink","Копіювати адресу зображення",copy(p.srcURL));
      item("saveImage","Зберегти зображення",()=>w.downloadURL(p.srcURL));
    }
    item("copyImage","Копіювати зображення",()=>w.copyImageAt(p.x,p.y),p.hasImageContents);
    sep();
  }
  if(p.isEditable){
    item("emoji","Смайли",()=>{},true,"Win + .");
    for(const icon of ["😀","😄","😂","😉","😊","😍","😎","🤔","🥳","😢","❤️","🔥","👍","👏","🙏","✨","✅","🎉"])
      commands.set(icon,()=>void w.insertText(icon).catch(()=>{}));
    sep();
    item("undo","Скасувати",()=>w.undo(),f.canUndo,"Ctrl + Z");
    if(f.canRedo)item("redo","Повторити",()=>w.redo(),true,"Ctrl + Y");
    sep();
    item("cut","Вирізати",()=>w.cut(),f.canCut,"Ctrl + X");
    item("copy","Копіювати",()=>w.copy(),f.canCopy,"Ctrl + C");
    if(bar){
      const clean=cleanLink(selected||env.address);
      item("clean","Копіювати чисте посилання",copy(clean),!!clean);
    }
    item("paste","Вставити",()=>w.paste(),f.canPaste,"Ctrl + V");
    if(bar){
      const clip=(await clipboard.readText().catch(()=>"")).trim();
      if(current?.id!==id||w.isDestroyed()||win.isDestroyed())return;
      const link=web(clip);
      item("go",link?"Вставити й перейти":"Вставити й шукати",()=>env.go(clip),!!clip,"",link?new URL(clip).hostname:"");
    }
    item("delete","Видалити",()=>w.delete(),f.canDelete||f.canCut,"Del");
    sep();
    item("all","Вибрати все",()=>w.selectAll(),f.canSelectAll,"Ctrl + A");
    if(bar){
      sep();
      item("search","Керувати пошуковими системами",env.manage);
      item("full","Завжди показувати повну URL-адресу",env.mode,true,env.full?"✓":"");
    }
  }else if(selected){
    item("copy","Копіювати",()=>w.copy(),f.canCopy,"Ctrl + C");
    item("find","Шукати виділене",()=>env.search(selected.slice(0,2048)),true,"",selected.slice(0,36));
    item("all","Вибрати все",()=>w.selectAll(),true,"Ctrl + A");
  }else if(!rows.length&&view){
    const h=w.navigationHistory;
    item("back","Назад",()=>h.goBack(),h.canGoBack(),"Alt + ←");
    item("forward","Вперед",()=>h.goForward(),h.canGoForward(),"Alt + →");
    item("reload","Оновити",()=>w.reload(),true,"Ctrl + R");
    sep();
    item("link","Копіювати адресу сторінки",copy(w.getURL()));
    item("clean","Копіювати чисте посилання",copy(cleanLink(w.getURL())),web(w.getURL()));
    if(env.bookmark)item("star",env.saved?"Видалити закладку":"Додати закладку",env.bookmark,true,"Ctrl + D");
    item("print","Друк",()=>w.print());
    item("all","Вибрати все",()=>w.selectAll(),true,"Ctrl + A");
  }
  if(view){
    sep();
    item("inspect","Перевірити елемент",()=>w.inspectElement(p.x,p.y));
    item("tools","DevTools",()=>w.toggleDevTools(),true,"F12");
  }
  const {x,y}=view?.getBounds()||{x:0,y:0};
  present(win,w,id,rows,x+p.x,y+p.y,env);
}
type Action={key:string,text:string,run:()=>void,hot?:string,enabled?:boolean};
export function tabMenu(win:BrowserWindow,x:number,theme:{theme:string,accent:string},items:(Action|null)[],y=39){
  hideMenu(win);
  clearTimeout(expiry);
  const id=randomUUID(),commands=new Map<string,()=>void>();
  const rows=items.map(item=>{
    if(!item)return {key:"",text:"",hot:"",enabled:false,extra:""};
    const {key,text,run,hot="",enabled=true}=item;
    if(enabled)commands.set(key,run);
    return {key,text:tr(text),enabled,hot,extra:""};
  });
  current={id,owner:win.webContents,commands};
  const scale=win.webContents.getZoomFactor();
  present(win,win.webContents,id,rows,x*scale,y*scale,theme);
}
function present(win:BrowserWindow,w:WebContents,id:string,rows:Row[],x:number,y:number,env:{theme:string,accent:string}){
  if(!overlay||overlay.webContents.isDestroyed()){
    overlay=new WebContentsView({webPreferences:{preload:join(__dirname,"context-preload.js"),sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,backgroundThrottling:!process.argv.includes("--bx-test")}});
    overlay.setBackgroundColor("#00000000");
    const menu=overlay.webContents;
    menu.setWindowOpenHandler(()=>({action:"deny"}));
    menu.on("will-navigate",event=>event.preventDefault());
    menu.on("render-process-gone",()=>{if(overlay?.webContents===menu)hideMenu(win,true)});
    ready=menu.loadFile(join(__dirname,"../ui/context.html"));
  }
  const layer=overlay;
  void ready!.then(()=>{
    if(current?.id!==id||win.isDestroyed()||w.isDestroyed())return;
    const [width,height]=win.getContentSize();
    const scale=win.webContents.getZoomFactor(),top=Math.round(36*scale);
    layer.webContents.setZoomFactor(scale);
    layer.setBounds({x:0,y:top,width,height:height-top});
    if(win.contentView.children.at(-1)!==layer){
      if(win.contentView.children.includes(layer))win.contentView.removeChildView(layer);
      win.contentView.addChildView(layer);
    }
    layer.setVisible(true);
    layer.webContents.send("menu-show",{id,rows,x:x/scale,y:(y-top)/scale,theme:env.theme,accent:env.accent});
    layer.webContents.focus();
  }).catch(()=>{if(current?.id===id)hideMenu(win,true)});
}
