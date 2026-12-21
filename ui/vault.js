"use strict";
const el=id=>document.getElementById(id),cards=location.hash==="#cards",kind=cards?"cards":"passwords";
const enc=new TextEncoder(),bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function encode(a){
  let s="";
  for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));
  return btoa(s)
}
let envelope,key,salt,records,editing,busy=false;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function persist(next,newKey=key,newSalt=salt,pin=!!envelope?.pin){
  const iv=random(12);
  const box=await crypto.subtle.encrypt({name:"AES-GCM",iv},newKey,enc.encode(JSON.stringify(next)));
  const data={v:1,pin,salt:encode(newSalt),iv:encode(iv),box:encode(new Uint8Array(box))};
  await window.disk.save(data);
  envelope=data;key=newKey;salt=newSalt;records=next;
}
async function derive(pass,salt){
  const base=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function guard(fn){
  return async e=>{
    e?.preventDefault();
    if(busy)return;
    busy=true;el("error").textContent="";
    try{await fn()}catch{el("error").textContent=tr("Перевірте майстер-пароль і доступ до файлу сховища.")}
    finally{busy=false}
  }
}
el("heading").textContent=cards?tr("Банківські картки"):tr("Паролі");
el("lock").onclick=()=>window.close();
let countdown;
function delay(until){
  clearInterval(countdown);
  function refresh(){
    const left=Math.max(0,Math.ceil((until-Date.now())/1000));
    el("change").disabled=el("enter").disabled=el("master").disabled=left>0;
    el("error").textContent=left?tr("Повторний вхід через")+" "+[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,"0")).join(":"):"";
    if(!left){clearInterval(countdown);el("master").focus()}
  }
  countdown=setInterval(refresh,1000);refresh()
}
let changing=false;
function methodChanged(){
  const pin=el("method").value==="pin",current=envelope?!!envelope.pin:pin;
  el("masterLabel").textContent=current?"PIN":tr(changing?"Чинний пароль":"Майстер-пароль");
  el("newLabel").textContent=pin?tr("Новий PIN"):tr("Новий пароль");
  el("repeatLabel").textContent=tr(pin?"Повторіть PIN":"Повторіть пароль");
  el("methodHint").textContent=tr(pin?"4 цифри. PIN слабший за пароль і прив’язаний до цього облікового запису Windows.":"Мінімум 8 символів. Відновити пароль неможливо.");
  for(const id of ["master","newMaster","again"]){
    const input=el(id),numeric=id==="master"?current:pin;
    if(id!=="master"||!envelope)input.value="";
    input.inputMode=numeric?"numeric":"text";input.maxLength=numeric?4:512;
    if(numeric)input.pattern="[0-9]{4}";else input.removeAttribute("pattern");
  }
}
el("method").onchange=methodChanged;
function unlockForm(change){
  changing=change;
  el("unlock").reset();
  el("change").hidden=!envelope;
  el("change").textContent=tr(change?"Скасувати":"Змінити пароль");
  el("masterLabel").textContent=tr(change?"Чинний пароль":"Майстер-пароль");
  el("newField").hidden=!change;
  el("repeat").hidden=!!envelope&&!change;
  el("methodField").hidden=!!envelope&&!change;
  el("hint").textContent=tr("Один спосіб входу для всього сховища цього профілю.");
  methodChanged();
  el("enter").textContent=tr(change?"Зберегти":envelope?"Відкрити":"Створити сховище");
  el("unlock").hidden=false;el("master").focus();
}
el("change").onclick=()=>{if(!busy){el("error").textContent="";unlockForm(!changing)}};
el("rotate").onclick=()=>{
  if(busy)return;
  key=records=editing=null;
  el("list").replaceChildren();el("find").value="";el("entry").reset();
  el("inside").hidden=true;el("success").hidden=true;el("lock").textContent=tr("Закрити");
  unlockForm(true);
};
guard(async()=>{
  const until=await window.disk.guard("status");
  envelope=await window.disk.read();
  unlockForm(false);
  if(until)delay(until);
})();
el("unlock").onsubmit=guard(async()=>{
  const pass=el("master").value;
  const next=changing?el("newMaster").value:pass;
  const pin=el("method").value==="pin";
  if((!envelope||changing)&&((pin?!/^[0-9]{4}$/.test(next):[...next].length<8)||next!==el("again").value)){
    el("error").textContent=tr(pin?"Введіть однаковий PIN із 4 цифр.":"Паролі мають збігатися й містити щонайменше 8 символів.");return
  }
  for(const id of ["master","newMaster","again"])el(id).value="";
  if(envelope){
    const until=await window.disk.guard("begin");
    if(until){delay(until);return}
  }
  salt=envelope?bytes(envelope.salt):random(16);
  key=await derive(pass,salt);
  if(envelope){
    if(envelope.v!==1)throw Error();
    try{
      records=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(envelope.iv)},key,bytes(envelope.box))));
    }catch{key=null;delay(await window.disk.guard("status"));return}
    await window.disk.guard("success");
    if(changing){
      const fresh=random(16);
      try{await persist(records,await derive(next,fresh),fresh,pin)}
      catch(err){records=key=null;throw err}
      el("success").hidden=false;
    }
  }else await persist([],key,salt,pin);
  el("unlock").hidden=true;el("inside").hidden=false;el("lock").textContent=tr("Заблокувати");render()
});
function render(){
  const list=el("list");list.replaceChildren();
  const q=el("find").value.toLowerCase();
  for(const r of records.filter(r=>(r.kind===kind||cards&&r.kind==="wallet")&&(r.label+" "+r.user).toLowerCase().includes(q))){
    const line=document.createElement("div"),name=document.createElement("div"),info=document.createElement("small");
    line.className="record";line.dataset.kind=r.kind;name.textContent=r.label;
    info.textContent=r.kind==="wallet"?[tr("Криптогаманець"),r.user].filter(Boolean).join(" · "):cards?"•••• "+r.value.slice(-4)+" · "+r.expiry:r.user;
    name.append(info);line.append(name);
    const open=document.createElement("button"),remove=document.createElement("button");
    open.textContent=tr("Відкрити");open.onclick=()=>r.kind==="wallet"?wallet(r):edit(r);
    remove.textContent=tr("Видалити");remove.onclick=guard(async()=>{
      const dialog=el("removeDialog");
      const answer=await new Promise(done=>{
        dialog.returnValue="";
        el("yes").onclick=()=>dialog.close("yes");
        el("no").onclick=()=>dialog.close("no");
        dialog.onclose=()=>done(dialog.returnValue==="yes");
        dialog.showModal()
      });
      if(answer){await persist(records.filter(x=>x.id!==r.id));render()}
    });
    line.append(open,remove);list.append(line)
  }
  if(!list.children.length)list.textContent=q?tr("Нічого не знайдено"):tr("Записів ще немає.");
}
el("find").oninput=render;
function visible(show){
  el("value").type=show?"text":"password";
  el("cvv").type=show?"text":"password";
  el("show").textContent=show?tr("Сховати"):tr("Показати")
}
function codeOption(){
  const save=cards&&el("rememberCode").checked;
  el("cvv").disabled=!save;el("cvv").required=save;
  el("codeWarning").hidden=!save;
  if(!save)el("cvv").value="";
}
el("rememberCode").onchange=()=>{codeOption();if(!el("cvv").disabled)el("cvv").focus()};
el("expiry").oninput=e=>{
  const digits=e.target.value.replace(/\D/g,"").slice(0,4);
  e.target.value=digits.length>2?digits.slice(0,2)+"/"+digits.slice(2):digits;
};
window.addEventListener("blur",()=>visible(false));
function edit(r){
  editing=r?.id;el("entry").reset();visible(false);
  el("entry").hidden=false;el("list").hidden=true;document.querySelector(".row").hidden=true;
  el("caption").textContent=cards?tr("Назва картки"):tr("Сайт або сервіс");
  el("login").textContent=cards?tr("Ім’я власника"):tr("Логін");
  el("secret").textContent=cards?tr("Номер картки без CVV і PIN"):tr("Пароль");
  el("expiration").hidden=!cards;
  el("rememberCode").checked=cards&&!!r?.cvv;
  el("cvv").value=cards?r?.cvv||"":"";
  codeOption();
  for(const k of ["label","user","value","expiry"])el(k).value=r?.[k]||"";
  el("label").focus()
}
function cancel(){
  mask();el("wallet").reset();el("wallet").hidden=true;
  el("entry").reset();visible(false);el("entry").hidden=true;el("list").hidden=false;
  document.querySelector(".row").hidden=false;el("error").textContent="";render()
}
el("show").onclick=()=>visible(el("value").type==="password");
el("cancel").onclick=()=>{if(!busy)cancel()};
el("addWallet").hidden=!cards;
el("addWallet").onclick=()=>wallet();
let hideTimer;
function mask(){
  clearTimeout(hideTimer);el("phrase").type="password";el("reveal").textContent=tr("Показати")
}
window.addEventListener("blur",mask);
el("reveal").onclick=()=>{
  if(el("phrase").type==="text")return mask();
  el("phrase").type="text";el("reveal").textContent=tr("Сховати");
  hideTimer=setTimeout(mask,15000)
};
function words(){return el("phrase").value.match(/\S+/gu)||[]}
el("phrase").oninput=()=>{el("wordCount").textContent=words().length+" / 12 · 24"};
function wallet(r){
  if(!cards||busy)return;
  editing=r?.id;mask();el("wallet").reset();
  el("walletName").value=r?.label||"";el("network").value=r?.user||"";
  el("address").value=r?.address||"";el("phrase").value=r?.phrase||"";
  el("phrase").oninput();el("list").hidden=document.querySelector(".row").hidden=true;
  el("wallet").hidden=false;el("walletName").focus()
}
el("cancelWallet").onclick=el("cancel").onclick;
el("wallet").onsubmit=guard(async()=>{
  const parts=words(),label=el("walletName").value.trim();
  if(!cards||!label||![12,24].includes(parts.length)){
    el("error").textContent=tr("Вкажіть назву й 12 або 24 слова через пробіл.");return
  }
  mask();
  const r={id:editing||crypto.randomUUID(),kind:"wallet",label,user:el("network").value.trim(),
    address:el("address").value.trim(),phrase:parts.join(" ")};
  await persist([r,...records.filter(x=>x.id!==editing)]);cancel()
});
el("add").onclick=()=>edit();
el("entry").onsubmit=guard(async()=>{
  const r={id:editing||crypto.randomUUID(),kind,label:el("label").value.trim(),user:el("user").value.trim(),value:el("value").value,expiry:cards?el("expiry").value:""};
  if(!r.label||!r.user){el("error").textContent=tr("Заповніть обидва поля.");return}
  if(cards){
    if(el("rememberCode").checked){
      if(!/^[0-9]{3,4}$/.test(el("cvv").value)){el("cvv").reportValidity();return}
      r.cvv=el("cvv").value;
    }
    r.value=r.value.replace(/[ -]/g,"");
    const sum=[...r.value].reverse().reduce((n,d,i)=>n+(i%2?+d*2-(+d>4?9:0):+d),0);
    if(!/^\d{12,19}$/.test(r.value)||sum%10||!/^(0[1-9]|1[012])\/\d\d$/.test(r.expiry)){
      el("error").textContent=tr("Перевірте номер картки й дату у форматі ММ/РР.");return
    }
  }
  await persist([r,...records.filter(x=>x.id!==editing)]);cancel()
});
