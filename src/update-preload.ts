import {ipcRenderer} from "electron";
window.addEventListener("DOMContentLoaded",()=>{
  const button=document.querySelector("button")!;
  button.onclick=()=>window.close();
  ipcRenderer.on("progress",(_,text:string,skip:string,locked:boolean,percent?:number)=>{
    document.querySelector("p")!.textContent=text;
    button.textContent=skip;
    button.disabled=locked;
    const bar=document.querySelector("i")!;
    bar.classList.toggle("fixed",percent!==undefined);
    bar.style.width=percent===undefined?"":percent+"%";
  });
});
