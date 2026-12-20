const $=s=>document.querySelector(s);
const menu=$(".menu");
function toggle(open){
  menu.setAttribute("aria-expanded",String(open));
  $(".links").classList.toggle("open",open);
}
menu.onclick=()=>toggle(menu.getAttribute("aria-expanded")!=="true");
$(".links").onclick=()=>toggle(false);
document.addEventListener("keydown",e=>{if(e.key==="Escape")toggle(false)});
const get=async url=>{
  const r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error();
  return r.json();
};
let loading=false,lastCount,received=0,retry;
async function count(){
  if(loading||document.hidden)return;
  loading=true;
  clearTimeout(retry);
  try{
    const {online}=await get("https://axeron-community.axeron-xolzp.workers.dev/online");
    if(!Number.isSafeInteger(online)||online<0)throw Error();
    const n=online.toLocaleString("en-US");
    lastCount=n;
    received=Date.now();
    $("#live").textContent=n+" online now";
    $("#online").textContent=n;
    $(".live").classList.add("ok");
  }catch{
    const recent=lastCount!==undefined&&Date.now()-received<300000;
    $("#live").textContent=recent?lastCount+" online at last check":"Community stats";
    $("#online").textContent=recent?lastCount+" (last check)":"Unavailable";
    $(".live").classList.remove("ok");
    retry=setTimeout(count,15000);
  }finally{
    loading=false;
  }
}
async function releases(){
  try{
    let total=0;
    for(let page=1;;page++){
      const list=await get("https://api.github.com/repositories/1503459358/releases?per_page=100&page="+page);
      if(page===1){
        const latest=list.find(v=>!v.prerelease&&!v.draft);
        if(latest)$("#version").textContent=latest.tag_name;
      }
      for(const r of list)for(const a of r.assets)if(/^(Axeron-Browser|Browser-X)(-Setup)?\.exe$/i.test(a.name))total+=a.download_count;
      if(list.length<100)break;
    }
    $("#downloads").textContent=total.toLocaleString("en-US");
  }catch{$("#downloads").textContent="—"}
}
count();releases();
setInterval(()=>{if(!document.hidden)count()},60000);
window.addEventListener("online",count);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)count()});
