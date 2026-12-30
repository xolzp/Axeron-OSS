{
  const shortcuts=[
    ["Ctrl+T","Нова вкладка"],["Ctrl+Shift+N","Інкогніто"],["Ctrl+W","Закрити вкладку"],
    ["Ctrl+Shift+T","Відновити закриту вкладку"],["Ctrl+Tab","Наступна вкладка"],
    ["Ctrl+Shift+Tab","Попередня вкладка"],["Ctrl+L","Адресний рядок"],["Ctrl+R","Перезавантажити"],
    ["Ctrl+D","Додати або видалити закладку"],["Ctrl+H","Історія"],["Ctrl+J","Завантаження"],
    ["Shift+Esc","Диспетчер завдань"],["Ctrl+Shift+Delete","Очистити дані"],["F11","На весь екран"],
    ["Esc","Вийти з повноекранного режиму"],["F12 / Ctrl+Shift+I","DevTools"],["Alt+F4","Закрити вікно"]
  ];
  for(const [keys,label] of shortcuts){
    const row=document.createElement("div"),kbd=document.createElement("kbd");
    kbd.textContent=keys;row.append(tr(label),kbd);$("#keyList").append(row);
  }
  const cleanup=$('[data-page="cleanup"]');
  const choices=()=>Array.from(cleanup.querySelectorAll("input:checked"),el=>el.value);
  cleanup.onchange=()=>{
    $("#wipeHours").disabled=!$("#wipeHistory").checked;
    $("#wipeNow").disabled=!choices().length;
  };
  $("#wipeNow").onclick=()=>send("clearBrowsing",{hours:Number($("#wipeHours").value),keys:choices()});
  const tasks=$("#tasks");
  function refresh(){
    if(!tasks.hidden&&!document.hidden)send("taskReport");
  }
  let timer;
  function monitor(){
    clearInterval(timer);
    if(!tasks.hidden&&!document.hidden){
      refresh();
      timer=setInterval(refresh,1000);
    }
  }
  const observer=new MutationObserver(monitor);
  observer.observe(tasks,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",monitor);
  monitor();
  const percent=n=>n.toFixed(1)+"%";
  window.browserX.tasks(data=>{
    if(tasks.hidden)return;
    $("#taskRam").textContent=(data.estimated?"≈":"")+data.mb+tr(" МБ");
    $("#taskRam").title=tr(data.estimated?"Оцінка пам’яті":"Приватна фізична пам’ять");
    $("#taskCpu").textContent=percent(data.cpu);
    $("#taskCount").textContent=data.processes.length;
    $("#taskMode").textContent=tr(data.private?"Інкогніто":"Вкладки")+" · "+data.rows.length;
    const list=$("#taskRows");
    const old=new Map([...list.children].map(el=>[Number(el.dataset.id),el]));
    const byPid=new Map(data.processes.map(p=>[p.pid,p]));
    const counts=new Map();
    for(const t of data.rows)counts.set(t.pid,(counts.get(t.pid)||0)+1);
    for(const [i,t] of data.rows.entries()){
      let row=old.get(t.id);
      old.delete(t.id);
      if(!row){
        row=document.createElement("div");row.dataset.id=t.id;
        button(row,"",()=>send("select",t.id));
        row.append(document.createElement("small"));
        button(row,tr("Вивантажити"),()=>send("taskUnload",t.id));
      }
      if(row!==list.children[i])list.insertBefore(row,list.children[i]||null);
      const [go,state,unload]=row.children;
      go.title=go.textContent=t.title;
      unload.disabled=!t.unload;
      const proc=byPid.get(t.pid);
      state.textContent=t.state+(proc?" · PID "+t.pid+" · "+(counts.get(t.pid)>1?tr("Спільний процес"):proc.mb+tr(" МБ")+" · "+percent(proc.cpu)):"");
    }
    for(const el of old.values())el.remove();
    const body=$("#processes tbody");
    body.replaceChildren();
    for(const p of data.processes){
      const row=body.insertRow();
      for(const value of [p.name,p.pid,p.mb+tr(" МБ"),percent(p.cpu)])row.insertCell().textContent=value;
    }
  });
}

{
  const section=$('[data-page="sync"]'), host=$("#syncHost"), start=$("#syncStart"), state=$("#syncState");
  const uk=lang==="uk";
  const msg=(a,b)=>uk?a:b;
  let shown=false,code="";
  const qr=$("#syncQR");
  function updateQR(image){qr.hidden=!image;if(image)qr.src=image;else qr.removeAttribute("src")}
  $("#syncHelp").textContent=msg(
    "На довіреній Wi-Fi мережі виберіть IP цього ПК і створіть код на 3 хвилини. Відскануйте QR-код або введіть код вручну в меню Axeron Sync на Android. Обидва пристрої об’єднають закладки й обміняються повними адресами звичайних вкладок. Видалення не переносяться. Не передавайте код стороннім.",
    "On trusted Wi-Fi, choose this PC’s IP and create a 3-minute code. Scan the QR or enter the code in Axeron Sync on Android. Both devices merge bookmarks and share full regular tab URLs. Deletions stay local. Keep the code private.");
  const labels={
    idle:"",done:msg("Синхронізацію завершено","Sync complete"),
    expired:msg("Час дії коду минув","Code expired"),
    error:msg("Підключення недоступне","Connection unavailable")
  };
  const view=()=>{
    const open=!section.hidden&&!$("#settings").hidden;
    if(open===shown)return;
    shown=open;
    if(!open){updateQR();code="";state.textContent="";$("#syncLinks").replaceChildren()}
    send(open?"nearbyInfo":"nearbyStop");
  };
  const watch=new MutationObserver(view);
  for(const el of [section,$("#settings")])watch.observe(el,{attributes:true,attributeFilter:["hidden"]});
  window.browserX.nearby((status,links,hosts,image)=>{
    if(!shown)return;
    if(hosts){
      host.replaceChildren(...hosts.map(h=>new Option(h,h)));
      start.disabled=!hosts.length;
    }
    code=status.includes("/")?status:"";
    updateQR(code&&image);
    host.disabled=!!code;
    start.textContent=code?msg("Скасувати","Cancel"):msg("Створити код","Create code");
    state.textContent=host.options.length?(code||labels[status]):msg("Потрібна локальна мережа і звичайна вкладка","Use a local network and a regular tab");
    $("#syncCopy").hidden=!code;
    $("#syncCopy").textContent=msg("Копіювати","Copy");
    $("#syncClear").hidden=!links.length;
    $("#syncLinks").replaceChildren();
    for(const url of links)button($("#syncLinks"),url,()=>send("nearbyOpen",url));
  });
  $("#syncClear").textContent=msg("Очистити список","Clear list");
  $("#syncClear").onclick=()=>send("nearbyClear");
  $("#syncCopy").onclick=async()=>{
    try{await navigator.clipboard.writeText(code);$("#syncCopy").textContent=msg("Скопійовано","Copied")}
    catch{$("#syncCopy").textContent=msg("Скопіюйте вручну","Copy manually")}
  };
  start.onclick=()=>send(code?"nearbyStop":"nearbyStart",host.value);
  view();
}
