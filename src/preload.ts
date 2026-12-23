import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld("locale",ipcRenderer.sendSync("bx-language"));
contextBridge.exposeInMainWorld("browserX", {
  send: (action: string, value: unknown) =>
    ipcRenderer.send("action", action, value),
  listen: (fn: Function) => ipcRenderer.on("update", (_, data) => fn(data)),
  tasks:(fn:Function)=>ipcRenderer.on("tasks",(_,data)=>fn(data)),
  dockWidth:(fn:Function)=>ipcRenderer.on("dock-width",(_,width)=>fn(width)),
  manage: (fn: Function) => ipcRenderer.on("scroll-addons", () => fn()),
  category: (fn: (key:string)=>void) => ipcRenderer.on("category",(_,key)=>fn(key)),
  profiles: (fn: Function) => ipcRenderer.on("profiles", () => fn()),
  searchSettings:(fn:Function)=>ipcRenderer.on("search-settings",()=>fn()),
  addressMode:(fn:Function)=>ipcRenderer.on("address-mode",(_,full)=>fn(full)),
});
