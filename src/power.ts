import koffi=require("koffi");
const status=process.platform==="win32"?koffi.load("kernel32.dll").func("int GetSystemPowerStatus(void *)"):null;
export function battery(){
  const buf=Buffer.alloc(12);
  if(!status?.(buf)||buf[2]>100||buf[1]===128)return {percent:null,onBattery:false};
  return {percent:buf[2],onBattery:buf[0]===0};
}
export function saving(cfg:{eco:boolean,autoEco:boolean,threshold:number},power:ReturnType<typeof battery>){
  return cfg.eco||(cfg.autoEco&&power.onBattery&&power.percent!==null&&power.percent<=cfg.threshold);
}
