const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),assert=require("node:assert/strict");
const {privacyWindow}=require("../dist/privacy-window");
app.setPath("userData",fs.mkdtempSync(require("node:path").join(app.getPath("temp"),"axeron-privacy-")));
setTimeout(()=>app.exit(2),20000);
app.whenReady().then(async()=>{
  const answer=privacyWindow();
  const [w]=BrowserWindow.getAllWindows();
  await new Promise(resolve=>w.once("show",resolve));
  const run=code=>w.webContents.executeJavaScript(code);
  assert.equal(await run("document.querySelector('pre').textContent"),fs.readFileSync("PRIVACY.md","utf8"));
  assert.deepEqual(await run("Array.from(document.querySelectorAll('input'),x=>x.checked)"),[true,true,false,false]);
  if(process.env.AX_SETUP_CAPTURE)fs.writeFileSync(process.env.AX_SETUP_CAPTURE,(await w.webContents.capturePage()).toPNG());
  await run("document.querySelectorAll('input').forEach(i=>i.checked=false);document.querySelector('button').click()");
  assert.deepEqual(await answer,{updates:false,filters:false,icons:false,ask:false});
  console.log("OK local policy, default choices and full opt-out");
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
