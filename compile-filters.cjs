const fs=require("node:fs");
if(process.platform==="win32"){
  const compiler=require("node:path").join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319/csc.exe");
  require("node:child_process").execFileSync(compiler,["/nologo","/target:winexe","/out:dist\\BrowserX-Updater.exe","scripts\\Updater.cs"],{windowsHide:true,stdio:"inherit"});
}
const {FiltersEngine}=require("@ghostery/adblocker");
const rules=["easylist","easyprivacy"].map(name=>{
  const text=fs.readFileSync("filters/"+name+".txt","utf8");
  if(!text.startsWith("[Adblock Plus")||text.length<500000)throw Error(name);
  return text;
});
const engine=FiltersEngine.parse(rules.join("\n"),{loadExtendedSelectors:false});
fs.writeFileSync("dist/shield.bin",engine.serialize());
fs.writeFileSync("dist/versions.json",JSON.stringify(rules.map(t=>Number(/^! Version: (\d+)/m.exec(t)[1]))));
