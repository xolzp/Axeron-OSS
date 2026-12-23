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
  const tasks=$('[data-page="tasks"]');
  function refresh(){
    if(!tasks.hidden&&!$("#settings").hidden&&!document.hidden)send("taskReport");
  }
  let timer;
  function monitor(){
    clearInterval(timer);
    if(!tasks.hidden&&!$("#settings").hidden&&!document.hidden){
      refresh();
      timer=setInterval(refresh,1000);
    }
  }
  const observer=new MutationObserver(monitor);
  for(const panel of [tasks,$("#settings")])observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",monitor);
  monitor();
  const percent=n=>n.toFixed(1)+"%";
  window.browserX.tasks(data=>{
    if(tasks.hidden||$("#settings").hidden)return;
    $("#taskRam").textContent=data.mb+tr(" МБ");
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
