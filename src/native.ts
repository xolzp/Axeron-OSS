import {join} from "node:path";

export type Snapshot={pids:number[],commit:number|null,limit:number,peak:number};
export interface Database{
  latestVisit():string|null;
  read(kind:string):string|null;
  replace(kind:string,json:string):void;
  appendVisits(json:string):void;
}
interface Core{
  TabBudget:new()=>{
    reclaimTarget(rows:number[]):number;
    taskReport(samples:number[]):number[];
    measure(pairs:number[]):number;
    processMb(pid:number):number|null;
    sampleMeasured(rows:number[],dock:number,limit:number,now:number):number;
    heaviest(pids:number[],last:number[]):number;
    mb(id:number):number|null;
    sample(rows:number[],dock:number,limit:number,now:number):number;
  };
  tabActions(rows:number[],now:number,enabled:boolean,game:boolean,eco:boolean,minutes:number):number[];
  addressKind(input:string):number;
  mergeLinks(existing:string[],incoming:string[]):string[];
  apiVersion():number;
  compileNetwork(text:string):Buffer;
  completeLists(text:string):boolean;
  basicDecision(url:string,source:string,kind:string,level:number):number;
  Network:new(data:Buffer)=>{decide(url:string,source:string,kind:string,method:string,level:number):number;cosmetics(url:string):string;check(url:string,source:string,type:string,method:string,thirdOnly:boolean):number};
  MemoryJob:new()=>{set(mb:number):void;inspect():Snapshot;commit():number|null};
  Probe:new(mb:number)=>{error:number;release():void};
  LibraryDb:new(path:string)=>Database;
  battery():{percent:number,onBattery:boolean};
  privateWorkingSets(pids:number[]):number[];
  sampleDelay(hidden:boolean,eco:boolean,game:boolean,tabLimit:boolean,busy:boolean,used:number,limit:number):number;
  saving(manual:boolean,auto:boolean,onBattery:boolean,percent:number,threshold:number):boolean;
  gameTarget(enabled:boolean,limit:number):number;
  lifecyclePolicy(age:number,enabled:boolean,game:boolean,eco:boolean,minutes:number):number;
  lifecyclePlan(ages:number[],game:boolean,eco:boolean,minutes:number):number[];
  pressure(used:number,enabled:boolean,limit:number,game:boolean,collecting:boolean,due:boolean):number;
  victim(sizes:number[],last:number[]):number;
  block(host:string,path:string,kind:string,level:number,external:boolean):boolean;
  downloadName(raw:string,prefix:string,occupied:string[]):string;
}
// Loaded exclusively by Electron's main process.
export const core:Core=require(join(__dirname,"browser_x.node"));
if(core.apiVersion()!==1)throw Error("Axeron Browser native module version mismatch");
