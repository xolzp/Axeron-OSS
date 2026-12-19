import {app,ipcMain} from "electron";
import {join} from "node:path";
import {readFileSync,writeFileSync,renameSync} from "node:fs";

const catalog:Record<string,Record<string,string>>=JSON.parse(readFileSync(join(__dirname,"../ui/messages.json"),"utf8"));
const languages=["en","uk","ru","es","de"];
export function defaultProfileNames(){return Object.values(catalog["Основний"])}
let selected="auto",system="en",file="";
export function resolveLanguage(locale:string){
  const language=locale.toLowerCase().split(/[-_]/)[0];
  return languages.includes(language)?language:"en";
}
function current(){return selected==="auto"?system:selected}
export function tr(s:string){
  const row=catalog[s.trim().replace(/\s+/g," ")];
  const value=row?.[current()]??row?.en;
  return value?s.replace(/\S[\s\S]*\S|\S/,()=>value):s
}
export function changeLanguage(code:string){
  if(code!=="auto"&&!languages.includes(code))throw Error("Unsupported language");
  writeFileSync(file+".tmp",JSON.stringify(code));
  renameSync(file+".tmp",file);selected=code;
}
export function initLanguage(){
  system=resolveLanguage(app.getPreferredSystemLanguages()[0]||app.getSystemLocale());
  file=join(app.getPath("userData"),"language.json");
  try{
    const value=JSON.parse(readFileSync(file,"utf8"));
    if(languages.includes(value))selected=value
  }catch{}
  ipcMain.on("bx-language",event=>{
    event.returnValue={selected,system,lang:current(),messages:Object.fromEntries(Object.keys(catalog).map(k=>[k,tr(k)]))};
  });
}
