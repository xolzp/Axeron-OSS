import {BrowserWindow,ipcMain,session} from "electron";
import {join} from "node:path";
import {randomUUID} from "node:crypto";

type Request={title:string,detail:string,ok:string,mode?:"new"|"password",choices?:{id:string,name:string}[],selected?:string,pin?:boolean,until?:number,welcome?:boolean};
let showing=false;
export function ask(parent:BrowserWindow,request:Request,hidden=false):Promise<string|null>{
  if(showing||parent.isDestroyed())return Promise.resolve(null);
  showing=true;
  const login=!parent.isVisible();
  const visible=!hidden&&!process.argv.includes("--bx-test");
  const w=new BrowserWindow({...(login?{}:{parent,modal:true}),title:"Axeron Browser",center:true,frame:false,show:visible&&login,width:request.welcome?548:468,height:request.welcome?600:request.mode==="new"?540:440,resizable:false,backgroundColor:request.welcome?"#10171c":"#ffffff",
    webPreferences:{session:session.fromPartition("bx-dialog",{cache:false}),preload:join(__dirname,"prompt-preload.js"),sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,spellcheck:false}});
  w.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  w.webContents.on("will-navigate",e=>e.preventDefault());
  return new Promise(resolve=>{
    let value:string|null=null;
    const channel="response-"+randomUUID();
    ipcMain.once(channel,(e,result)=>{
      if(e.sender===w.webContents&&typeof result==="string")value=result;
      w.destroy()
    });
    w.once("closed",()=>{ipcMain.removeAllListeners(channel);showing=false;resolve(value)});
    w.loadFile(join(__dirname,"../ui/prompt.html")).then(()=>{
      if(!w.isDestroyed()){
        w.webContents.send("prompt",request,channel);
        if(visible){w.show();w.focus()}
      }
    }).catch(()=>{if(!w.isDestroyed())w.destroy()})
  })
}
