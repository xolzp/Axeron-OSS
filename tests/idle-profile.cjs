// Run from the repo root with an earlier packaged app.asar as the first argument.
const fs=require("node:fs"),path=require("node:path"),asar=require("@electron/asar");
const {spawnSync}=require("node:child_process"),{randomUUID}=require("node:crypto");
const root=fs.mkdtempSync(path.resolve("release-perfcheck-"));
const dirs=["base","next"].map(label=>path.join(root,label));
asar.extractAll(path.resolve(process.argv[2]),dirs[0]);
for(const file of ["dist","ui","package.json","icon.ico","shield"])fs.cpSync(file,path.join(dirs[1],file),{recursive:true});
async function probe(){
  const {app}=require("electron"),fs=require("node:fs");
  const ready=Date.now()-Number(process.env.BX_START);
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  // Exercise history access and release before measuring the minimized browser.
  openHistory();await sleep(900);
  const entries=await win.webContents.executeJavaScript("document.querySelectorAll('#visits .entry').length");
  if(!entries)throw Error("history unavailable");
  closeTab(active);await sleep(400);
  win.minimize();await sleep(1600);
  if(!win.isMinimized())throw Error("minimize failed");
  const sample=()=>app.getAppMetrics().reduce((s,p)=>({
    cpu:s.cpu+p.cpu.cumulativeCPUUsage,
    memory:s.memory+p.memory.privateBytes/1024
  }),{cpu:0,memory:0});
  const start=sample(),n=global.samples;
  await sleep(10200);
  if(!win.isMinimized())throw Error("Window was restored during test");
  const end=sample();
  const result={ready,entries,mb:Math.round(end.memory),cpuMs:Math.round(1000*(end.cpu-start.cpu)),ticks:global.samples-n};
  if(!Number.isFinite(result.cpuMs)||!result.mb)throw Error("metrics unavailable");
  fs.writeFileSync("result.json",JSON.stringify(result));
  win.close();
}
for(const dir of dirs){
  const file=path.join(dir,"dist/main.js");
  let js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','process.env.BX_DATA')
    .replace("function tick() {","function tick() {global.samples=(global.samples||0)+1;");
  const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
  const end=js.indexOf("    if (smoke) {",start);
  if(start<0||end<start||!js.includes("process.env.BX_DATA"))throw Error("hook failed");
  fs.writeFileSync(file,js.slice(0,start)+"if(stress){await ("+probe.toString()+")().catch(e=>{require('node:fs').writeFileSync('probe-error.txt',e.stack);require('electron').app.exit(2)});return}\n"+js.slice(end));
}
const core=require("../dist/browser_x.node");
for(let i=0;i<Number(process.argv[3]||3);i++)for(const k of [i%2,1-i%2]){
  const dir=dirs[k],name="bx-perf-"+randomUUID(),profile=path.join(require("node:os").tmpdir(),name);
  fs.mkdirSync(profile);
  const db=new core.LibraryDb(path.join(profile,"browser-x.sqlite"));
  db.replace("history",JSON.stringify(Array.from({length:1000},(_,n)=>({url:"https://example.org/"+n+"?q="+"a".repeat(350),title:"Title "+n,time:n}))));
  db.replace("downloads",JSON.stringify(Array.from({length:200},(_,n)=>({id:String(n),private:false,path:"C:/example/"+n,name:"File"+n,state:"completed"}))));
  const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,encoding:"utf8",timeout:45000,env:{...process.env,BX_DATA:name,BX_START:String(Date.now())}});
  if(r.status!==0){
    const error=path.join(dir,"probe-error.txt");
    throw Error(fs.existsSync(error)?fs.readFileSync(error,"utf8"):JSON.stringify([r.status,r.signal,r.stderr,r.stdout,r.error]));
  }
  console.log(path.basename(dir),fs.readFileSync(path.join(dir,"result.json"),"utf8"));
}
