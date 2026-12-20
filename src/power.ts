import {core} from "./native";
export function battery(){
  const {percent,onBattery}=core.battery();
  return {percent:percent<0?null:percent,onBattery}
}
export function saving(cfg:{eco:boolean,autoEco:boolean,threshold:number},power:ReturnType<typeof battery>){
  return core.saving(cfg.eco,cfg.autoEco,power.onBattery,power.percent??-1,cfg.threshold)
}
