const categories=[
 ["general","Загальні","settings"],
 ["look","Оформлення","M12 3a9 9 0 1 0 0 18c3 0-1-5 3-5h2a5 5 0 0 0 5-5c0-5-5-8-10-8z M7 12h.5M10 8h.5M15 8h.5M18 11h.5"],
 ["sidebar","Бічне меню","M3 4h18v16H3zM9 4v16M5.5 8h1m-1 4h1"],
 ["performance","Продуктивність","game"],
 ["sync","Axeron Sync","M4 12a8 8 0 0 1 14-5l2 2m0-5v5h-5M20 12a8 8 0 0 1-14 5l-2-2m0 5v-5h5"],
 ["shortcuts","Гарячі клавіші","M2 5h20v14H2zM6 10h1m3 0h1m3 0h1m3 0h1M8 15h8"],
 ["cleanup","Очистити дані","M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"],
 ["search","Пошукова система","M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z"],
 ["privacy","Приватність","shield"],
 ["statistics","Статистика","M4 20V9m8 11V4m8 16v-7"],
 ["profiles","Профілі","profiles"],
 ["extensions","Розширення","extensions"],
 ["updates","Оновлення","M4 11a8 8 0 0 1 14-4l2 2m0-5v5h-5M20 13a8 8 0 0 1-14 4l-2-2m0 5v-5h5"],
 ["support","Підтримати розробку","M12 21 3.6 12.6C-2 6.7 6 0 12 6c6-6 14 1 8.4 6.6Z"],
 ["about","Про Axeron Browser","M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6M12 7v.4"]
];
function vector(name){
  const path=sideItems.find(i=>i[0]===name)?.[2]||name;
  return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
}
function category(key){
  const value=categories.some(c=>c[0]===key)?key:"general";
  for(const el of document.querySelectorAll("[data-page]"))el.hidden=el.dataset.page!==value;
  for(const b of $("#categories").children)b.setAttribute("aria-pressed",String(b.dataset.key===value));
  sessionStorage.setItem("category",value);window.scrollTo(0,0)
}
for(const [key,title,icon] of categories){
  const b=button($("#categories"),tr(title),()=>category(key));
  b.dataset.key=key;b.insertAdjacentHTML("afterbegin",vector(icon))
}
category(sessionStorage.getItem("category"));
window.browserX.category(category);
$("#openUpdates").onclick=()=>category("updates");
$("#updateMode").add(new Option(tr("Під час кожного запуску"),"launch"));
$("#updateMode").add(new Option(tr("Раз на 3 дні"),"threeDays"));
$("#updateMode").onchange=e=>send("updateMode",e.target.value);
$("#usage").onchange=e=>send("usage",e.target.checked);
$("#checkRelease").onclick=()=>send($("#restartUpdate").hidden?"checkRelease":"restartUpdate");
$("#restartUpdate").onclick=()=>send("restartUpdate");
for(const b of document.querySelectorAll("[data-wallet]")){
  b.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(document.getElementById(b.dataset.wallet).textContent);
      b.textContent=tr("Скопійовано");
    }catch{b.textContent=tr("Скопіюйте вручну")}
    clearTimeout(b.restore);
    b.restore=setTimeout(()=>b.textContent=tr("Копіювати адресу"),2000);
  };
}
for(const link of document.querySelectorAll("[data-contact]")){
  link.onclick=e=>{e.preventDefault();send("contact",link.dataset.contact)};
}
for(let n=85;n<=125;n+=5)$("#scale").add(new Option(n+"%",String(n)));
$("#scale").onchange=e=>send("options",{scale:Number(e.target.value)});
$("#freeze").onchange=e=>send("options",{freeze:e.target.checked});
let slidingTab=false;
function tabTarget(){
  const el=$("#tabLimit");
  $("#tabTarget").textContent=el.value+tr(" МБ");
  el.style.setProperty("--fill",((el.value-256)/3840*100)+"%");
}
$("#tabLimitOn").onchange=e=>send("options",{tabLimitOn:e.target.checked});
$("#tabLimit").oninput=()=>{slidingTab=true;tabTarget()};
$("#tabLimit").onchange=e=>{slidingTab=false;send("options",{tabLimit:Number(e.target.value)})};
$("#minutes").onchange=e=>{
  const minutes=Math.min(180,Math.max(1,Math.round(Number(e.target.value)||5)));
  e.target.value=minutes;
  send("options",{minutes});
};
$("#controller").innerHTML=vector("game");
$("#gameBadge").innerHTML=vector("game");
for(const [key,path] of Object.entries({
  history:"M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2M12 6v6l4 2",
  appMenu:"M3 5h18M3 12h18M3 19h18",
  back:"M20 12H4m7-7-7 7 7 7",forward:"M4 12h16m-7-7 7 7-7 7",reload:"M20 10a8 8 0 1 0-2 8M20 4v6h-6"
}))$("header [data-a="+key+"]").innerHTML=vector(path);
$("#ecoBadge").innerHTML=vector("M20 3C14 7 3 3 4 14a7 7 0 0 0 10 6c7-3 6-12 6-17M3 22 15 10");
$("#ecoBadge").onclick=()=>{category("performance");send("openSettings")};
for(const key of ["eco","autoEco"])$("#"+key).onchange=e=>send("options",{[key]:e.target.checked});
$("#threshold").onchange=e=>{
  const n=Math.min(100,Math.max(1,Math.round(+e.target.value||25)));
  e.target.value=n;send("options",{threshold:n});
};
let mediaID="";
function mediaUI(m){
  if((m?.id||"")===mediaID)return;
  mediaID=m?.id||"";
  $("#mediaAsk").hidden=!m;
  document.body.classList.toggle("asking",!!m);
  if(!m)return;
  $("#mediaWho").textContent=m.origin;
  $("#mediaWhat").textContent=tr(m.audio&&m.video?"Хоче отримати доступ до камери й мікрофона":m.audio?"Хоче отримати доступ до мікрофона":"Хоче отримати доступ до камери");
  $("#noMedia").onclick=()=>send("mediaAnswer",{id:m.id,allow:false});
  $("#allowMedia").onclick=()=>send("mediaAnswer",{id:m.id,allow:true});
}
$("#gameBadge").onclick=()=>send("game");
$("#gamingMode").onchange=e=>send("options",{game:e.target.checked});
$("#minimal").onchange=e=>send("options",{minimal:e.target.checked});
$("#changeWall").onclick=()=>$("#customize").click();
const railSites=document.createElement("div");
const grip=$("#dockGrip"),panel=$("#dock");
window.browserX.dockWidth(width=>{
  document.body.style.setProperty("--dock",width+"px");
  grip.setAttribute("aria-valuenow",String(width));
});
let dockDrag;
grip.onpointerdown=e=>{
  if(e.button!==0||dockDrag)return;
  grip.setPointerCapture(e.pointerId);
  dockDrag={id:e.pointerId,x:e.clientX,width:panel.offsetWidth};
  grip.classList.add("dragging");
};
function resizePanel(e,commit){
  if(!dockDrag||e.pointerId!==dockDrag.id)return;
  const delta=e.clientX-dockDrag.x;
  send("resizeDock",{width:Math.max(276,dockDrag.width+delta),commit});
  if(commit){dockDrag=null;grip.classList.remove("dragging")}
}
grip.onpointermove=e=>resizePanel(e,false);
grip.onpointerup=e=>resizePanel(e,true);
grip.onlostpointercapture=()=>{
  if(!dockDrag)return;
  dockDrag=null;grip.classList.remove("dragging");
  send("resizeDock",{width:panel.offsetWidth,commit:true});
};
grip.ondblclick=()=>send("resizeDock",{width:0,commit:true});
grip.onkeydown=e=>{
  if(!["ArrowLeft","ArrowRight","Enter"].includes(e.key))return;
  e.preventDefault();
  send("resizeDock",{width:e.key==="Enter"?0:panel.offsetWidth+(e.key==="ArrowLeft"?-24:24),commit:true});
};
railSites.id="railSites";
$("#side-addSite").after(railSites);
let focusSite=false,exceptionKey="";
$("#side-addSite").onclick=()=>{
  category("sidebar");focusSite=true;send("addSite");
};
const shieldButton=$("#siteShield");
const popupModes=[["allow","Дозволити"],["block","Блокувати"],["auto","Після натискання"]];
function popupSelect(input,value){
  for(const [id,name] of popupModes)input.add(new Option(tr(name),id));
  input.value=value;
}
let popupState="",privateMode=false;
popupSelect($("#popupChoice"),"allow");
$("#popupBlocked").onclick=()=>{category("privacy");send("openSettings")};
$("#popupForm").onsubmit=e=>{
  e.preventDefault();
  const field=$("#popupURL"),raw=field.value.trim();
  try{
    const u=new URL(raw.includes("://")?raw:"https://"+raw);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password)throw Error();
    send("popupRule",{origin:u.origin,mode:$("#popupChoice").value,incognito:privateMode});
    field.value="";
  }catch{field.setCustomValidity(tr("Введіть адресу HTTP або HTTPS без логіна та пароля"));field.reportValidity()}
};
$("#popupURL").oninput=e=>e.target.setCustomValidity("");
function popupUI(d){
  const {denied,sites,rules}=d.popups;
  $("#popupBlocked").hidden=!denied||!!d.panel;
  const key=JSON.stringify([d.incognito,denied,sites,rules]);
  if(key===popupState)return;
  popupState=key;
  if(privateMode!==d.incognito)$("#popupForm").reset();
  privateMode=d.incognito;$("#popupPrivate").hidden=!privateMode;
  const list=$("#popupSites"),policies=new Map(rules);
  list.replaceChildren();
  for(const origin of new Set([denied,...sites,...policies.keys()])){
    if(!origin)continue;
    const row=document.createElement("label"),name=document.createElement("span"),choice=document.createElement("select");
    name.textContent=origin;
    if(denied===origin){
      const warning=document.createElement("small");
      warning.textContent=tr("Спливаюче вікно заблоковано");name.append(warning)
    }
    popupSelect(choice,policies.get(origin)||"auto");
    choice.onchange=()=>send("popupRule",{origin,mode:choice.value,incognito:privateMode});
    row.append(name,choice);list.append(row)
  }
}
shieldButton.innerHTML=vector("shield");
$("#side-shield").onclick=()=>shieldButton.hidden?send("shield"):shieldButton.click();
function shieldUI(d){
  const host=url?new URL(url).hostname:"";
  const enabled=d.shield&&!d.siteOff;
  shieldButton.hidden=!host||!!d.panel;
  shieldButton.disabled=!d.shield;
  shieldButton.setAttribute("aria-pressed",String(enabled));
  shieldButton.title=d.shield?tr(enabled?"Вимкнути захист":"Увімкнути захист")+" · "+host:tr("Захист вимкнено");
  shieldButton.onclick=()=>send("siteShield",host);
  const side=$("#side-shield");
  side.title=shieldButton.hidden?tr(d.shield?"Вимкнути захист":"Увімкнути захист")+" · Axeron Browser":shieldButton.title;
  side.classList.toggle("on",shieldButton.hidden?d.shield:enabled);
  const state=d.filterState;
  $("#updateRules").disabled=state.busy;
  $("#filterTime").textContent=state.busy?tr("Перевірка…"):state.failed?tr("Не вдалося оновити фільтри"):
    tr("Автооновлення щодня")+(state.checked?" · "+new Date(state.checked).toLocaleString(lang):"");
  const key=JSON.stringify(d.exceptions);
  if(key!==exceptionKey){
    exceptionKey=key;
    const list=$("#exceptions");
    list.textContent=d.exceptions.length?"":tr("Немає винятків");
    for(const name of d.exceptions){
      const row=document.createElement("div");row.className="line entry";
      const label=document.createElement("strong");label.textContent=name;row.append(label);
      button(row,tr("Увімкнути захист"),()=>send("restoreShield",name));list.append(row);
    }
  }
}
let currentSites=[],lastSites="",lastHidden="",dragSite="";
function resetSiteDrag(){
  dragSite="";
  for(const b of railSites.children)b.classList.remove("dragSite","dropSite");
}
function draggableSite(b,href){
  b.draggable=true;
  b.ondragstart=e=>{
    dragSite=href;
    e.dataTransfer.effectAllowed="move";
    e.dataTransfer.setData("application/x-browser-x-site","site");
    b.classList.add("dragSite");
  };
  b.ondragover=e=>{
    if(!dragSite||dragSite===href)return;
    e.preventDefault();e.dataTransfer.dropEffect="move";b.classList.add("dropSite");
  };
  b.ondragleave=()=>b.classList.remove("dropSite");
  b.ondrop=e=>{
    if(!dragSite)return;
    e.preventDefault();
    send("siteMove",{from:dragSite,to:href});resetSiteDrag();
  };
  b.ondragend=resetSiteDrag;
}
for(const [key,title] of sideItems){
  const label=document.createElement("label");
  label.append(title);label.insertAdjacentHTML("afterbegin",vector(key));
  const check=document.createElement("input");
  check.type="checkbox";check.value=key;
  check.onchange=()=>send("options",{hidden:[...document.querySelectorAll("#featureList input:not(:checked)")].map(n=>n.value)});
  label.append(check);$("#featureList").append(label)
}
$("#restoreSide").onclick=()=>send("options",{hidden:[]});
function setPinned(href,remove=false){send("sitePin",{url:href,remove})}
$("#pinCurrent").onclick=()=>setPinned(url);
$("#sideURL").oninput=e=>e.target.setCustomValidity("");
$("#addSite").onsubmit=e=>{
  e.preventDefault();
  const input=$("#sideURL"),raw=input.value.trim();
  try{
    if(!raw||/^(javascript|file|data|vbscript):/i.test(raw))throw Error();
    const u=new URL(raw.includes("://")?raw:"https://"+raw);
    if(!["https:","http:"].includes(u.protocol)||u.username||u.password)throw Error();
    if(!currentSites.includes(u.href))setPinned(u.href);
    input.value=""
  }catch{input.setCustomValidity(tr("Введіть адресу HTTP або HTTPS без логіна та пароля"));input.reportValidity()}
};
let allowIcons=false;
const netFields={autoApp:"updates",autoLists:"filters",autoIcons:"icons"};
for(const [id,key] of Object.entries(netFields))$("#"+id).onchange=e=>send("network",{key,value:e.target.checked});
function siteIcon(href, favicon){
  const u=href?new URL(href):null,box=document.createElement("i");
  box.innerHTML=vector("M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20");
  if(allowIcons&&u?.protocol==="https:"){
    const image=new Image();image.alt="";image.referrerPolicy="no-referrer";
    image.onload=()=>box.replaceChildren(image);image.src=favicon||u.origin+"/favicon.ico"
  }
  if(!allowIcons&&u)box.textContent=u.hostname.replace(/^www\./,"").slice(0,1).toUpperCase();
  return box
}
$("#defaultBrowser").onclick=()=>send("defaultBrowser");
function settingsUI(d){
  const portable=d.defaultState==="portable";
  $("#defaultBrowser").hidden=portable;
  $("#defaultState").textContent=tr(portable?"Щоб вибрати Axeron у Windows, установіть браузер через Setup.":
    d.defaultState==="yes"?"Axeron відкриває посилання HTTP та HTTPS.":"У параметрах Windows виберіть Axeron Browser для HTTP та HTTPS.");
  mediaUI(d.media);
  $("#eco").checked=d.config.eco;
  $("#autoEco").checked=d.config.autoEco;
  if(document.activeElement!==$("#threshold"))$("#threshold").value=d.config.threshold;
  $("#ecoBadge").hidden=!d.eco;
  $("#batteryStatus").textContent=tr(d.eco?"Активно":"Неактивно")+(d.power.percent===null?"":" · "+d.power.percent+"%");
  $("#dock").hidden=!d.dock;
  document.body.classList.toggle("docked",!!d.dock);
  if(d.dock){
    const u=new URL(d.dock.url);
    $("#dockName").textContent=u.protocol==="https:"?u.host:u.origin;
    $("#dockName").title=u.href;
    $("#dockBack").disabled=!d.dock.back;
  }
  shieldUI(d);
  popupUI(d);
  if(focusSite&&d.settings){focusSite=false;$("#sideURL").focus()}
  const cfg=d.config;
  $("#tabLimitOn").checked=cfg.tabLimitOn;
  $("#tabLimit").disabled=!cfg.tabLimitOn;
  if(!slidingTab){$("#tabLimit").value=cfg.tabLimit;tabTarget()}
  $("#tabMemory").textContent=tr("Активна вкладка")+" · "+(d.tabMB==null?"—":d.tabMB+tr(" МБ"));
  const state=d.release.status;
  for(const [id,key] of Object.entries(netFields))$("#"+id).checked=d.network[key];
  $("#updateMode").disabled=!d.network.updates;
  $("#updateMode").value=d.updateMode;
  $("#usage").checked=d.usage;
  $("#usage").disabled=d.incognito;
  const label=tr({idle:"Оновлення через GitHub",checking:"Перевіряємо оновлення…",current:"Встановлено останню версію",available:"Доступне оновлення",error:"Не вдалося перевірити оновлення",downloading:"Завантаження",ready:"Оновлення готове",installing:"Перезапуск…",failed:"Не вдалося застосувати оновлення"}[state])+(state==="downloading"?" "+d.release.percent+"%":"");
  const status=d.release.version?label+" · v"+d.release.version:label;
  if($("#releaseStatus").textContent!==status)$("#releaseStatus").textContent=status;
  $("#restartUpdate").hidden=state!=="ready";
  $("#checkRelease").disabled=["checking","downloading","installing"].includes(state);
  const caption=tr(state==="ready"?"Перезапустити та оновити":"Перевірити оновлення");
  if($("#checkRelease").textContent!==caption)$("#checkRelease").textContent=caption;
  document.body.classList.toggle("hasRelease",["available","ready","failed"].includes(state));
  if($("#versions").textContent==="")$("#versions").textContent="v"+d.version+" · Chromium "+d.chromium;
  $("#scale").value=String(cfg.scale);
  $("#freeze").checked=cfg.freeze;
  $("#minutes").disabled=!cfg.freeze;
  $("#gaming p").hidden=$("#energy p").hidden=!cfg.freeze;
  if(document.activeElement!==$("#minutes"))$("#minutes").value=cfg.minutes;
  $("#minimal").checked=cfg.minimal;
  $("#gamingMode").checked=cfg.game;
  $("#gameBadge").hidden=!cfg.game;
  $("#side-game").classList.toggle("playing",cfg.game);
  $("#side-game").setAttribute("aria-pressed",String(cfg.game));
  $("#gaming").classList.toggle("playing",cfg.game);
  $("#target").textContent=d.gameTarget+tr(" МБ");
  $("#frozen").textContent=d.tabs.filter(t=>t.frozen).length;
  $("#discarded").textContent=d.tabs.filter(t=>t.sleep).length;
  $("#ramMeter").max=d.prefs.limit;$("#ramMeter").value=d.used;
  $("#pinCurrent").disabled=!url||d.incognito||cfg.sites.includes(url);
  const hidden=JSON.stringify(cfg.hidden);
  if(lastHidden!==hidden){
    for(const check of document.querySelectorAll("#featureList input")){
      check.checked=!cfg.hidden.includes(check.value);
      $("#side-"+check.value).hidden=!check.checked
    }
    lastHidden=hidden
  }
  currentSites=cfg.sites;
  const key=JSON.stringify([currentSites,allowIcons]);
  if(key!==lastSites){
    lastSites=key;
    railSites.replaceChildren();$("#siteList").replaceChildren();
    for(const href of currentSites){
      const b=button(railSites,"",()=>send("siteOpen",href));
      b.append(siteIcon(href));b.dataset.site=href;b.setAttribute("aria-label",href);
      draggableSite(b,href);
      onMenuRequest(b,()=>{
        const r=b.getBoundingClientRect();
        send("siteMenu",{url:href,x:r.right+6,y:r.top});
      });
      const row=document.createElement("div");row.className="line entry";
      const label=document.createElement("strong");label.textContent=href;label.title=href;
      row.append(siteIcon(href),label);
      button(row,tr("Відкріпити"),()=>setPinned(href,true));
      $("#siteList").append(row);
    }
  }
  for(const b of railSites.children){
    const current=b.dataset.site===d.dock?.site;
    b.classList.toggle("current",current);b.setAttribute("aria-pressed",String(current));
  }
}
