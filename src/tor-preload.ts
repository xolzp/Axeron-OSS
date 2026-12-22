import {contextBridge,ipcRenderer} from "electron";
const {messages,lang}=ipcRenderer.sendSync("bx-language");
window.addEventListener("DOMContentLoaded",()=>{document.documentElement.lang=lang});
contextBridge.exposeInMainWorld("tor",{
  text:(key:string)=>messages[key]||key,
  send:(action:string,value:string)=>ipcRenderer.send("tor-command",action,value),
  listen:(fn:Function)=>ipcRenderer.on("tor-state",(_,s)=>fn(s)),
  focus:(fn:Function)=>ipcRenderer.on("tor-focus",()=>fn())
});
