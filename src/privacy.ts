import {randomUUID} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export type Choices={updates:boolean,filters:boolean,icons:boolean,ask:boolean};
export const defaults:Choices={updates:true,filters:true,icons:false,ask:false};
function parse(raw:string):Choices{
  const data=JSON.parse(raw);
  const result={...defaults};
  for(const key of Object.keys(result) as (keyof Choices)[]){
    if(typeof data?.[key]!=="boolean")throw Error("Invalid privacy preference");
    result[key]=data[key];
  }
  return result;
}
export class Privacy{
  choices={...defaults};
  revision="";
  constructor(private dir:string){}
  load(){
    const pending=join(this.dir,"install.json");
    if(existsSync(pending)){
      const choices=parse(readFileSync(pending,"utf8"));
      this.initialize(choices);
      unlinkSync(pending);
      return true;
    }
    try{
      const raw=readFileSync(join(this.dir,"privacy.json"),"utf8");
      const revision=JSON.parse(raw).revision;
      if(!/^[0-9a-f-]{36}$/.test(revision))return false;
      this.choices=parse(raw);
      this.revision=revision;
      return true;
    }catch{return false}
  }
  initialize(value:Choices){
    this.revision=randomUUID();
    this.save(value);
  }
  save(value:Choices){
    const choices=parse(JSON.stringify(value));
    mkdirSync(this.dir,{recursive:true});
    const file=join(this.dir,"privacy.json");
    writeFileSync(file+".tmp",JSON.stringify({...choices,revision:this.revision}));
    renameSync(file+".tmp",file);
    this.choices=choices;
  }
}
