const {latest}=require("../dist/updates.js");
const {UpdatePolicy,interval}=require("../dist/update-policy.js");
const assert=require("node:assert/strict");
const test=require("node:test");
const {stage}=require("../dist/installer.js");
const {sign,generateKeyPairSync,createHash}=require("node:crypto");
const fs=require("node:fs");
const {join}=require("node:path");
const {tmpdir}=require("node:os");
const {execFileSync}=require("node:child_process");
const hash=data=>createHash("sha256").update(data).digest("hex");
function fixture(t){
  const dir=fs.mkdtempSync(join(tmpdir(),"bx-update-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir
}
test("launch and three-day schedules survive restart and clock rollback",t=>{
  const dir=fixture(t),policy=new UpdatePolicy(dir),now=Date.now();
  assert.equal(policy.mode,"launch");
  assert.ok(policy.save({checked:now}));
  assert.ok(policy.due(now));
  assert.ok(policy.save({mode:"threeDays",attempted:"1.4.2"}));
  const restored=new UpdatePolicy(dir);
  assert.equal(restored.attempted,"1.4.2");
  assert.equal(interval,259200000);
  assert.equal(restored.due(now+interval-1),false);
  assert.ok(restored.due(now+interval));
  assert.ok(restored.due(now-1));
  assert.ok(restored.save({checked:0}));
  assert.ok(restored.due(now));
});
test("startup handles offline, skip, failed install and one successful handoff",async t=>{
  const dir=fixture(t),policy=new UpdatePolicy(dir);
  let popup,attempts=0,fail=true;
  class Window extends require("node:events").EventEmitter {
    constructor(){super();popup=this}
    webContents={send(){}};
    loadFile(){} show(){} hide(){} isDestroyed(){return false}
    destroy(){this.closed=true}
  }
  const stubs={
    electron:{BrowserWindow:Window,app:{getVersion:()=>"1.4.1"}},
    "./language":{tr:s=>s},
    "./updates":{latest},
    "./installer":{
      async stage(version,root,portable,progress){progress(50);return {version}},
      async install(){attempts++;if(fail)throw Error("helper failed")}
    }
  };
  const api={};
  const source=fs.readFileSync(require.resolve("../dist/startup-update.js"),"utf8");
  require("node:vm").runInNewContext(source,{
    require:id=>stubs[id]??require(id),exports:api,__dirname,process,AbortSignal,AbortController
  });
  const run=async request=>(await api.startupUpdate(policy,dir,()=>{},request)).status;
  assert.equal(await run(async()=>{throw Error("offline")}),"error");
  assert.ok(popup.closed);
  assert.equal(await run(async()=>{popup.emit("close",{preventDefault(){}});return mock("v1.4.2")()}),"idle");
  assert.equal(attempts,0);
  assert.equal(await run(mock("v1.4.2")),"failed");
  assert.equal(await run(mock("v1.4.2")),"failed");
  assert.equal(attempts,1);
  fail=false;
  assert.equal(await run(mock("v1.4.3")),"installing");
  assert.equal(attempts,2);
  assert.ok(popup.closed);
});
test("signed updates, edition selection, cache and integrity",async t=>{
  const dir=fixture(t);
  const {publicKey,privateKey}=generateKeyPairSync("ed25519");
  const files={"Axeron-Browser.exe":"portable","Axeron-Browser-Setup.exe":"installer"};
  const body=Buffer.from(JSON.stringify({version:"2.0.0",files:Object.fromEntries(Object.entries(files)
    .map(([name,data])=>[name,{size:data.length,sha256:hash(data)}]))}));
  const assets={...files,"update.json":body,"update.sig":sign(null,body,privateKey).toString("base64")};
  let requests=0;
  const request=async url=>{
    const name=url.split("/").pop();
    if(name.endsWith(".exe"))requests++;
    return new Response(assets[name])
  };
  const run=(portable,v="2.0.0")=>stage(v,dir,portable,()=>{},request,publicKey);
  for(const target of [undefined,"portable.exe"]){
    const pkg=await run(target);
    assert.equal(fs.readFileSync(pkg.path,"utf8"),target?"portable":"installer");
    await run(target)
  }
  assert.equal(requests,2);
  fs.writeFileSync(join(dir,"Axeron-Browser.exe"),"tampered");
  for(const bad of ["short","corrupt!","malformed"]){
    assets["Axeron-Browser.exe"]=bad;
    await assert.rejects(run("portable.exe"));
    assert.ok(!fs.readdirSync(dir).some(x=>x.endsWith(".part")))
  }
  await assert.rejects(run(undefined,"2.0.1"),/manifest/);
  await assert.rejects(run(undefined,"../"));
  assets["update.json"]="{}";
  await assert.rejects(run(undefined),/signature/)
});
test("Windows helper waits for exit, replaces portable file and starts silent setup",{skip:process.platform!=="win32"},async t=>{
  const dir=fixture(t),compiler=join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319/csc.exe");
  execFileSync(compiler,["/nologo","/target:winexe","/out:fixture.exe",join(__dirname,"UpdateFixture.cs")],{cwd:dir,windowsHide:true});
  for(const portable of [false,true]){
    const path=join(dir,portable?"package.exe":"fixture.exe"),target=join(dir,"portable & test.exe");
    if(portable){
      fs.copyFileSync(join(dir,"fixture.exe"),path);
      fs.writeFileSync(target,"old fixture")
    }
    const file=fs.readFileSync(path);
    const pkg={path,size:file.length,sha256:hash(file),portable:portable?target:undefined};
    const script='require(process.argv[1]).install(JSON.parse(process.argv[2]))';
    execFileSync(process.execPath,["-e",script,require.resolve("../dist/installer.js"),JSON.stringify(pkg)],{windowsHide:true,timeout:25000});
    const log=(portable?target:path)+".log";
    for(let i=0;i<100&&!fs.existsSync(log);i++)await new Promise(r=>setTimeout(r,100));
    await new Promise(r=>setTimeout(r,200));
    assert.equal(fs.readFileSync(log,"utf8").trim(),portable?"portable & test.exe":"fixture.exe /S --updated --force-run");
    if(portable)assert.equal(hash(fs.readFileSync(target)),pkg.sha256)
  }
});
const mock=(tag_name,opts={})=>async()=>Response.json({tag_name,prerelease:false,draft:false,...opts});
test("Axeron release discovery survives the Browser X repository rename",async()=>{
  const result=await latest("1.3.1",async(url,options)=>{
    assert.equal(url,"https://api.github.com/repositories/1503459358/releases/latest");
    assert.equal(options.redirect,"error");
    return mock("v1.4.0")();
  });
  assert.deepEqual(result,{status:"available",version:"1.4.0"});
  assert.equal(require("../dist/updates.js").releases,"https://github.com/xolzp/Axeron-OSS/releases/latest");
});
test("stable semantic version ordering",async()=>{
  assert.deepEqual(await latest("1.9.0",mock("v1.10.0")),{status:"available",version:"1.10.0"});
  for(const v of ["1.1.0","v1.0.99","0.9.99"])assert.equal((await latest("1.1.0",mock(v))).status,"current");
});
test("reject nonstable, malformed and failed responses",async()=>{
  for(const req of [mock("v2.0.0",{draft:true}),mock("v2.0.0",{prerelease:true}),mock("invalid"),async()=>new Response(null,{status:403}),async()=>{throw Error("offline")}])
    assert.equal((await latest("1.1.0",req)).status,"error");
});
