import type {WebContents} from "electron";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

const families = new Map([
  ["inter","Inter"], ["manrope","Manrope"], ["lora","Lora"], ["mono","JetBrains Mono"]
]);

// Only target ordinary text. Leave icon classes, passwords and code blocks alone.
const skip = 'pre,code,kbd,samp,svg,math,i,[role="img"],[class*="icon" i],[class*="symbol" i],.fa,.fas,.fab,.far';
const targets = 'body,p,span,a,li,dt,dd,blockquote,strong,b,em,small,label,button,textarea,select,option,input:not([type=password]),h1,h2,h3,h4,h5,h6,td,th,figcaption,summary,legend,article,section,main,div,header,footer,nav';
const rule = ':is('+targets+'):not(:is('+skip+'),:is('+skip+') *)';

async function stylesheet(value:unknown) {
  if(value===null)return "";
  let faces="", family='"Segoe UI"';
  if(value instanceof ArrayBuffer && value.byteLength && value.byteLength<=16*1024*1024){
    family='"Axeron Page Custom"';
    faces='@font-face{font-family:'+family+';src:url(data:application/octet-stream;base64,'+Buffer.from(value).toString("base64")+')}';
  }else if(typeof value==="string" && families.has(value)){
    const dir=join(__dirname,"../ui/fonts");
    const css=await readFile(join(dir,"bundled.css"),"utf8");
    const name=families.get(value)+" Variable";
    family='"Axeron Page '+name+'"';
    for(const block of css.match(/@font-face\s*\{[^}]+\}/g)||[]){
      if(!block.includes("'"+name+"'"))continue;
      const file=block.match(/url\(\.\/([a-z0-9-]+\.woff2)\)/);
      if(!file)continue;
      const data=await readFile(join(dir,file[1]),"base64");
      faces+=block.replace("'"+name+"'",family).replace(file[0],"url(data:font/woff2;base64,"+data+")");
    }
    if(!faces)throw Error("Missing bundled font");
  }else if(value!=="system")return "";
  return faces+rule+'{font-family:'+family+', "Segoe UI", sans-serif !important}';
}

let css="", textSize="", revision=0;

export function configureTextSize(value:unknown,refresh:()=>void){
  if(typeof value!=="number"||!Number.isInteger(value)||(value!==0&&(value<12||value>24)))return;
  // Avoid changing the root size: many sites also use rem for their layout.
  const next=value ? ':is(body,p,li,blockquote,td,dd,dt):not(:is('+skip+'),:is('+skip+') *){font-size:'+value+'px !important}' : "";
  if(next===textSize)return;
  textSize=next;
  refresh();
}
const applied=new WeakMap<WebContents,{key?:string}>();
export async function configureFont(value:unknown,refresh:()=>void){
  const token=++revision;
  const next=await stylesheet(value).catch(()=>"");
  if(token!==revision)return;
  css=next;
  refresh();
}

export async function applySiteFont(w:WebContents){
  if(w.isDestroyed())return;
  const previous=applied.get(w);
  if(!previous&&!css&&!textSize)return;
  const entry:{key?:string}={};
  applied.set(w,entry);
  try{
    if(previous?.key)await w.removeInsertedCSS(previous.key).catch(()=>{});
    if(applied.get(w)!==entry||w.isDestroyed())return;
    if(!css&&!textSize){applied.delete(w);return;}
    if(!/^https?:\/\//i.test(w.getURL()))return;
    entry.key=await w.insertCSS(css+textSize,{cssOrigin:"user"});
    if(applied.get(w)!==entry&&!w.isDestroyed())await w.removeInsertedCSS(entry.key);
  }catch{ /* Tab closed or navigated during style replacement. */ }
}
