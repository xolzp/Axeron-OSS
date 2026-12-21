const input=document.querySelector("input"),form=document.querySelector("form");
for(const el of document.querySelectorAll("[title]"))el.title=tor.text(el.title);
for(const el of document.querySelectorAll("p,#close"))el.textContent=tor.text(el.textContent);
input.placeholder=tor.text(input.placeholder);
for(const b of document.querySelectorAll("button[id]"))b.onclick=()=>tor.send(b.id);
form.onsubmit=e=>{e.preventDefault();tor.send("go",input.value);input.blur()};
tor.focus(()=>{input.focus();input.select()});
tor.listen(({verified,url,label})=>{
  document.body.classList.toggle("ready",verified);
  for(const el of form.elements)el.disabled=!verified;
  if(document.activeElement!==input||!verified)input.value=url;
  document.querySelector("output").textContent=label;
  form.querySelector("strong").title=label;
});
for(const el of form.elements)el.disabled=true;
