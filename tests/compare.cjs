// Run from repo root after build. See BENCHMARK.md.
const fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dir=fs.mkdtempSync(path.resolve('release-compare-'));
const chrome=process.argv[2]==='chrome',local=process.argv[3]==='local';
const hosts='www.wikipedia.org www.python.org www.mozilla.org www.iana.org www.w3.org www.gnu.org www.rust-lang.org nodejs.org www.debian.org www.kernel.org www.php.net www.postgresql.org www.sqlite.org www.openstreetmap.org www.bbc.com github.com developer.mozilla.org www.microsoft.com www.youtube.com www.google.com'.split(' ');
const helper=path.resolve(process.env.AX_WS||'working-set.exe');
const output=(...args)=>console.log(path.basename(dir),...args);
const server=require('node:http').createServer((req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html'});
  res.end('<title>Local page</title>'+'<p>Axeron</p>'.repeat(500));
});
async function scenario(urls){
  const fs=require('fs'),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const done=new Set(),ok=new Set();
  prefs.enabled=false;configure();
  function mark(stage){
    const processes=require('electron').app.getAppMetrics().map(m=>[m.pid,m.type]);
    const workers=Object.keys(require('electron').session.fromPartition(partition).serviceWorkers.getAllRunning()).length;
    fs.writeFileSync(stage+'.json',JSON.stringify({done:done.size,ok:ok.size,live:tabs.filter(t=>t.view).length,blocked,workers,processes}));
  }
  if(active.url||tabs.length!==1)throw Error('restored tabs');
  await wait(10000);mark('idle');
  await wait(500);
  for(const [i,url] of urls.entries()){
    const start=performance.now();
    if(i)add(url);else visit(active,url);
    const w=active.view.webContents;
    w.once('did-navigate',(_,__,code)=>{if(code>=200&&code<400)ok.add(i)});
    w.once('did-finish-load',()=>{
      done.add(i);
      if(!i)fs.writeFileSync('first.txt',String(Math.round(performance.now()-start)));
    });
    await wait(urls.length===1?2500:2300);
  }
  if(urls.length>1)await wait(20000);
  mark('loaded');await wait(900);
  if(urls.length>1){
    for(const t of [...tabs])closeTab(t);
    await wait(20000);mark('closed');await wait(25000);mark('idle45');await wait(900);
  }
  win.close();
}
function sample(child,stage){
  const rows=execFileSync(helper,[String(child.pid)],{encoding:'utf8'}).trim().split(/\r?\n/).map(l=>l.split(' ').map(Number));
  if(!rows.some(r=>r[0]===child.pid))throw Error('browser not running');
  const mb=i=>Math.round(rows.reduce((s,r)=>s+r[i],0)/1048576);
  fs.writeFileSync(path.join(dir,stage+'.memory.json'),JSON.stringify(rows));
  output(stage,{privateWorkingMiB:mb(1),workingMiB:mb(2),commitMiB:mb(3),processes:rows.length});
}
async function axeron(urls){
  for(const item of ['dist','ui','shield','package.json','icon.ico'])fs.cpSync(item,path.join(dir,item),{recursive:true});
  const file=path.join(dir,'dist','main.js');
  const js=fs.readFileSync(file,'utf8').replace('"bx-load-" + process.pid','"bx-test-" + require("node:crypto").randomUUID()');
  const start=js.indexOf('    if (stress) {',js.indexOf('restoreTabs();')),end=js.indexOf('    if (smoke) {',start);
  if(start<0||end<start||!js.includes('randomUUID()'))throw Error('benchmark hook missing');
  fs.writeFileSync(file,js.slice(0,start)+'if(stress){await ('+scenario.toString()+')('+JSON.stringify(urls)+');return}\n'+js.slice(end));
  const child=spawn(require('electron'),[dir,'--bx-20'],{cwd:dir,stdio:'ignore'});
  const seen=new Set();
  for(let i=0;i<3600&&child.exitCode===null;i++){
    for(const stage of ['idle','loaded','closed','idle45']){
      const p=path.join(dir,stage+'.json');
      if(!seen.has(stage)&&fs.existsSync(p)){
        sample(child,stage);seen.add(stage);
        const {processes,...stats}=JSON.parse(fs.readFileSync(p,'utf8'));
        output(stats);
      }
    }
    await wait(50);
  }
  if(child.exitCode===null)child.kill();
  if(child.exitCode!==0||!seen.has('loaded'))throw Error('incomplete run');
  const p=path.join(dir,'first.txt');
  output('first ms',fs.existsSync(p)?fs.readFileSync(p,'utf8'):'timeout');
}
async function google(urls){
  const child=spawn(process.env.AX_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--user-data-dir='+dir,'--no-first-run','--no-default-browser-check','--window-size=1220,800','--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
  const file=path.join(dir,'DevToolsActivePort');
  for(let i=0;i<200&&!fs.existsSync(file);i++)await wait(100);
  const [port,route]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  const ws=new WebSocket('ws://127.0.0.1:'+port+route);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let id=0,first,start;const pending=new Map(),ok=new Set(),done=new Set(),targets=[];
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}));
  });
  ws.onmessage=e=>{
    const m=JSON.parse(e.data),p=pending.get(m.id);
    if(p){pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result)}
    if(m.method==='Page.loadEventFired'){done.add(m.sessionId);if(m.sessionId===first)output('first ms',Math.round(performance.now()-start))}
    if(m.method==='Network.responseReceived'&&m.params.type==='Document'&&m.params.response.status>=200&&m.params.response.status<400)ok.add(m.sessionId);
  };
  try{
    output((await send('Browser.getVersion')).product);
    await wait(10000);sample(child,'idle');await wait(500);
    for(const [i,url] of urls.entries()){
      const targetId=i?(await send('Target.createTarget',{url:'about:blank'})).targetId:(await send('Target.getTargets')).targetInfos.find(t=>t.type==='page').targetId;
      targets.push(targetId);
      const {sessionId:s}=await send('Target.attachToTarget',{targetId,flatten:true});
      await send('Page.enable',{},s);await send('Network.enable',{},s);
      if(!i){first=s;start=performance.now()}
      void send('Page.navigate',{url},s).catch(()=>{});
      await wait(local?2500:2300);
    }
    if(!local)await wait(20000);
    sample(child,'loaded');output({done:done.size,ok:ok.size,pages:(await send('Target.getTargets')).targetInfos.filter(t=>t.type==='page').length});
    if(!local){
      await send('Target.createTarget',{url:'about:blank'});
      for(const targetId of targets)await send('Target.closeTarget',{targetId});
      await wait(20000);sample(child,'closed');await wait(25000);sample(child,'idle45');
    }
  }finally{ws.send(JSON.stringify({id:++id,method:'Browser.close'}));ws.close()}
}
(async()=>{
  if(local)await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{await (chrome?google:axeron)(local?['http://127.0.0.1:'+server.address().port+'/']:hosts.map(h=>'https://'+h+'/'))}
  finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
