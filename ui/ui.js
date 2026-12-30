const $ = (s) => document.querySelector(s),
  send = window.browserX.send;
const button = (parent, text, fn) => {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = fn;
  parent.append(b);
  return b;
};
let p,
  last = "",
  tabRows = [],
  url = "",
  timer;
$("#tabs").addEventListener("wheel",e=>{
  const strip=e.currentTarget;
  if(e.deltaY && !e.ctrlKey && strip.scrollWidth>strip.clientWidth){
    e.preventDefault();
    strip.scrollLeft+=e.deltaY*(e.deltaMode===1?32:1);
  }
},{passive:false});
for (const b of document.querySelectorAll("[data-a]"))
  b.onclick = () => send(b.dataset.a);
for (const f of document.forms)
  f.onsubmit = (e) => {
    e.preventDefault();
    send("go", f.elements[0].value);
    f.elements[0].blur();
    f.reset();
  };
const editor=$("#editor"),site=$("#site");
const sideItems=[
  ["expand",tr("Меню"),"M4 6h16M4 12h16M4 18h16"],
  ["new",tr("Нова вкладка"),"M12 4v16M4 12h16"],
  ["addSite",tr("Додати сайт"),"M14 20H5V4h14v8M15 17h7m-3.5-3.5v7M8 8h8M8 12h4"],
  ["game",tr("Ігровий режим"),"M8 6h8c3 0 4 3 5 8s-1 7-4 4l-2-2H9l-2 2c-3 3-5 1-4-4s2-8 5-8zM7 11h4m-2-2v4m6-2h.1M17 9h.1"],
  ["incognito",tr("Інкогніто"),"M2 12h20M6 12l2-8 4 1 4-1 2 8M10 17h4 M10 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0"],
  ["tor",tr("Інкогніто з Tor"),"M12 2a10 10 0 0 0 0 20V2zm0 4a6 6 0 0 0 0 12m0-8a2 2 0 0 0 0 4M15 2.5a10 10 0 0 1 0 19M15 7a6 6 0 0 1 0 10"],
  ["tasks",tr("Диспетчер завдань"),"M3 4h18v14H3zM8 21h8M6 12h3l2-5 3 8 2-4h2"],
  ["downloads",tr("Завантаження"),"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"],
  ["history",tr("Історія"),"M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l4 2"],
  ["shield",tr("Захист"),"M12 3l8 3v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6"],
  ["passwords",tr("Паролі"),"M14 3a6 6 0 1 1-3 11L5 20H2v-4l6-6a6 6 0 0 1 6-7z M16 7l1 1"],
  ["cards",tr("Картки"),"M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2z M2 10h20M6 15h4"],
  ["extensions",tr("Розширення"),"M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 0 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 1 0-6z"],
  ["profiles",tr("Профілі"),"M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M4 21v-2q0-5 8-5t8 5v2"],
  ["settings",tr("Налаштування"),"M4 7h5m4 0h7M4 17h9m4 0h3M9 5h4v4H9zM13 15h4v4h-4z"]
];
for(const [id,title,path] of sideItems){
  const b=button($("#side"),"",()=>["cards","passwords"].includes(id)?send("vault",id):send(id));
  b.id="side-"+id;b.title=id==="tasks"?title+" · Shift+Esc":title;b.setAttribute("aria-label",title);
  b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="'+path+'"/></svg><span>'+title+'</span>';
}
for(const b of [$("#side-extensions"),$("[data-a=extensions]")]){
  b.onclick=()=>{
    const r=b.getBoundingClientRect();
    send("extensions",{x:r.right+4,y:b.id?r.top:r.bottom+6});
  };
}
for(const k of ["cards","passwords"])$("#"+k).onclick=()=>send("vault",k);
$("#shield").onchange=()=>send("shield");
window.browserX.profiles(()=>category("profiles"));
$("#createProfile").onsubmit=e=>{
  e.preventDefault();send("createProfile",e.target.elements[0].value)
};
let profileKey="";
$("#side").onmouseenter=()=>{if($("#rail").value==="auto")send("hover",true)};
$("#side").onmouseleave=()=>{if($("#rail").value==="auto")send("hover",false)};
$("#rail").onchange=e=>send("options",{rail:e.target.value});
$("#restore").onchange=e=>send("options",{restore:e.target.checked});
for(const select of [$("#level"),$("#metricLevel")]){
  ["Низький","Середній","Високий","Агресивний"].forEach((name,i)=>select.add(new Option(tr(name),i+1)));
  select.onchange=()=>send("options",{level:Number(select.value)});
}
const format=n=>n.toLocaleString(lang,{maximumFractionDigits:2});
function amount(bytes){
  const unit=bytes>=1e9?1e9:bytes>=1e6?1e6:1000;
  return format(bytes/unit)+" "+(unit===1e9?"GB":unit===1e6?"MB":"KB")
}
function counters(box,count){
  if(box.dataset.count===String(count))return;
  box.dataset.count=count;box.replaceChildren();
  for(const [value,label] of [[format(count),"Заблоковано реклами й трекерів"],["≈ "+amount(count*30000),"Заощаджено трафіку"],["≈ "+format(count/1200)+" "+tr("хв"),"Заощаджено часу"]]){
    const cell=document.createElement("span"),big=document.createElement("strong"),caption=document.createElement("small");
    big.textContent=value;caption.textContent=tr(label);cell.append(big,caption);box.append(cell)
  }
}
const transfer=(action,id)=>send("transfer",{action,id});
$("#clearTransfers").onclick=()=>transfer("clear");
let lastTransfers="";
function panels(d){
  const root=document.documentElement;
  root.dataset.rail=d.config.rail;
  root.classList.toggle("peek",d.hovering);
  root.classList.toggle("private",d.incognito);
  $("#privateInfo").hidden=!d.incognito;
  $("#home").classList.toggle("minimal",d.config.minimal&&!d.incognito);
  $("#rail").value=d.config.rail;$("#restore").checked=d.config.restore;
  $("#level").value=$("#metricLevel").value=d.config.level;
  $("#ruleNote").textContent=!d.shield?tr("Захист вимкнено"):tr(["","Основні рекламні мережі","Рекламні мережі та трекери","Додаткові трекери й адреси реклами","Додатково блокує сторонню телеметрію"][d.config.level]);
  $("#transfers").hidden=!!d.panel||!d.downloadsTab;
  counters($("#totals"),d.total);
  $("#side-downloads").classList.toggle("busy",d.running>0);
  if(!d.downloadsTab)return;
  const key=JSON.stringify(d.transfers);
  if(key===lastTransfers)return;
  lastTransfers=key;
  const files=$("#files");files.replaceChildren();
  if(!d.transfers.length)files.textContent=tr("Завантажень немає");
  for(const f of d.transfers){
    const row=document.createElement("article"),line=document.createElement("div"),title=document.createElement("strong"),status=document.createElement("p");
    line.className="line";
    title.textContent=(f.private?tr("Інкогніто")+" · ":"")+f.name;
    status.textContent=tr(({completed:"Завершено",active:"Завантаження",paused:"Призупинено",cancelled:"Скасовано",interrupted:"Перервано"})[f.state]||"Перервано")+" · "+amount(f.size)+(f.total>0?" / "+amount(f.total):"");
    row.append(title,status);
    if(["active","paused"].includes(f.state)){
      const bar=document.createElement("progress");
      if(f.total>0){bar.max=f.total;bar.value=f.size}
      row.append(bar);
      button(line,tr(f.state==="active"?"Призупинити":"Продовжити"),()=>transfer(f.state==="active"?"pause":"resume",f.id));
      button(line,tr("Скасувати"),()=>transfer("cancel",f.id));
    }else if(f.state==="completed")button(line,tr("Показати в папці"),()=>transfer("folder",f.id));
    row.append(line);files.append(row)
  }
}
function personalUI(d){
  panels(d);
  document.documentElement.classList.toggle("expanded",d.expanded);
  $("#side-expand").setAttribute("aria-expanded",String(d.expanded));
  $("#shield").checked=d.shield;
  $("#shieldStatus").textContent=d.shield?(d.cosmetic?tr("Фільтр реклами та трекерів"):tr("Лише мережевий фільтр"))+tr(" · Заблоковано ")+d.blocked:tr("Захист вимкнено");
  const key=JSON.stringify(d.profiles);
  if(key===profileKey)return;
  if(profileKey&&d.profiles.list.some(p=>p.name===$("#createProfile input").value.trim()))$("#createProfile").reset();
  profileKey=key;
  $("#users").replaceChildren();
  for(const item of d.profiles.list){
    const row=document.createElement("div");
    row.className="line entry";row.textContent=item.name;
    button(row,tr("Змінити пароль"),()=>send("changeProfilePassword",item.id));
    if(item.id===d.profiles.current){
      $("#side-profiles span").textContent=item.name;
      $("#side-profiles").title=tr("Профіль • ")+item.name;
      const tag=document.createElement("small");tag.textContent=tr("Активний");row.append(tag)
    }else{
      button(row,tr("Перейти"),()=>send("switchProfile",item.id));
      button(row,tr("Видалити"),()=>send("deleteProfile",item.id))
    }
    $("#users").append(row);
  }
}
let editing="",dragging="",markRows=[],markSet=new Set(),previousIcons;
function edit(href=""){
  editing=href;
  site.value=href;
  site.setCustomValidity("");
  $("#heading").textContent=href?tr("Редагувати закладку"):tr("Нова закладка");
  $("#delete").hidden=!href;
  editor.showModal();
  site.select();
}
$("#cancel").onclick=()=>editor.close();
$("#delete").onclick=()=>{
  send("bookmark",{href:editing,old:editing,remove:true});
  editor.close();
};
site.oninput=()=>site.setCustomValidity("");
$("#editForm").onsubmit=e=>{
  e.preventDefault();
  const raw=site.value.trim();
  try{
    if(!raw||/^(javascript|data|file|vbscript):/i.test(raw))throw Error();
    const u=new URL(raw.includes("://")?raw:"https://"+raw);
    if(!["http:","https:"].includes(u.protocol)||u.username||u.password)throw Error();
    send("bookmark",{href:u.href,old:editing});
    editor.close();
  }catch{
    site.setCustomValidity(tr("Введіть адресу HTTP або HTTPS без логіна та пароля"));
    site.reportValidity();
  }
};
function renderMarks(marks,icons){
  if(marks===undefined&&icons===previousIcons)return;
  previousIcons=icons;
  if(marks!==undefined){markRows=marks;markSet=new Set(marks)}
  const links=$("#links");
  links.replaceChildren();
  for(const href of markRows){
    const u=new URL(href);
    const tile=document.createElement("div");
    tile.className="tile";
    links.append(tile);
    const b=button(tile,"",()=>send("go",href));
    b.className="mark";
    b.draggable=true;
    b.ondragstart=e=>{
      dragging=href;
      e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setData("text/plain",href);
      tile.classList.add("moving");
    };
    const resetDrag=()=>{
      dragging="";
      links.querySelectorAll(".tile").forEach(el=>el.classList.remove("moving","target"));
    };
    b.ondragend=resetDrag;
    tile.ondragover=e=>{
      if(!dragging||dragging===href)return;
      e.preventDefault();
      e.dataTransfer.dropEffect="move";
      tile.classList.add("target");
    };
    tile.ondragleave=e=>{if(!tile.contains(e.relatedTarget))tile.classList.remove("target")};
    tile.ondrop=e=>{
      e.preventDefault();
      if(dragging&&dragging!==href)send("moveMark",{from:dragging,to:href});
      resetDrag();
    };
    b.title=href;
    b.setAttribute("aria-label",href);
    b.oncontextmenu=e=>{e.preventDefault();edit(href)};
    const img=new Image();
    img.draggable=false;
    img.alt="";
    img.referrerPolicy="no-referrer";
    img.loading="lazy";
    const fallback=()=>{
      b.innerHTML='<svg viewBox="0 0 24 24" width="29" height="29" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/></svg>';
    };
    fallback();
    if(!icons)b.textContent=u.hostname.replace(/^www\./,"").slice(0,1).toUpperCase();
    img.onload=()=>b.replaceChildren(img);
    if(icons&&u.protocol==="https:"){
      img.loading="eager";
      img.src=u.origin+"/favicon.ico";
    }
    const more=button(tile,"⋯",()=>edit(href));
    more.className="more";
    more.title=tr("Редагувати або видалити");
  }
  const plus=button(links,"＋",()=>edit());
  plus.id="plus";
  plus.title=tr("Додати закладку");
}
for (const [theme, title] of Object.entries({
  black: tr("Pure Black"),
  slate: tr("Dark Slate"),
  light: tr("Light"),
  custom: tr("Accent / Custom"),
}))
  button($("#themes"), title, () =>
    send("save", { ...p, theme }),
  ).dataset.theme = theme;
