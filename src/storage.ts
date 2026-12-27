import {app} from "electron";
import {join} from "node:path";
import {existsSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import {core,Database} from "./native";

type Kind="history"|"bookmarks"|"downloads";
let db:Database|undefined;
const invalidLegacy=new Set<Kind>();
function database(){
  return db??=new core.LibraryDb(join(app.getPath("userData"),"browser-x.sqlite"));
}
function legacy(kind:Kind){return join(app.getPath("userData"),kind+".json")}

// A missing collection differs from an intentionally empty one. Import once per profile.
export function collection<T>(kind:Kind,defaults:T[]):T[]{
  const stored=database().read(kind);
  if(stored!=null)return JSON.parse(stored);
  const path=legacy(kind);
  if(existsSync(path)){
    try{
      const rows=JSON.parse(readFileSync(path,"utf8"));
      if(!Array.isArray(rows))throw Error("Invalid collection");
      database().replace(kind,JSON.stringify(rows));
      return rows;
    }catch(error){
      // A malformed legacy file must neither prevent startup nor be overwritten.
      if(!(error instanceof SyntaxError)&&!(error instanceof Error&&error.message==="Invalid collection"))throw error;
      invalidLegacy.add(kind);
      return defaults
    }
  }
  database().replace(kind,JSON.stringify(defaults));
  return defaults;
}
export function saveCollection(kind:Kind,rows:unknown[]){
  const json=JSON.stringify(rows);
  database().replace(kind,json);
  // Keep existing 1.2 files consistent on edits and explicit deletions for rollback.
  mirror(kind,json)
}
function mirror(kind:Kind,json:string){
  const path=legacy(kind);
  if(invalidLegacy.has(kind)||!existsSync(path))return;
  writeFileSync(path+".tmp",json);
  renameSync(path+".tmp",path)
}
export function appendVisits(rows:unknown[]){
  database().appendVisits(JSON.stringify(rows))
}
export function latestVisit<T>():T|undefined{
  const row=database().latestVisit();
  if(row==null)return collection<T>("history",[])[0];
  return JSON.parse(row)??undefined;
}
export function mirrorHistory(rows:()=>unknown[]){
  if(existsSync(legacy("history")))mirror("history",JSON.stringify(rows()))
}
