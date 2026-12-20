const $=s=>document.querySelector(s);
let key="",pending=false,downloads="—",lastFetch=0;
function cell(parent,tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  parent.append(el);
  return el;
}
function date(s){return new Date(s*1000).toLocaleString()}
async function totals(){
  if(Date.now()-lastFetch<900000)return;
  lastFetch=Date.now();
  try{
    const r=await fetch("https://api.github.com/repositories/1503459358/releases?per_page=100",{credentials:"omit"});
    if(!r.ok)return;
    downloads=(await r.json()).flatMap(r=>r.assets).filter(a=>/^(Axeron-Browser|Browser-X)(-Setup)?\.exe$/i.test(a.name)).reduce((n,a)=>n+a.download_count,0);
  }catch{}
}
async function refresh(){
  if(!key||pending)return;
  pending=true;
  const days=Number($("select").value);
  try{
    const r=await fetch("/stats?days="+days,{headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error(r.status===401?"Access denied. Check the key.":"Statistics unavailable.");
    const s=await r.json();
    await totals();
    if(!key)return;
    $("#msg").textContent="";
    $("form").hidden=true;
    $("#logout").hidden=$("section").hidden=false;
    $("#time").textContent="Updated "+date(s.asOf);
    const tiles=$(".tiles");tiles.replaceChildren();
    for(const [title,value] of Object.entries({"Online":s.online,"24 hours":s.daily,"7 days":s.weekly,"30 days":s.monthly,"Record":s.peak,"EXE downloads":downloads})){
      const tile=cell(tiles,"div","");tile.className="tile";
      cell(tile,"small",title);cell(tile,"strong",value.toLocaleString());
    }
    const list=$("#versions");list.replaceChildren();
    if(!s.versions.length)list.textContent="No participating installations yet.";
    for(const v of s.versions){
      const row=cell(list,"div","");row.className="row";
      cell(row,"span","v"+v.version);
      const bar=cell(row,"progress","");bar.max=s.monthly;bar.value=v.n;
      cell(row,"small",v.n+" · "+(v.n*100/s.monthly).toFixed(1)+"%");
    }
    const history=s.history,top=Math.max(1,...history.map(v=>v.n)),start=s.asOf-days*86400;
    const points=history.map(v=>Math.max(0,(v.t-start)/(s.asOf-start)*960)+","+(197-180*v.n/top)).join(" ");
    $("svg").innerHTML='<path d="M0 17H960M0 107H960M0 197H960" stroke="#34414b"/><polyline points="'+points+'" fill="none" stroke="#64ebce" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
    $("#dates").replaceChildren();
    for(const t of [start,s.asOf])cell($("#dates"),"small",date(t));
    $("#note").textContent=history.length<2?"Waiting for ten-minute samples.":"Highest sample in range · "+Math.max(...history.map(v=>v.n))+" online";
    $("#points").replaceChildren();
    for(const v of history)cell($("#points"),"div",date(v.t)+" · "+v.n);
  }catch(e){$("#msg").textContent=e.message}
  finally{pending=false}
}
$("form").onsubmit=e=>{e.preventDefault();key=$("input").value.trim();$("input").value="";refresh()};
$("#logout").onclick=()=>{key="";location.reload()};
$("select").onchange=refresh;
setInterval(()=>{if(!document.hidden)refresh()},60000);
