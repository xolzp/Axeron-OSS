import {contextBridge,ipcRenderer} from "electron";
contextBridge.exposeInMainWorld("popup",{
  listen:(fn:Function)=>ipcRenderer.on("menu-show",(_,data)=>fn(data)),
  clear:(fn:Function)=>ipcRenderer.on("menu-clear",()=>fn()),
  pick:(id:string,key:string)=>ipcRenderer.send("menu-pick",id,key)
});
