// node tests/shield-perf.cjs [path to a previous browser_x.node]
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const core=require("../dist/browser_x.node");
const old=process.argv[2]?require(path.resolve(process.argv[2])):core;
const snapshot=fs.readFileSync(path.join(__dirname,"../dist/shield.bin")).subarray(32);
const previous=new old.Network(snapshot);
const {filter}=require("../dist/shield");
function baseline(url,source,type,level,method){
  if(type==="mainFrame")return false;
  if(level>=2&&!(level===2&&URL.canParse(source)&&url.startsWith(new URL(source).origin+"/"))){
    const result=previous.check(url,source||url,type,method,level===2);
    if(result)return result===1;
  }
  const u=new URL(url);
  return old.block(u.hostname,u.pathname,type,level,level===4&&/^https?:/.test(source)&&u.origin!==new URL(source).origin);
}
function candidate(url,source,type,level,method){
  return filter(url,type,source,level,method);
}
const site="https://example.org/news/article";
const rows=Array.from({length:2000},(_,i)=>{
  const host=["example.org","cdn.example.org","images.example.net","cdn.doubleclick.net","cdn.content.org"][i%5];
  return ["https://"+host+"/assets/"+i+".js?v="+i,site,i%3?"script":"image",2,"GET"];
});
function run(fn,requests){
  let blocked=0;
  const start=performance.now();
  for(let lap=0;lap<10;lap++)for(const row of requests)blocked+=Number(fn(...row));
  return {ms:performance.now()-start,blocked};
}
for(const [name,list] of [["mixed",rows],["same origin",rows.map(([u,...r])=>[site+new URL(u).pathname,...r])],["strict",rows.map(([u,s,t])=>[u,s,t,4,"GET"])]]){
  for(const r of list)assert.equal(candidate(...r),baseline(...r));
  const samples=[[],[]];
  for(let pass=0;pass<9;pass++){
    const order=pass%2?[1,0]:[0,1];
    for(const i of order){
      const result=run(i?candidate:baseline,list);
      if(pass>=2)samples[i].push(result.ms);
    }
  }
  const [a,b]=samples.map(s=>s.sort((x,y)=>x-y)[3]);
  console.log(name,"20000 uncached checks, median ms",a.toFixed(2),"->",b.toFixed(2),"time saved",Math.round(100*(1-b/a))+"%");
}
