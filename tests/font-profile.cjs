// After npm run build, run node tests/font-profile.cjs on Windows.
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.resolve("release-font-check-"));
for(const item of ["dist","ui","package.json","icon.ico","shield"])fs.cpSync(item,path.join(dir,item),{recursive:true});
async function probe(){
  const fs=require("node:fs"),assert=require("node:assert/strict");
  const w=win.webContents, run=code=>w.executeJavaScript(code,true);
  openPanel("look");
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  async function state(action=""){
    await run(action+";void 0");
    for(let i=0;i<100 && await run("uiFont.disabled");i++)await sleep(40);
    return run("[uiFont.value,uiFont.length,getComputedStyle(document.body).fontFamily,fontStatus.textContent,fontRemove.hidden,uiFont.disabled]");
  }
  await sleep(450);
  assert.ok(await run("fontCard.offsetWidth>0"));
  if(process.env.BX_STEP==="install"){
    const menu=new (require("electron").WebContentsView)();
    await menu.webContents.loadFile("ui/context.html");
    const menuFamily=()=>menu.webContents.executeJavaScript("getComputedStyle(document.body).fontFamily");
    assert.ok(await run("getComputedStyle(fontAdd).color===getComputedStyle(fontAdd.querySelector('span')).color"));
    for(const [id,name] of [["inter","Inter"],["mono","JetBrains Mono"],["manrope","Manrope"],["lora","Lora"]]){
      const s=await state("uiFont.value='"+id+"';uiFont.dispatchEvent(new Event('change'))");
      assert.ok(s[2].includes(name),JSON.stringify(s));
      assert.ok(await run("document.fonts.load('16px \""+name+" Variable\"','ҐЇAx').then(f=>f.length>=2)"));
    }
    await sleep(350);
    assert.match(await menuFamily(),/Lora/);
    fs.writeFileSync("preview.png",(await w.capturePage()).toPNG());
    const upload=data=>state("(()=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('"+data+"'),c=>c.charCodeAt(0))],'Demo.woff2'));fontFile.files=dt.files;fontFile.dispatchEvent(new Event('change'))})()");
    const bad=await upload("AAAA");
    assert.ok(bad[0]==="lora"&&bad[3],JSON.stringify(bad));
    const data=fs.readFileSync("ui/fonts/inter-latin-wght-normal.woff2").toString("base64");
    for(let i=0;i<2;i++){
      const s=await upload(data);
      assert.ok(s[1]===6&&s[2].includes("Axeron Custom")&&!s[4]&&!s[5],JSON.stringify(s));
    }
    await sleep(350);
    assert.match(await menuFamily(),/Axeron Custom/);
    menu.webContents.close();
  }else if(process.env.BX_STEP==="restart"){
    const s=await state();
    assert.ok(s[1]===6&&s[2].includes("Axeron Custom"),JSON.stringify(s));
    assert.equal((await state("fontReset.click()"))[0],"system");
    await state("uiFont.selectedIndex=5;uiFont.dispatchEvent(new Event('change'))");
    assert.equal((await state("fontRemove.click()"))[1],6);
    assert.deepEqual((await state("fontRemove.click()")).slice(0,2),["system",5]);
  }else assert.deepEqual((await state()).slice(0,2),["system",5]);
  fs.appendFileSync("font.log",process.env.BX_STEP+" PASS\n");
  win.close();
}
const file=path.join(dir,"dist/main.js");
let js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','process.env.BX_FONT_PROFILE');
const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
const end=js.indexOf("    if (smoke) {",start);
if(start<0||end<start||!js.includes("BX_FONT_PROFILE"))throw Error("hook missing");
fs.writeFileSync(file,js.slice(0,start)+"if(stress){await ("+probe.toString()+")().catch(e=>{require('node:fs').appendFileSync('font.log',e.stack);require('electron').app.exit(2)});return}\n"+js.slice(end));
const profile="bx-font-"+require("node:crypto").randomUUID();
console.log(dir);
for(const step of ["install","restart","removed"]){
  const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,timeout:40000,encoding:"utf8",env:{...process.env,BX_FONT_PROFILE:profile,BX_STEP:step}});
  const log=fs.existsSync(path.join(dir,"font.log"))?fs.readFileSync(path.join(dir,"font.log"),"utf8"):"";
  console.log(log);
  if(r.status!==0||!log.includes(step+" PASS"))throw Error(r.stderr||"Font check failed");
}
