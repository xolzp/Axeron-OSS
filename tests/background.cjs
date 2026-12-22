// Isolated Windows rendering regression test for the new-tab background.
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const dir=fs.mkdtempSync(path.resolve("release-background-"));
for(const item of ["dist","ui","shield","package.json","icon.ico"])fs.cpSync(item,path.join(dir,item),{recursive:true});
const file=path.join(dir,"dist","main.js");
const js=fs.readFileSync(file,"utf8").replace('"bx-load-" + process.pid','"bx-background-" + require("node:crypto").randomUUID()');
const start=js.indexOf("    if (stress) {",js.indexOf("restoreTabs();"));
const end=js.indexOf("    if (smoke) {",start);
if(!js.includes('"bx-background-"')||start<0||end<start)throw Error("Test hook missing");
async function run(){
  const fs=require("fs"),wait=ms=>new Promise(r=>setTimeout(r,ms));
  const log=s=>fs.appendFileSync("result.txt",s+"\n");
  const w=win.webContents;
  let failed=false;
  for(const [theme,scale] of [["black",125],["slate",100],["light",100],["black",100]]){
    prefs.theme=theme;config.scale=scale;applyScale();update();layout();
    await wait(600);
    const image=await w.capturePage();
    const {width,height}=image.getSize(),bytes=image.toBitmap();
    const pixel=(x,y)=>bytes.readUInt32LE((y*width+x)*4).toString(16);
    const css=await w.executeJavaScript("getComputedStyle(document.body).backgroundColor");
    const colors=new Set();
    for(let y=Math.floor(height*.16);y<height*.65;y+=6)
      for(let x=Math.floor(width*.08);x<width*.17;x+=6)colors.add(pixel(x,y));
    log([theme,scale,width,height,css,...colors].join(" "));
    fs.writeFileSync(theme+scale+".png",image.toPNG());
    const expected=Buffer.from([...css.match(/\d+/g).map(Number).reverse(),255]).readUInt32LE().toString(16);
    if(colors.size!==1||!colors.has(expected))failed=true;
  }
  if(failed)throw Error("Uneven background");
  log("OK");win.close();
}
const hook="if(stress){await ("+run.toString()+")().catch(e=>{require('fs').appendFileSync('result.txt',String(e.stack));require('electron').app.exit(1)});return}\n";
fs.writeFileSync(file,js.slice(0,start)+hook+js.slice(end));
const r=spawnSync(require("electron"),[dir,"--bx-20"],{cwd:dir,windowsHide:true,timeout:30000,encoding:"utf8"});
const result=fs.existsSync(path.join(dir,"result.txt"))?fs.readFileSync(path.join(dir,"result.txt"),"utf8"):"";
console.log(path.basename(dir),result);
if(r.status!==0||!result.includes("\nOK\n"))process.exitCode=1;
