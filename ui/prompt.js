const $=s=>document.querySelector(s);
$("button").onclick=()=>window.close();
onkeydown=e=>{if(e.key==="Escape")window.close()};
window.request((q,done)=>{
  $("h1").textContent=q.title;$("p").textContent=q.detail;$(".primary").textContent=q.ok;
  const pass=$("#pass"),again=$("#again"),choice=$("select");
  if(q.choices?.length>1){
    choice.hidden=false;
    for(const p of q.choices)choice.add(new Option(p.name,p.id));
    choice.value=q.selected;
    choice.onchange=()=>{if(choice.value!==q.selected)done("switch:"+choice.value)}
  }
  $("div").hidden=!q.mode;again.hidden=q.mode!=="new";
  if(q.mode){pass.required=true;pass.focus()}
  if(q.mode==="password")pass.autocomplete="current-password";
  if(q.mode==="new")pass.placeholder=tr("Новий пароль");
  again.oninput=pass.oninput=()=>pass.setCustomValidity("");
  $("form").onsubmit=e=>{
    e.preventDefault();
    if(q.mode==="new"&&(pass.value!==again.value||[...pass.value].length<8)){
      pass.setCustomValidity(tr("Паролі мають збігатися й містити щонайменше 8 символів."));pass.reportValidity();return
    }
    done(q.mode?"pass:"+pass.value:"ok");pass.value=again.value=""
  }
})
