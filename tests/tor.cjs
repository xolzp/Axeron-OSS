// Run with Electron on Windows. --live contacts the Tor Project and starts a temporary Tor client.
const {app,BrowserWindow,session}=require("electron");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const dir=fs.mkdtempSync(path.join(app.getPath("temp"),"axeron-tor-test-"));
app.setPath("userData",dir);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const timer=setTimeout(()=>app.exit(2),520000);
app.whenReady().then(async()=>{
  let torProcess;
  const cp=require("node:child_process"),spawn=cp.spawn;
  cp.spawn=(file,...args)=>{
    const child=spawn(file,...args);
    if(path.basename(file)==="tor.exe"&&file.startsWith(dir+path.sep))torProcess=child;
    return child;
  };
  const {openTor,route}=require("../dist/tor");
  require("../dist/language").initLanguage();
  const s=session.fromPartition("tor-offline");
  await route(s,1);
  const server=require("node:http").createServer((_,res)=>res.end("unexpected direct connection"));
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  try{
    await assert.rejects(s.fetch("http://127.0.0.1:"+server.address().port+"/",{signal:AbortSignal.timeout(5000)}));
  }finally{server.close()}
  console.log("Offline proxy blocked loopback");
  if(!process.argv.includes("--live"))return;
  const owner=new BrowserWindow({show:false});
  const win=openTor(owner);
  let previous="";
  while(!win.isDestroyed()){
    await wait(1000);
    const label=await win.webContents.executeJavaScript("document.querySelector('output')?.textContent");
    if(label!==previous){previous=label;console.log(label)}
    if(!await win.webContents.executeJavaScript("document.querySelector('input').disabled"))break;
    if(/блок|blocked|bloqu|gesperrt/i.test(label))throw Error("Connection failed");
  }
  const w=win.contentView.children.at(-1).webContents;
  assert(!w.session.isPersistent());
  assert.equal(w.getWebRTCIPHandlingPolicy(),"disable_non_proxied_udp");
  assert.equal((await (await w.session.fetch("https://check.torproject.org/api/ip")).json()).IsTor,true);
  console.log("Verified Tor exit and ephemeral partition");
  const proxy=await w.session.resolveProxy("https://example.org/");
  assert.match(proxy,/^SOCKS5 127\.0\.0\.1:/);
  if(process.argv.includes("--disconnect")){
    assert(torProcess);
    torProcess.kill();
    await wait(1600);
    assert(w.isDestroyed());
    assert(await win.webContents.executeJavaScript("document.querySelector('input').disabled"));
    console.log("Client stopped, page closed and navigation disabled");
  }
  win.close();await wait(1000);
  const socket=require("node:net").connect(+proxy.split(":").at(-1),"127.0.0.1");
  await new Promise((resolve,reject)=>{socket.once("error",resolve);socket.once("connect",()=>reject(Error("Tor still listening")))});
  console.log("Tor listener closed");
}).then(()=>{clearTimeout(timer);app.exit(0)}).catch(e=>{console.error(e);app.exit(1)});
