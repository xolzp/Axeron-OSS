const input=document.querySelector("input"),form=document.querySelector("form");
const output=document.querySelector("output");
for(const svg of document.querySelectorAll("svg")){
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");
}
for(const b of document.querySelectorAll("button")){
  b.title=tor.text(b.title);
  b.setAttribute("aria-label",b.title);
  if(b.id)b.onclick=()=>tor.send(b.id);
}
input.placeholder=tor.text(input.placeholder);
input.setAttribute("aria-label",input.placeholder);
form.onsubmit=e=>{
  e.preventDefault();
  if(input.disabled||!input.value.trim())return;
  tor.send("go",input.value);input.blur();
};
tor.focus(()=>{input.focus();input.select()});
tor.listen(({verified,browsing,url,label,error})=>{
  const enteringHome=verified&&!browsing&&(input.disabled||document.body.classList.contains("browsing"));
  document.body.classList.toggle("ready",verified);
  document.body.classList.toggle("browsing",browsing);
  document.body.classList.toggle("error",error);
  for(const el of form.elements)el.disabled=!verified;
  if(enteringHome||!verified)input.value="";
  if(browsing&&document.activeElement!==input&&url)input.value=url;
  output.textContent=label;
  if(enteringHome)input.focus();
});
