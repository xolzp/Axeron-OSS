import {core} from "./native";
export function createJob(){
  const job=new core.MemoryJob();
  return Object.assign((mb:number)=>job.set(mb),{
    commit:()=>job.commit(),inspect:()=>job.inspect(),allocate:(mb:number)=>new core.Probe(mb)
  });
}
