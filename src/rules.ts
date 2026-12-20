import {FiltersEngine} from "@ghostery/adblocker";
import {createHash} from "node:crypto";
import {core} from "./native";

export function decode(data:Buffer){
  const body=data.subarray(32);
  if(!createHash("sha256").update(body).digest().equals(data.subarray(0,32)))throw Error("Damaged filter snapshot");
  const end=body.readUInt32LE()+4;
  if(end<=4||end>=body.length)throw Error("Invalid snapshot");
  return {
    network:new core.Network(body.subarray(4,end)),
    // Ghostery builds Uint32Array views directly over this buffer.
    css:FiltersEngine.deserialize(body.subarray(Math.ceil(end/4)*4))
  }
}

export function compileRules(text:string){
  const lines=text.split("\n");
  const cosmetic=lines.filter(line=>/#(?:@?[$?%]?)#/.test(line)).join("\n");
  const css=FiltersEngine.parse(cosmetic,{loadExtendedSelectors:false,integrityCheck:true});
  if(css.getFilters().cosmeticFilters.length<5000||
    lines.filter(line=>line&&!/^[![]/.test(line)&&!line.includes("#")).length<30000)throw Error("Incomplete lists");
  const bytes=core.compileNetwork(text);
  const size=Buffer.alloc(4);
  size.writeUInt32LE(bytes.length);
  const body=Buffer.concat([size,bytes,Buffer.alloc((4-bytes.length%4)%4),css.serialize()]);
  const data=Buffer.concat([createHash("sha256").update(body).digest(),body]);
  const {network}=decode(data);
  const test=(host:string)=>network.check("https://"+host+"/test.js","https://example.org/","script","GET",true)===1;
  if(!["ads.yahoo.com","adroll.com","track.adform.net"].some(test)||test("cdn.example.org"))throw Error("Filter check failed");
  return data
}
