import {Session,WebContentsView,webContents} from "electron";

// Chromium normally keeps site workers running for a while after the last page.
// Only retire workers that were already present at close and still have no pages.
let pending:NodeJS.Timeout|undefined;
export function scheduleIdleCleanup(s:Session,idle:()=>boolean){
  clearTimeout(pending);
  const snapshot=Object.entries(s.serviceWorkers.getAllRunning())
    .filter(([,w])=>/^https?:\/\//i.test(w.scope)&&/^https?:\/\//i.test(w.scriptUrl));
  if(!snapshot.length)return;
  pending=setTimeout(()=>void retire().catch(()=>{}),8000);
  async function retire(){
    const unused=(self?:Electron.WebContents)=>idle()&&!webContents.getAllWebContents()
      .some(w=>w!==self&&!w.isDestroyed()&&w.session===s);
    if(!unused())return;
    const current=s.serviceWorkers.getAllRunning();
    const remaining=snapshot.filter(([id,w])=>current[+id]?.scope===w.scope&&current[+id]?.renderProcessId===w.renderProcessId);
    if(!remaining.length)return;
    // A blank, isolated target scopes the DevTools commands to this partition.
    // Do not unregister workers, delete site data or attach to an open page.
    const view=new WebContentsView({webPreferences:{session:s,sandbox:true,contextIsolation:true,nodeIntegration:false}});
    const w=view.webContents;
    const close=()=>{if(!w.isDestroyed())w.close({waitForBeforeUnload:false})};
    const timeout=setTimeout(close,3000);
    try{
      await w.loadURL("about:blank");
      w.debugger.attach();
      await w.debugger.sendCommand("ServiceWorker.enable");
      for(const [versionId] of remaining){
        if(!unused(w))break;
        await w.debugger.sendCommand("ServiceWorker.stopWorker",{versionId});
      }
    }finally{
      clearTimeout(timeout);
      close();
    }
  }
}
