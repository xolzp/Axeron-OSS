const {lang,selected,system,messages}=window.locale;
function tr(s){
  const key=s.trim().replace(/\s+/g," ");
  return Object.hasOwn(messages,key)?s.replace(/\S[\s\S]*\S|\S/,()=>messages[key]):s
}
document.documentElement.lang=lang;
const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
while(walker.nextNode()){
  const node=walker.currentNode;
  if(node.nodeValue.trim())node.nodeValue=tr(node.nodeValue);
}
for(const attr of ["placeholder","title","aria-label"]){
  for(const el of document.querySelectorAll("["+attr+"]"))el.setAttribute(attr,tr(el.getAttribute(attr)));
}
const picker=document.querySelector("#language");
if(picker){
  const names={en:"English",uk:"Українська",ru:"Русский",es:"Español",de:"Deutsch"};
  picker.add(new Option(tr("Автоматично")+" · "+names[system],"auto"));
  for(const [code,name] of Object.entries(names))picker.add(new Option(name,code));
  picker.value=selected;
  picker.onchange=()=>window.browserX.send("language",picker.value)
}
