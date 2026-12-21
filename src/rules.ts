import {createHash} from "node:crypto";
import {core} from "./native";

export function decode(data:Buffer){
  const body=data.subarray(32);
  if(!createHash("sha256").update(body).digest().equals(data.subarray(0,32)))throw Error("Damaged filter snapshot");
  return {network:new core.Network(body)}
}

export function compileRules(text:string){
  if(!core.completeLists(text))throw Error("Incomplete lists");
  const body=core.compileNetwork(text);
  const data=Buffer.concat([createHash("sha256").update(body).digest(),body]);
  const {network}=decode(data);
  if(!network.cosmetics("https://example.org/"))throw Error("Missing cosmetic rules");
  const test=(host:string)=>network.check("https://"+host+"/test.js","https://example.org/","script","GET",true)===1;
  if(!["ads.yahoo.com","adroll.com","track.adform.net"].some(test)||test("cdn.example.org"))throw Error("Filter check failed");
  return data
}
