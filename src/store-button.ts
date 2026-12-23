import {ipcRenderer} from "electron";
if(process.isMainFrame&&location.origin==="https://chromewebstore.google.com"){
  let host:HTMLElement|undefined;
  ipcRenderer.on("store-button",(_,id:string,label:string)=>{
    host?.remove();
    if(!id||!document.body)return;
    host=document.createElement("div");
    host.id="axeron-install";
    host.style.cssText="position:fixed;bottom:24px;right:24px;z-index:2147483647";
    const button=document.createElement("button");
    button.textContent=label+" · Axeron Browser";
    button.style.cssText="border:1px solid #ffffff44;border-radius:24px;background:#17171b;color:white;box-shadow:0 3px 16px #0003;font:600 14px Segoe UI;padding:13px 23px;cursor:pointer";
    button.onclick=e=>{if(e.isTrusted)ipcRenderer.send("store-request",id)};
    host.attachShadow({mode:"closed"}).append(button);
    document.body.append(host);
  });
}

 // Never inspect, collect or persist field values. Keep the flag until a
 // new document commits, including when a SPA cancels a form submission.
if(process.isMainFrame){
  const edited=(e:Event)=>{
    if(!e.isTrusted)return;
    const el=e.composedPath()[0];
    if(!(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||
        el instanceof HTMLSelectElement||(el instanceof HTMLElement&&el.isContentEditable)))return;
    ipcRenderer.send("draft-edited");
    window.removeEventListener("input",edited,true);
    window.removeEventListener("change",edited,true);
  };
  window.addEventListener("input",edited,true);
  window.addEventListener("change",edited,true);
}
