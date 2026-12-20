import {readFileSync,writeFileSync,renameSync} from "node:fs";
import {join} from "node:path";

export const interval = 72 * 60 * 60 * 1000;
export class UpdatePolicy {
  mode: "launch"|"threeDays" = "launch";
  checked = 0;
  attempted = "";
  private file:string;
  constructor(root:string){
    this.file=join(root,"update-policy.json");
    try{
      const data=JSON.parse(readFileSync(this.file,"utf8"));
      if(data.mode==="threeDays")this.mode=data.mode;
      if(Number.isSafeInteger(data.checked)&&data.checked>0)this.checked=data.checked;
      if(typeof data.attempted==="string")this.attempted=data.attempted;
    }catch{}
  }
  due(now=Date.now()){
    return this.mode==="launch" || !this.checked || now<this.checked || now-this.checked>=interval;
  }
  save(change:Partial<Pick<UpdatePolicy,"mode"|"checked"|"attempted">>){
    const {mode,checked,attempted}={...this,...change};
    try{
      writeFileSync(this.file+".tmp",JSON.stringify({mode,checked,attempted}),{mode:0o600});
      renameSync(this.file+".tmp",this.file);
      Object.assign(this,{mode,checked,attempted});
      return true;
    }catch{return false}
  }
}
