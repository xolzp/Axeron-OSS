// Run on Windows with a separate temporary Chrome profile and Axeron Browser test profile.
const {spawn}=require("node:child_process"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {randomUUID}=require("node:crypto");
const {createServer}=require("node:http");
const chrome=path.join(process.env.ProgramFiles,"Google","Chrome","Application","chrome.exe");
const bx=process.argv[2]||require("electron");
async function run(name){
  const times=[];
  let child,finish;
  const done=new Promise(resolve=>finish=resolve);
  const server=createServer((req,res)=>{
    if(req.url.startsWith("/asset/")){
      res.writeHead(200,{"Cache-Control":"max-age=3600","Content-Type":"text/javascript"});
      res.end("window.n=(window.n||0)+1;");return;
    }
    if(req.url.startsWith("/time/")){
      times.push(Number(req.url.split("/")[2]));res.end("ok");
      if(times.length===16)finish();
      return;
    }
    if(!req.url.startsWith("/page/")){res.writeHead(404);res.end();return}
    res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});
    res.end("<title>BX benchmark</title><h1>Test</h1>"+Array.from({length:80},(_,i)=>'<script defer src="/asset/'+i+'.js"></script>').join("")+
      `<script>onload=()=>setTimeout(async()=>{
        if(window.n!==80)return;
        const i=Number(location.pathname.split("/")[2]);
        await fetch("/time/"+performance.getEntriesByType("navigation")[0].loadEventEnd);
        if(i<15)location.replace("/page/"+(i+1));else document.title="Benchmark complete";
      },60)</script>`);
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const port=String(server.address().port);
  const isChrome=name==="Chrome";
  const args=isChrome?["--headless=new","--no-first-run","--no-default-browser-check","--user-data-dir="+fs.mkdtempSync(path.join(os.tmpdir(),"bx-chrome-")),"http://127.0.0.1:"+port+"/page/0"]:
    [...(process.argv[2]?[]:[__dirname]),"--bx-test","--bx-compare"];
  child=spawn(isChrome?chrome:bx,args,{windowsHide:true,stdio:"ignore",env:{...process.env,BX_TEST_RUN:randomUUID().replaceAll("-",""),BX_PORT:port}});
  const timer=setTimeout(finish,45000);
  child.once("exit",finish);
  await done;clearTimeout(timer);server.close();
  if(isChrome)child.kill();
  const sorted=times.slice(1).sort((a,b)=>a-b);
  console.log(JSON.stringify({name,first:times[0],median:sorted[7],samples:times.length}));
  if(times.length!==16)throw Error("Incomplete benchmark");
}
(async()=>{for(const name of ["Chrome","Axeron Browser","Axeron Browser","Chrome"])await run(name)})();
