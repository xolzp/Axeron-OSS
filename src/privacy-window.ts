import {BrowserWindow,app} from "electron";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {Choices} from "./privacy";

export async function privacyWindow():Promise<Choices|null>{
  const win=new BrowserWindow({title:"Axeron Browser",width:700,height:760,minWidth:490,minHeight:450,
    backgroundColor:"#101114",show:false,webPreferences:{partition:"privacy-setup",sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false}});
  win.removeMenu();
  const web=win.webContents;
  web.setWindowOpenHandler(()=>({action:"deny"}));
  web.on("will-navigate",e=>e.preventDefault());
  const closed=new Promise<null>(resolve=>win.once("closed",()=>resolve(null)));
  try{
    const policy=readFileSync(app.isPackaged?join(process.resourcesPath,"legal","PRIVACY.md"):join(__dirname,"../PRIVACY.md"),"utf8");
    await win.loadFile(join(__dirname,"../ui/privacy.html"));
    const uk=app.getPreferredSystemLanguages()[0]?.startsWith("uk")??false;
    const answer=web.executeJavaScript(`new Promise(resolve=>{
      document.documentElement.lang=${JSON.stringify(uk?"uk":"en")};
      document.querySelector("pre").textContent=${JSON.stringify(policy)};
      document.querySelector("button").onclick=()=>resolve(Object.fromEntries(Array.from(document.querySelectorAll("input"),i=>[i.id,i.checked])));
    })`);
    win.show();
    return await Promise.race([closed,answer]);
  }finally{if(!win.isDestroyed())win.destroy()}
}
