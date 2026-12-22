// Exercise the actual tab, dock and window code in a throwaway compiled copy.
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.resolve("release-video-"));
for(const item of ["dist","ui","shield","package.json","icon.ico"])fs.cpSync(item,path.join(dir,item),{recursive:true});
const file=path.join(dir,"dist","main.js");
const js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','"bx-video-" + require("node:crypto").randomUUID()');
const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
const end=js.indexOf("    if (smoke) {",start);
if(!js.includes('"bx-video-"')||start<0||end<start)throw Error("Test hook missing");
async function run(youtube){
  const assert=require('node:assert/strict'),{once}=require('node:events');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const log=(...args)=>require("fs").appendFileSync("result.txt",args.join(" ")+"\n");
  log("start");
  process.on("uncaughtException",e=>{log(e.stack);require("electron").app.exit(1)});
  const respond=(req,res)=>{
    res.writeHead(200,{"Content-Type":"text/html"});
    res.end('<style>*{margin:0;border:0}video,iframe{width:400px;height:240px}</style><video muted playsinline></video><script>const v=document.querySelector("video");const c=document.createElement("canvas");v.srcObject=c.captureStream(5);setInterval(()=>c.getContext("2d").fillRect(0,0,50,50),200);v.play();function toggle(){(document.fullscreenElement?document.exitFullscreen():v.requestFullscreen()).catch(e=>document.title=e.message)} v.onclick=toggle;document.onkeydown=e=>{if(e.key==="f")toggle()}</script>');
  };
  const server=require("node:http").createServer(respond);
  const embed=require("node:http").createServer(respond);
  for(const s of [server,embed]){s.listen(0,"127.0.0.1");await once(s,"listening")}
  const url="http://127.0.0.1:"+server.address().port+"/";
  const key=(w,keyCode)=>{for(const type of ["keyDown","keyUp"])w.sendInputEvent({type,keyCode})};
  async function click(w,x=60,y=60){
    win.focus();w.focus();
    await w.executeJavaScript("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    await wait(350);
    w.sendInputEvent({type:"mouseMove",x,y});
    await wait(60);
    for(const type of ["mouseDown","mouseUp"])w.sendInputEvent({type,x,y,button:"left",clickCount:1});
    await wait(550);
  }
  async function check(view,full,label){
    const w=view.webContents;
    const html=await w.executeJavaScript("!!document.fullscreenElement");
    const [width,height]=win.getContentSize();
    log(label,html,win.isFullScreen(),JSON.stringify(view.getBounds()),await w.executeJavaScript("document.title"));
    assert.equal(html,full);
    assert.equal(win.isFullScreen(),full);
    if(full)assert.deepEqual(view.getBounds(),{x:0,y:0,width,height});
    else assert(view.getBounds().y>0);
  }
  if(youtube){
    visit(active,"https://www.youtube.com/watch?v=aqz-KE-bpKQ");
    const view=active.view,site=view.webContents;
    await once(site,"dom-ready");
    await wait(4500);
    site.focus();
    site.sendInputEvent({type:"mouseMove",x:200,y:170});
    await site.executeJavaScript("document.addEventListener('click',e=>window.lastClick=e.target.closest('button')?.className||e.target.tagName,true);document.addEventListener('fullscreenerror',()=>window.fullError=true);true");
    for(let i=0;i<40;i++){
      await wait(500);
      const point=await site.executeJavaScript(`(()=>{
        const button=document.querySelector('.ytp-fullscreen-button');
        if(!button)return;
        const r=button.getBoundingClientRect(),x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2);
        if(r.width&&button.contains(document.elementFromPoint(x,y)))return [x,y];
      })()`);
      if(!point)continue;
      log("click",point);
      await click(site,...point);await wait(1000);
      log(await site.executeJavaScript("JSON.stringify([window.lastClick,window.fullError,document.fullscreenEnabled,document.querySelector('video')?.readyState,document.querySelector('.ytp-error-content')?.innerText])"));
      await check(view,true,"YouTube");
      key(site,"Escape");await wait(550);await check(view,false,"YouTube exit");
      log("OK");server.close();embed.close();win.close();return;
    }
    throw Error("YouTube fullscreen control unavailable");
  }
  visit(active,url);
  const v=active.view,w=v.webContents;
  log("loading",url);
  w.on("render-process-gone",(_,d)=>log("renderer",d.reason));
  w.on("enter-html-full-screen",()=>log("entered",win.isFullScreen()));
  w.on("leave-html-full-screen",()=>log("left",win.isFullScreen()));
  await once(w,"dom-ready");
  log("loaded");
  await click(w);await check(v,true,"video click");
  key(w,"Escape");await wait(550);await check(v,false,"Escape");
  key(w,"F");await wait(550);await check(v,true,"F");
  key(w,"F");await wait(550);await check(v,false,"player exit");
  key(w,"F11");await wait(500);assert(win.isFullScreen());
  await click(w);await check(v,true,"video inside F11");
  key(w,"Escape");await wait(500);
  assert(!await w.executeJavaScript("!!document.fullscreenElement"));
  assert(win.isFullScreen(),"Escape should preserve F11");
  key(w,"F11");await wait(500);await check(v,false,"F11 exit");
  await w.executeJavaScript('new Promise(r=>{const f=document.createElement("iframe");f.allowFullscreen=true;f.onload=()=>r(true);f.src="http://127.0.0.1:'+embed.address().port+'/embed";document.body.replaceChildren(f)})');
  await click(w);await check(v,true,"iframe");
  key(w,"Escape");await wait(550);await check(v,false,"iframe exit");
  openDock(url);
  const d=dock.view;await once(d.webContents,"dom-ready");
  await click(d.webContents);await check(d,true,"side panel");
  key(d.webContents,"Escape");await wait(550);await check(d,false,"side panel exit");
  closeDock();layout();
  add("",false,true);visit(active,url);
  const priv=active.view;await once(priv.webContents,"dom-ready");
  await click(priv.webContents);await check(priv,true,"private");
  closeTab(active);await wait(600);assert(!win.isFullScreen());
  log("closed fullscreen tab");
  log("OK");
  server.close();embed.close();win.close();
}
const hook="if(stress){await ("+run.toString()+")("+process.argv.includes("--youtube")+").catch(e=>{require('fs').appendFileSync('result.txt',String(e.stack));require('electron').app.exit(1)});return}\n";
fs.writeFileSync(file,js.slice(0,start)+hook+js.slice(end));
const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,timeout:45000,encoding:"utf8"});
const result=fs.existsSync(path.join(dir,"result.txt"))?fs.readFileSync(path.join(dir,"result.txt"),"utf8"):"";
console.log(result);
if(r.status!==0||!result.includes("\nOK\n"))throw Error(r.stderr||String(r.error));
