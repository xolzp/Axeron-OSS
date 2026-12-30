// Run on Windows after npm run build. Optionally pass the path to a
// helper compiled from tests/working-set.rs for an independent OS snapshot.
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.resolve("release-game-check-"));
for(const file of ["dist","ui","package.json","icon.ico","shield"])fs.cpSync(file,path.join(dir,file),{recursive:true});
async function probe(){
  const {app}=require("electron"),fs=require("node:fs"),assert=require("node:assert/strict");
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const report=x=>fs.appendFileSync("game.log",JSON.stringify(x)+"\n");
  const server=require("node:http").createServer((_,res)=>{
    res.writeHead(200,{"content-type":"text/html"});
    res.end("<title>Game test</title><script>window.buf=new Uint8Array(12*1024*1024).fill(7);window.count=0;setInterval(()=>window.count++,100)</script>");
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  assert.equal(config.scale,100);
  assert.equal(win.webContents.getZoomFactor(),1);
  const pages=[];
  for(let i=0;i<5;i++){
    add("http://127.0.0.1:"+server.address().port+"/"+i);
    const t=active;
    await new Promise(resolve=>t.view.webContents.once("did-finish-load",resolve));
    pages.push(t);
  }
  const [a,b,pinned,dirty,front]=pages;
  pinned.pinned=true;dirty.dirty=true;
  await sleep(2000);
  function sample(label){
    tick();
    const out={label,ram:residentMB,commit:used,estimated,processes:metrics.length};
    if(process.env.BX_WS){
      const rows=require("node:child_process").execFileSync(process.env.BX_WS,[String(process.pid)],{windowsHide:true,encoding:"utf8"}).trim().split(/\r?\n/).map(s=>s.split(" ").map(Number));
      out.os=Math.round(rows.filter(([pid])=>workingKiB.has(pid)).reduce((n,p)=>n+p[1],0)/1048576);
      assert.ok(Math.abs(out.os-residentMB)<Math.max(12,residentMB*.06),JSON.stringify(out));
    }
    report(out);
  }
  sample("before");gameMode(true);await sleep(4000);
  assert.ok(a.frozen&&b.frozen&&!pinned.frozen&&!dirty.frozen&&!front.frozen);
  gameMode(false);await sleep(1100);
  assert.ok(!a.frozen&&!b.frozen);
  gameMode(true);await sleep(46000);tick();await sleep(1800);
  assert.ok(!a.view&&!b.view&&pinned.view&&dirty.view&&front.view);
  sample("after");
  gameMode(false);dirty.dirty=false;select(a);await sleep(1200);
  assert.ok(a.view&&!a.frozen&&await a.view.webContents.executeJavaScript("window.buf[0]===7"));
  report("PASS");server.close();win.close();
}
const file=path.join(dir,"dist/main.js");
let js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','"bx-game-" + require("node:crypto").randomUUID()');
const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
const end=js.indexOf("    if (smoke) {",start);
if(start<0||end<start||!js.includes("bx-game-"))throw Error("hook missing");
fs.writeFileSync(file,js.slice(0,start)+"if(stress){await ("+probe.toString()+")().catch(e=>{require('node:fs').appendFileSync('game.log',e.stack);require('electron').app.exit(2)});return}\n"+js.slice(end));
const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,timeout:95000,encoding:"utf8",env:{...process.env,BX_WS:process.argv[2]?path.resolve(process.argv[2]):""}});
const log=fs.readFileSync(path.join(dir,"game.log"),"utf8");
console.log(log);if(r.status!==0||!log.includes('"PASS"'))throw Error(r.stderr||"Game check failed");
