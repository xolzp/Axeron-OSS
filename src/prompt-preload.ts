import {contextBridge,ipcRenderer} from "electron";
contextBridge.exposeInMainWorld("locale",ipcRenderer.sendSync("bx-language"));
contextBridge.exposeInMainWorld("request",(fn:Function)=>ipcRenderer.once("prompt",(_,options,channel)=>fn(options,(value:string)=>ipcRenderer.send(channel,value))));
