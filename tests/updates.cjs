const {latest}=require("../dist/updates.js");
const assert=require("node:assert/strict");
const test=require("node:test");
const {stage,applyScript}=require("../dist/installer.js");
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
test("signed updates, edition selection, cache and integrity",async t=>{
  const dir=fixture(t);
  const {publicKey,privateKey}=generateKeyPairSync("ed25519");
  const files={"Browser-X.exe":"portable","Browser-X-Setup.exe":"installer"};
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
  fs.writeFileSync(join(dir,"Browser-X.exe"),"tampered");
  for(const bad of ["short","corrupt!","malformed"]){
    assets["Browser-X.exe"]=bad;
    await assert.rejects(run("portable.exe"));
    assert.ok(!fs.readdirSync(dir).some(x=>x.endsWith(".part")))
  }
  await assert.rejects(run(undefined,"2.0.1"),/manifest/);
  await assert.rejects(run(undefined,"../"));
  assets["update.json"]="{}";
  await assert.rejects(run(undefined),/signature/)
});
test("Windows updater replaces portable file and selects silent setup",{skip:process.platform!=="win32"},t=>{
  const dir=fixture(t),src=join(dir,"sample"),target=join(dir,"portable & test.exe");
  fs.writeFileSync(src,"new");fs.writeFileSync(target,"old");
  // Capture launch requests without running an installer or a browser.
  const mock=`function Start-Process($FilePath,$ArgumentList,[switch]$PassThru,$WindowStyle){
    [Console]::WriteLine($FilePath+' '+($ArgumentList -join ' '))
    if($PassThru){$p=[pscustomobject]@{ExitCode=0};$p|Add-Member ScriptMethod WaitForExit {};return $p}
  }\n`;
  function run(dest){
    return execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",mock+applyScript.replace("if($target){$old","[Console]::WriteLine($_.Exception.Message);if($target){$old")],{
      windowsHide:true,encoding:"utf8",env:{...process.env,BX_PID:"2147483647",BX_SOURCE:src,BX_TARGET:dest,BX_HASH:hash("new")}
    })
  }
  assert.match(run(target),/portable & test.exe/);
  assert.equal(fs.readFileSync(target,"utf8"),"new");
  assert.match(run(""),/sample \/S --updated --force-run/)
});
const mock=(tag_name,opts={})=>async()=>Response.json({tag_name,prerelease:false,draft:false,...opts});
test("stable semantic version ordering",async()=>{
  assert.deepEqual(await latest("1.9.0",mock("v1.10.0")),{status:"available",version:"1.10.0"});
  for(const v of ["1.1.0","v1.0.99","0.9.99"])assert.equal((await latest("1.1.0",mock(v))).status,"current");
});
test("reject nonstable, malformed and failed responses",async()=>{
  for(const req of [mock("v2.0.0",{draft:true}),mock("v2.0.0",{prerelease:true}),mock("invalid"),async()=>new Response(null,{status:403}),async()=>{throw Error("offline")}])
    assert.equal((await latest("1.1.0",req)).status,"error");
});
