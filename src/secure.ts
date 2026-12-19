import {contextBridge,ipcRenderer} from "electron";
contextBridge.exposeInMainWorld("locale",ipcRenderer.sendSync("bx-language"));
contextBridge.exposeInMainWorld("disk",{
  guard:(action:string)=>ipcRenderer.invoke("vault-guard",action),
  read:()=>ipcRenderer.invoke("vault-file"),
  save:(data:unknown)=>ipcRenderer.invoke("vault-file",data)
});
