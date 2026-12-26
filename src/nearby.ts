import {createServer,Socket} from "node:net";
import {networkInterfaces} from "node:os";
import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";

export type Bundle={marks:string[],tabs:string[]};
const maxBytes=1024*1024;

export function localAddresses(){
  return Object.values(networkInterfaces()).flatMap(list=>list||[]).filter(info=>
    info.family==="IPv4"&&!info.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(info.address)
  ).map(info=>info.address);
}
export function validLink(raw:unknown):raw is string {
  if(typeof raw!=="string"||raw.length>4096||/[\x00-\x20\\]/.test(raw))return false;
  try{
    const u=new URL(raw);
    return /^https?:\/\//i.test(raw)&&!!u.hostname&&!u.username&&!u.password;
  }catch{return false}
}
function links(a:unknown){
  if(!Array.isArray(a)||a.length>500||!a.every(validLink))throw Error("Invalid list");
  return [...new Set<string>(a.map(x=>new URL(x).href))];
}
function checked(data:Bundle){
  return {marks:links(data.marks),tabs:links(data.tabs)};
}
// A pairing session accepts one authenticated exchange. Direction labels keep
// requests and replies distinct. No plaintext, token or history is logged.
export function listen(host:string,local:()=>Bundle,receive:(data:Bundle)=>void,notify:(status:string)=>void){
  const key=randomBytes(16);
  let stopped=false, used=false;
  const sockets=new Set<Socket>();
  const server=createServer({allowHalfOpen:true},s=>{
    if(stopped||used||sockets.size>=4){s.destroy();return}
    sockets.add(s);
    const deadline=setTimeout(()=>s.destroy(),12000);
    s.once("close",()=>{clearTimeout(deadline);sockets.delete(s)});
    s.on("error",()=>s.destroy());
    let total=0;
    const chunks:Buffer[]=[];
    s.on("data",(chunk:Buffer)=>{
      total+=chunk.length;
      if(total>maxBytes){s.destroy();return}
      chunks.push(chunk);
    });
    s.once("end",()=>{
      if(stopped||used||total<29||total>maxBytes){s.destroy();return}
      try{
        const data=Buffer.concat(chunks);
        const d=createDecipheriv("aes-128-gcm",key,data.subarray(0,12));
        d.setAAD(Buffer.from("axeron-1/android"));
        d.setAuthTag(data.subarray(-16));
        const plain=Buffer.concat([d.update(data.subarray(12,-16)),d.final()]);
        const incoming=checked(JSON.parse(plain.toString("utf8")));
        const iv=randomBytes(12);
        const c=createCipheriv("aes-128-gcm",key,iv);
        c.setAAD(Buffer.from("axeron-1/windows"));
        const packet=Buffer.concat([iv,c.update(JSON.stringify(checked(local())),"utf8"),c.final(),c.getAuthTag()]);
        if(packet.length>maxBytes)throw Error("Too large");
        receive(incoming);
        used=true;
        s.end(packet,()=>finish("done"));
        s.once("close",()=>finish("done"));
      }catch{s.destroy()}
    });
  });
  const timeout=setTimeout(()=>finish("expired"),180000);
  function finish(status:string){
    if(stopped)return;
    stopped=true;clearTimeout(timeout);
    key.fill(0);server.close();
    for(const s of sockets)s.destroy();
    notify(status);
  }
  server.on("error",()=>finish("error"));
  server.listen(0,host,()=>{
    if(stopped){server.close();return}
    const address=server.address();
    if(address&&typeof address!=="string")notify(host+":"+address.port+"/"+key.toString("base64url"));
  });
  return ()=>finish("idle");
}
