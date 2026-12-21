// Windows benchmark. Only a throwaway copy of the compiled app is instrumented.
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.resolve("release-idle-"));
for(const item of ["dist","ui","shield","package.json","icon.ico"])fs.cpSync(item,path.join(dir,item),{recursive:true});
const file=path.join(dir,"dist","main.js");
const js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','"bx-idle-" + require("node:crypto").randomUUID()');
if(!js.includes('"bx-idle-"'))throw Error("Profile hook not found");
const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
const end=js.indexOf("    if (smoke) {",start);
if(start<0||end<start)throw Error("Benchmark hook not found");
async function run(){
  const {app}=require("electron"),fs=require("node:fs");
  if(tabs.some(t=>t.view||t.url)||dock)throw Error("Expected an empty profile");
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const server=require("node:http").createServer((_,res)=>{
    res.writeHead(200,{"content-type":"text/html"});
    res.end("<title>Local test</title><main>"+("<p>Axeron</p>".repeat(500))+"</main>");
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const at=performance.now();
  function sample(name,loadMs){
    const proc=app.getAppMetrics().map(m=>[m.type,Math.round(m.memory.privateBytes/1024),Math.round(m.memory.workingSetSize/1024),m.cpu.percentCPUUsage]);
    const sum=i=>proc.reduce((s,p)=>s+p[i],0);
    fs.appendFileSync("idle.jsonl",JSON.stringify({name,ms:Math.round(performance.now()-at),loadMs,private:sum(1),working:sum(2),commit:applyLimit?.commit(),proc})+"\n");
  }
  await wait(5000);sample("5s");
  await wait(15000);sample("20s");
  await wait(20000);sample("40s");
  const start=performance.now();
  visit(active,"http://127.0.0.1:"+server.address().port+"/");
  await new Promise((resolve,reject)=>{
    active.view.webContents.once("did-finish-load",resolve);
    active.view.webContents.once("did-fail-load",()=>reject(Error("Page load failed")));
  });
  const load=Math.round(performance.now()-start);
  await wait(3000);sample("site",load);
  closeTab(active);
  await wait(6000);sample("closed");
  await wait(30000);sample("closed36");
  server.close();win.close();
}
const injection="if (stress) {await ("+run.toString()+")();return}\n";
fs.writeFileSync(file,js.slice(0,start)+injection+js.slice(end));
for(let i=0;i<Number(process.argv[2]||1);i++){
  const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,timeout:115000,encoding:"utf8"});
  if(r.status!==0)throw Error(r.stderr||String(r.error));
  const lines=fs.readFileSync(path.join(dir,"idle.jsonl"),"utf8").trim().split("\n").slice(-6).map(JSON.parse);
  if(lines.length!==6||lines.at(-1).name!=="closed36")throw Error("Incomplete sample");
  console.log(path.basename(dir),lines.map(x=>[x.name,x.private,x.working,x.commit,x.loadMs]));
}
