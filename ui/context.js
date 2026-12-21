const menu=document.getElementById("menu");
const paths={
  fullscreen:"M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  newTab:"M12 4v16M4 12h16",
  privateTab:"M2 12h20M6 12l2-8 4 1 4-1 2 8M10 17h4M10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  tor:"M12 2a10 10 0 1 0 0 20V2zm0 4a6 6 0 0 0 0 12m0-8a2 2 0 0 0 0 4M15 2.5a10 10 0 0 1 0 19",
  history:"M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v6l3 2",
  extensions:"M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 0 0 6v5h-5a3 3 0 1 0-6 0H4z",
  preferences:"M4 7h5m4 0h7M4 17h9m4 0h3M9 5h4v4H9zM13 15h4v4h-4z",
  profile:"M20 21v-2a8 6 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  about:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.4",
  exit:"M12 3v9M6 5a9 9 0 1 0 12 0",
  duplicate:"M8 8h13v13H8zM5 16H3V3h13v2M11 14.5h7M14.5 11v7",
  pinTab:"m15 3 6 6-3 1-5 5v4l-8-8h4l5-5zM9 15l-6 6",
  mute:"M3 9h4l6-5v16l-6-5H3zM17 10l5 5m0-5-5 5",
  sound:"M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8M19 5q6 7 0 14",
  sidebar:"M3 4h18v16H3zM9 4v16M6 8v1m0 3v1",
  closeTab:"M5 5l14 14M19 5 5 19",
  others:"M8 4h13v13H8zM4 8v13h13M12 8l5 5m0-5-5 5",
  restoreTab:"M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v6l3 2",
  emoji:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 14q4 5 8 0M9 9h.1M15 9h.1",
  undo:"M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3",
  redo:"m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h3",
  cut:"M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M8 8l12 12M8 16 20 4",
  copy:"M8 8h12v13H8zM5 16H3V3h12v2",
  clean:"M10 14l4-4M8 11l-3 3a4 4 0 0 0 6 6l3-3M16 13l3-3a4 4 0 0 0-6-6l-3 3M4 2v5M1.5 4.5h5M20 17v5m-2.5-2.5h5",
  paste:"M8 5H4v16h16V5h-4M8 3h8v5H8zM8 12h8M8 16h5",
  go:"M3 12h18m-7-7 7 7-7 7",
  delete:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  all:"M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M8 8h8v8H8z",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
  full:"M3 5h18v14H3zM3 10h18M6 7.5h.1M9 7.5h.1",
  back:"M20 12H4m7-7-7 7 7 7",
  reload:"M20 10a8 8 0 1 0-2 8M20 4v6h-6",
  link:"m10 14 4-4M9 10l-4 4a4 4 0 0 0 6 6l4-4M15 14l4-4a4 4 0 0 0-6-6L9 8",
  open:"M13 3h8v8m0-8L10 14M10 5H4v15h15v-6",
  download:"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  image:"M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h.5",
  star:"m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  print:"M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6z",
  inspect:"M10 3H3v18h18v-7M10 10l12 4-5 2-2 5z",
  tools:"M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18"
};
Object.assign(paths,{forward:paths.go,find:paths.search,copyImage:paths.copy,imageLink:paths.link,saveImage:paths.download});
let id,x,y;
function pick(key=""){if(id)window.popup.pick(id,key)}
function position(){
  menu.style.left=Math.max(8,Math.min(x,innerWidth-menu.offsetWidth-8))+"px";
  menu.style.top=Math.max(8,Math.min(y,innerHeight-menu.offsetHeight-8))+"px";
}
window.popup.clear(()=>{id=null;menu.hidden=true;menu.replaceChildren()});
window.popup.listen(data=>{
  ({id,x,y}=data);
  document.body.className=data.theme;
  document.body.style.setProperty("--accent",data.theme==="custom"?data.accent:"");
  menu.replaceChildren();
  for(const row of data.rows){
    const {key,text,hot,enabled,extra}=row;
    if(!key){menu.append(document.createElement("hr"));continue}
    const b=document.createElement("button");
    b.dataset.action=key;b.disabled=!enabled;
    b.setAttribute("role",key==="full"?"menuitemcheckbox":"menuitem");
    if(key==="full")b.setAttribute("aria-checked",String(!!hot));
    b.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key.split(":")[0]]+'"/></svg>';
    for(const [tag,value] of [["span",text],["small",extra],["kbd",hot]]){
      if(value){const el=document.createElement(tag);el.textContent=value;b.append(el)}
    }
    b.onclick=()=>pick(key);menu.append(b);
    if(key==="emoji"){
      b.onclick=()=>{
        const grid=document.createElement("div");grid.className="faces";
        for(const icon of ["😀","😄","😂","😉","😊","😍","😎","🤔","🥳","😢","❤️","🔥","👍","👏","🙏","✨","✅","🎉"]){
          const face=document.createElement("button");face.textContent=icon;face.onclick=()=>pick(icon);grid.append(face)
        }
        b.replaceWith(grid);position();grid.firstChild.focus()
      }
    }
  }
  menu.hidden=false;menu.scrollTop=0;position();
});
document.onpointerdown=e=>{if(!menu.contains(e.target))pick()};
document.oncontextmenu=e=>e.preventDefault();
document.onkeydown=e=>{
  if(e.key==="Escape")return pick();
  const keys={z:"undo",y:"redo",x:"cut",c:"copy",v:"paste",a:"all",r:"reload",p:"print",w:"closeTab"};
  const key=e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==="t"?"restoreTab":e.ctrlKey?keys[e.key.toLowerCase()]:e.key==="Delete"?"delete":e.key==="F12"?"tools":null;
  if(key){e.preventDefault();pick(key);return}
  if(!["ArrowDown","ArrowUp","Home","End","Tab"].includes(e.key))return;
  e.preventDefault();
  const list=[...menu.querySelectorAll("button:enabled")],i=list.indexOf(document.activeElement);
  const prev=e.key==="ArrowUp"||e.shiftKey;
  list[e.key==="Home"?0:e.key==="End"?list.length-1:prev?(i<=0?list.length-1:i-1):(i+1)%list.length]?.focus()
};
