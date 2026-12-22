// Run with Electron. Only a temporary session and a local HTTP server are used.
const {app,session,WebContentsView}=require("electron");
const assert=require("node:assert/strict");
const {scheduleIdleCleanup}=require("../dist/idle-cleanup");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const server=require("node:http").createServer((req,res)=>{
  if(req.url==="/worker.js"){
    res.setHeader("Content-Type","application/javascript");
    res.end("self.addEventListener('fetch',()=>{});");
  }else{
    res.setHeader("Content-Type","text/html");
    res.end("<title>Idle test</title>");
  }
});
setTimeout(()=>app.exit(2),40000);
app.whenReady().then(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const url="http://127.0.0.1:"+server.address().port+"/";
  const s=session.fromPartition("test-idle");
  const page=async()=>{
    const view=new WebContentsView({webPreferences:{session:s,sandbox:true}});
    await view.webContents.loadURL(url);
    return view;
  };
  const count=()=>Object.keys(s.serviceWorkers.getAllRunning()).length;
  const first=await page();
  await first.webContents.executeJavaScript("localStorage.test='ok';navigator.serviceWorker.register('/worker.js').then(()=>navigator.serviceWorker.ready).then(()=>true)");
  assert.equal(count(),1);
  first.webContents.close();
  scheduleIdleCleanup(s,()=>true);
  const second=await page();
  await wait(9100);
  assert.equal(count(),1,"worker with an open client");
  second.webContents.close();
  scheduleIdleCleanup(s,()=>true);
  await wait(11500);
  assert.equal(count(),0,"worker after last page closed");
  const third=await page();
  assert(await third.webContents.executeJavaScript("navigator.serviceWorker.getRegistration().then(r=>!!r && localStorage.test==='ok')"));
  third.webContents.close();
  console.log("OK: protected open client, retired worker, retained registration and storage");
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
