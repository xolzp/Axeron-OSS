import {randomUUID} from "node:crypto";
import {join} from "node:path";
import {readFileSync,writeFileSync,renameSync} from "node:fs";

export const endpoint="https://axeron-analytics.axeron-xolzp.workers.dev/beat";
export const heartbeat=600000;
export class Analytics{
  private choice:string;
  private identifier:string;
  private next=0;
  private request?:AbortController;
  enabled=false;
  decided=false;
  constructor(root:string,profile:string,private version:string,private send:typeof fetch=fetch,revision=""){
    this.choice=join(profile,revision?"usage-consent-"+revision+".json":"usage-consent.json");
    this.identifier=join(root,"usage-id");
    try{
      const value=JSON.parse(readFileSync(this.choice,"utf8"));
      this.enabled=value===true;
      this.decided=typeof value==="boolean";
    }catch{}
  }
  choose(value:boolean){
    if(!value)this.stop();
    try{
      writeFileSync(this.choice+".tmp",JSON.stringify(value),{mode:0o600});
      renameSync(this.choice+".tmp",this.choice);
      this.decided=true;
      this.enabled=value;
      this.next=0;
      return true;
    }catch{
      if(!value)this.enabled=false;
      return false;
    }
  }
  stop(){this.request?.abort()}
  async poll(regular:boolean,time=Date.now()){
    if(!this.enabled||!regular){this.stop();return}
    if(this.request||(time<this.next&&this.next-time<=heartbeat))return;
    this.next=time+heartbeat;
    const controller=this.request=new AbortController();
    try{
      let id:string;
      try{id=readFileSync(this.identifier,"utf8")}
      catch{ id=randomUUID();writeFileSync(this.identifier,id,{flag:"wx",mode:0o600}) }
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))return;
      const res=await this.send(endpoint,{method:"POST",redirect:"error",credentials:"omit",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({id,version:this.version}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
      await res.body?.cancel();
    }catch{/* An offline browser must never queue telemetry. */}
    finally{this.request=undefined}
  }
}
