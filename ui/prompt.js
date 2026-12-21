const $=s=>document.querySelector(s);
$("button").onclick=()=>window.close();
onkeydown=e=>{if(e.key==="Escape")window.close()};
window.request((q,done)=>{
  $("h1").textContent=q.title;$("p").textContent=q.detail;$(".primary").textContent=q.ok;
  if(q.welcome){
    document.body.classList.add("intro");
    $("#welcome").hidden=false;
    for(const text of q.detail.split("\n")){
      const row=document.createElement("span");row.textContent=text;
      if(!$("p").children.length)$("p").replaceChildren();
      $("p").append(row);
    }
  }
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
  const method=$("#method");
  $("#setup").hidden=q.mode!=="new";
  const isPin=()=>q.mode==="new"?method.value==="pin":q.pin;
  function refresh(){
    const pin=isPin();
    for(const field of [pass,again]){
      field.value="";field.setCustomValidity("");
      field.inputMode=pin?"numeric":"text";field.maxLength=pin?4:256;
      if(pin)field.pattern="[0-9]{4}";else field.removeAttribute("pattern");
    }
    pass.placeholder=pin?"PIN":tr(q.mode==="new"?"Новий пароль":"Пароль");
    again.placeholder=pin?tr("Повторіть PIN"):tr("Повторіть пароль");
    $("#methodHint").textContent=tr(pin?"4 цифри. PIN слабший за пароль і прив’язаний до цього облікового запису Windows.":"Мінімум 8 символів. Відновити пароль неможливо.");
    if(q.mode)pass.focus();
  }
  method.onchange=refresh;refresh();
  if(q.until>Date.now()){
    const clock=()=>{
      const left=Math.ceil((q.until-Date.now())/1000);
      $(".primary").disabled=pass.disabled=left>0;
      $("#delay").textContent=left>0?tr("Повторний вхід через")+" "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"";
      if(left>0)setTimeout(clock,1000);else pass.focus();
    };clock();
  }
  again.oninput=pass.oninput=()=>pass.setCustomValidity("");
  $("form").onsubmit=e=>{
    e.preventDefault();
    if(pass.disabled)return;
    if(q.mode==="new"&&(pass.value!==again.value||(isPin()?!/^[0-9]{4}$/.test(pass.value):[...pass.value].length<8))){
      pass.setCustomValidity(tr(isPin()?"Введіть однаковий PIN із 4 цифр.":"Паролі мають збігатися й містити щонайменше 8 символів."));pass.reportValidity();return
    }
    done(q.mode?(q.mode==="new"&&isPin()?"pin:":"pass:")+pass.value:"ok");pass.value=again.value=""
  }
})