for (const k of ["enabled", "limit", "accent"])
  $("#" + k).onchange = (e) =>
    send("save", {
      ...p,
      [k]:
        k === "enabled"
          ? e.target.checked
          : k === "limit"
            ? +e.target.value
            : e.target.value,
    });
let sliding = false,
  commitKnown=false,mb = 0;
function usage() {
  const range=$("#limit");
  range.style.setProperty("--fill",((range.value-512)/7680*100)+"%");
  $("#globalUsage").textContent =
    (commitKnown?"Commit · ":tr("Оцінка пам’яті")+" · ") + mb + tr(" МБ / Ліміт: ") + $("#limit").value + tr(" МБ");
}
$("#limit").oninput = () => {
  sliding = true;
  usage();
};
$("#limit").addEventListener("change", () => (sliding = false));
let fullAddress=true,editingAddress=false;
function displayedAddress(){
  return fullAddress?url:url.replace(/^https:\/\//i,"");
}
// Only signal intent. No typed text or destination leaves the input.
for(const field of [$("#url"),$("#home input")]){
  let preparing=false;
  field.addEventListener("input",()=>{
    if(preparing||!field.value)return;
    preparing=true;
    send("navigationIntent");
    setTimeout(()=>{preparing=false},12000);
  });
}
$("#url").onfocus = e=>{
  if(editingAddress)return;
  editingAddress=true;e.target.value=url;e.target.select();
};
$("#url").onblur = e=>{
  if(document.activeElement===e.target)return;
  editingAddress=false;e.target.value=displayedAddress();
};
window.browserX.searchSettings(()=>category("search"));
window.browserX.addressMode(full=>{
  fullAddress=full;$("#url").blur();$("#url").value=displayedAddress();
});
let visits=[],engineKey="",addonKey="",previousTab;
window.browserX.manage(()=>category("extensions"));
function icon(item){
  if(!item.icon){
    const fallback=document.createElement("b");
    fallback.textContent=item.name.slice(0,1).toUpperCase();
    return fallback;
  }
  const img=new Image();
  img.alt="";
  img.src=item.icon;
  return img;
}
function showVisits(){
  const list=$("#visits");
  list.replaceChildren();
  const query=$("#filter").value.trim().toLowerCase();
  const stamp=new Intl.DateTimeFormat(document.documentElement.lang||undefined,{dateStyle:"short",timeStyle:"medium"});
  const rows=query?visits.filter(v=>(v.title+" "+v.url).toLowerCase().includes(query)):visits;
  let cursor=0;
  function batch(){
    const fragment=document.createDocumentFragment();
    while(cursor<rows.length&&fragment.childElementCount<80){
      const v=rows[cursor++];
      const line=document.createElement("div");
      line.className="line entry";
      const link=button(line,v.title||v.url,()=>send("go",v.url));
      const sub=document.createElement("small");
      sub.textContent=stamp.format(v.time)+"  ·  "+v.url;
      link.append(sub);
      button(line,"×",()=>send("forget",v)).title=tr("Видалити запис");
      fragment.append(line);
    }
    list.append(fragment);
    if(cursor<rows.length){
      const more=button(list,document.documentElement.lang==="uk"?"Показати ще":"Show more",()=>{
        more.remove();batch();
      });
    }
  }
  batch();
  if(!list.children.length)list.textContent=query?tr("Нічого не знайдено"):tr("Історія порожня");
}
$("#filter").oninput=showVisits;
$("#clear").onclick=()=>send("clearHistory");
$("#engine").onchange=e=>send("engine",{index:e.target.selectedIndex});
$("#engineForm").onsubmit=e=>{
  e.preventDefault();
  send("engine",{name:$("#engineName").value,url:$("#engineURL").value});
};
function libraryUI(d){
  if(previousTab!==d.id+":"+d.panel){
    window.scrollTo(0,0);
    previousTab=d.id+":"+d.panel;
  }
  $("#history").hidden=!d.historyTab||!!d.panel;
  if(d.visits){visits=d.visits;showVisits()}
  else if(!d.historyTab&&visits.length){visits=[];$("#visits").replaceChildren()}
  const k=JSON.stringify(d.engines);
  if(k!==engineKey){
    $("#engine").replaceChildren(...d.engines.items.map(i=>new Option(i.name)));
    $("#engine").selectedIndex=d.engines.index;
    $("#home input").placeholder=tr("Шукати в ")+d.engines.items[d.engines.index].name+tr(" або ввести URL");
    $("#engineForm").reset();
    engineKey=k;
  }
  const a=JSON.stringify(d.addons);
  const install=$("#getExtension"),exists=d.addons.some(i=>i.id===d.listing);
  install.hidden=!d.listing||!!d.panel;
  install.disabled=exists||d.downloading;
  install.textContent=exists?tr("Додано"):d.downloading?tr("Перевірка…"):tr("Встановити");
  install.onclick=()=>send("getExtension",d.listing);
  if(a!==addonKey){
    $("#pins").replaceChildren();
    $("#addons").replaceChildren();
    for(const item of d.addons){
      const line=document.createElement("div");
      line.className="line entry";
      const name=document.createElement("strong");
      name.textContent=item.name+(item.error?tr(" • Помилка завантаження"):"");
      line.append(icon(item),name);
      if(item.id)button(line,item.pinned?tr("Відкріпити"):tr("Закріпити"),()=>send("pin",item.id));
      if(item.pinned&&item.id){
        const pin=button($("#pins"),"",()=>send("action",{id:item.id,right:Math.round(pin.getBoundingClientRect().right)}));
        pin.append(icon(item));
        pin.title=item.name+tr(" • ПКМ — відкріпити");
        pin.setAttribute("aria-label",item.name);
        pin.oncontextmenu=e=>{e.preventDefault();send("pin",item.id)};
      }
      line.title=item.path;
      button(line,tr("Видалити"),()=>send("removeAddon",item.path));
      $("#addons").append(line);
    }
    addonKey=a;
  }
}
let movingTab=null;
function endMove(){
  movingTab=null;
  for(const el of $("#tabs").children)el.classList.remove("moving","dropBefore","dropAfter");
}
function onMenuRequest(node,show){
  let lastRight=-Infinity;
  node.addEventListener("mouseup",e=>{
    if(e.button!==2)return;
    e.preventDefault();lastRight=performance.now();show(e);
  });
  node.addEventListener("contextmenu",e=>{
    e.preventDefault();e.stopPropagation();
    if(e.button!==2||performance.now()-lastRight>500)show(e);
  });
}
function enableTabMouse(tab){
  tab.draggable=true;
  onMenuRequest(tab,e=>send("tabMenu",{id:Number(tab.dataset.id),x:e.clientX||tab.getBoundingClientRect().left}));
  tab.ondragstart=e=>{
    movingTab=tab;e.dataTransfer.effectAllowed="move";
    e.dataTransfer.setData("application/x-bx-tab",tab.dataset.id);
    tab.classList.add("moving");
  };
  tab.ondragover=e=>{
    if(!movingTab)return;
    const strip=$("#tabs"),rect=strip.getBoundingClientRect();
    if(e.clientX<rect.left+25)strip.scrollLeft-=15;
    if(e.clientX>rect.right-25)strip.scrollLeft+=15;
    if(tab===movingTab||tab.classList.contains("pinned")!==movingTab.classList.contains("pinned"))return;
    e.preventDefault();e.dataTransfer.dropEffect="move";
    tab.classList.add(movingTab.offsetLeft<tab.offsetLeft?"dropAfter":"dropBefore");
  };
  tab.ondragleave=()=>tab.classList.remove("dropBefore","dropAfter");
  tab.ondrop=e=>{
    if(!movingTab)return;
    e.preventDefault();
    send("tabMove",{from:Number(movingTab.dataset.id),to:Number(tab.dataset.id)});
    endMove();
  };
  tab.ondragend=endMove;
}
window.browserX.listen((d) => {
  const tabsChanged=!!d.tabs;
  if(tabsChanged)tabRows=d.tabs;
  else d={...d,tabs:tabRows};
  allowIcons=d.network.icons&&!d.config.game;
  personalUI(d);
  libraryUI(d);
  p = d.prefs;
  mb = d.used;commitKnown=d.commitKnown;
  if(!document.body.classList.contains(p.theme)){
    document.body.classList.remove("black","slate","custom","light");
    document.body.classList.add(p.theme);
  }
  document.body.style.setProperty("--a", p.theme === "custom" ? p.accent : "");
  $("#custom").style.display = p.theme === "custom" ? "flex" : "none";
  for (const b of document.querySelectorAll("[data-theme]"))
    b.classList.toggle("chosen", b.dataset.theme === p.theme);
  $("#enabled").checked = p.enabled;
  if (!sliding) $("#limit").value = p.limit;
  $("#accent").value = p.accent;
  usage();
  $("#status").textContent = d.status
    ? tr("Помилка Windows • ") +
      d.status +
      tr(" • останній підтверджений ліміт ") +
      d.hard +
      tr(" МБ")
    : d.hard
      ? tr("Ліміт Windows активний")
      : tr("Ліміт вимкнено");
  const memoryLabel=tr(d.estimated?"Оцінка пам’яті":"Приватна фізична пам’ять");
  $("#ram").textContent=(d.estimated?"≈":"")+d.residentMB+tr(" МБ");
  $("#ram").title=memoryLabel;
  $("#status").textContent+=" · "+memoryLabel+" "+d.residentMB+tr(" МБ");
  $("#settings").hidden = !d.settings;
  const taskView=d.panel==="tasks";
  if($("#tasks").hidden===taskView){
    $("#tasks").hidden=!taskView;
    $("#side-tasks").setAttribute("aria-pressed",String(taskView));
    window.scrollTo(0,0);
  }
  url = d.tabs.find((t) => t.id === d.id).url;
  settingsUI(d);
  if((url||d.panel||d.historyTab)&&editor.open)editor.close();
  renderMarks(d.bookmarks,allowIcons&&!d.config.minimal&&!d.incognito);
  const saved=markSet.has(url);
  $("#star").disabled=!url;
  $("#star").textContent=saved?"★":"☆";
  $("#star").title=(saved?tr("Видалити закладку"):tr("Додати закладку"))+" (Ctrl+D)";
  $("#star").classList.toggle("saved",saved);
  $("#home").hidden = !!d.panel || !!url || d.historyTab || d.downloadsTab;
  fullAddress=d.fullURL;
  if(document.activeElement!==$("#url"))$("#url").value=displayedAddress();
  if (d.focus) {
    $("#url").focus();
    $("#url").select();
  }
  for (const k of ["back", "forward"]) $("[data-a=" + k + "]").disabled = !d[k];
  const key = d.id+"-"+allowIcons;
  if (tabsChanged || last !== key) {
    last = key;
    const strip=$("#tabs");
    const existing=new Map([...strip.children].map(el=>[Number(el.dataset.id),el]));
    const changed=strip.querySelector(".selected")?.dataset.id!==String(d.id);
    for (const [index,t] of d.tabs.entries()) {
      let tab=existing.get(t.id);
      existing.delete(t.id);
      if(!tab){
        tab=document.createElement("div");
        tab.className="tab fresh";
        tab.dataset.id=String(t.id);
        enableTabMouse(tab);
        const choose=button(tab,"",()=>send("select",t.id));
        choose.draggable=true;
        choose.append(document.createElement("i"),document.createElement("span"));
        const close=button(tab,"",()=>send("close",t.id));
        close.title=tr("Закрити вкладку");
        close.innerHTML='<svg width="12" height="12" viewBox="0 0 12 12"><path d="m3 3 6 6m0-6-6 6"/></svg>';
        tab.onmousedown=e=>{if(e.button===1)e.preventDefault()};
        tab.onauxclick=e=>{if(e.button===1)send("close",t.id)};
        strip.append(tab);
      }
      if(strip.children[index]!==tab)strip.insertBefore(tab,strip.children[index]||null);
      tab.classList.toggle("selected",t.id===d.id);
      tab.classList.toggle("pinned",t.pinned);
      tab.classList.toggle("muted",t.muted);
      const choose=tab.firstElementChild;
      choose.setAttribute("aria-pressed",String(t.id===d.id));
      const stamp=JSON.stringify(t)+allowIcons;
      if(tab.rendered===stamp)continue;
      tab.rendered=stamp;
      choose.title=(t.protected?tr("Захищено")+" · ":"")+(t.pinned?"📌 ":"")+(t.muted?"🔇 ":"")+t.title+(t.url?"\n"+t.url:"");
      choose.setAttribute("aria-label",choose.title);
      choose.lastElementChild.textContent=(t.protected?"◆ ":"")+(t.frozen?"❄ ":t.sleep?"☾ ":"")+t.title;
      const iconKey=!allowIcons&&!t.incognito&&t.url?"offline":t.incognito?"private":!t.url?"home":t.sleep?"sleep":t.favicon||new URL(t.url).origin;
      if(tab.dataset.icon!==iconKey){
        tab.dataset.icon=iconKey;
        let icon=document.createElement("i");
        if(t.incognito)icon.append($("#privateBtn svg").cloneNode(true));
        else if(!t.url)icon.innerHTML='<img src="mark.png" alt="">';
        else icon=siteIcon(t.sleep?null:t.url,t.favicon);
        choose.firstElementChild.replaceWith(icon);
      }
      if(t.muted&&!choose.querySelector(".muteIcon")){
        const muted=document.createElement("b");muted.className="muteIcon";
        muted.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h4l6-5v16l-6-5H3zM17 10l5 5m0-5-5 5"/></svg>';
        choose.insertBefore(muted,choose.lastElementChild);
      }
      if(!t.muted)choose.querySelector(".muteIcon")?.remove();
    }
    for(const tab of existing.values())tab.remove();
    if(changed)strip.querySelector(".selected")?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  if (d.message) {
    clearTimeout(timer);
    $("output").hidden = false;
    $("output").textContent = d.message;
    timer = setTimeout(() => ($("output").hidden = true), 3200);
  }
});
