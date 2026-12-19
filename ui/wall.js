(()=>{
  const modal=$("#wallDialog"),file=$("#photo"),wall=$("#wall"),sample=$("#wallSample"),shade=$("#shade"),save=$("#saveWall");
  let current=null,draft=null,previewURL="",wallURL="",revision=0;
  const db=new Promise((resolve,reject)=>{
    const request=indexedDB.open("BrowserXAppearance",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("newTab");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error)
  });
  async function store(value){
    const storage=await db;
    return new Promise((resolve,reject)=>{
      const tx=storage.transaction("newTab",value===undefined?"readonly":"readwrite");
      const objects=tx.objectStore("newTab");
      const req=value===undefined?objects.get("wallpaper"):value?objects.put(value,"wallpaper"):objects.delete("wallpaper");
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error)
    })
  }
  function paint(img,blob,url){
    if(url)URL.revokeObjectURL(url);
    img.hidden=!blob;
    if(!blob){img.removeAttribute("src");return ""}
    img.src=URL.createObjectURL(blob);
    return img.src
  }
  function apply(value){
    current=value;
    wallURL=paint(wall,value?.blob,wallURL);
    $("#home").classList.toggle("photo",!!value);
    wall.style.filter="brightness("+(100-(value?.shade??20))+"%)"
  }
  function preview(){
    previewURL=paint(sample,draft,previewURL);
    shade.disabled=!draft;shade.oninput()
  }
  function error(){$("#wallError").textContent=tr("Не вдалося завантажити або зберегти зображення")}
  $("#customize").disabled=true;
  window.wallReady=store().then(apply).catch(error).finally(()=>$("#customize").disabled=false);
  $("#customize").onclick=()=>{
    draft=current?.blob??null;shade.value=current?.shade??20;
    $("#wallError").textContent="";save.disabled=false;preview();modal.showModal()
  };
  shade.oninput=()=>sample.style.filter="brightness("+(100-Number(shade.value))+"%)";
  $("#wallClose").onclick=()=>modal.close();
  modal.onclose=()=>{revision++;draft=null;previewURL=paint(sample,null,previewURL)};
  $("#browse").onclick=()=>file.click();
  $("#removeWall").onclick=()=>{revision++;draft=null;save.disabled=false;preview()};
  file.onchange=async()=>{
    const chosen=file.files[0];file.value="";
    if(!chosen)return;
    const token=++revision;
    save.disabled=true;$("#wallError").textContent="";
    try{
      if(chosen.size>25*1024*1024||!["image/jpeg","image/png","image/webp"].includes(chosen.type))throw Error();
      const bitmap=await createImageBitmap(chosen);
      const scale=Math.min(1,3840/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext("2d",{alpha:false});
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.93));
      if(!blob)throw Error();
      if(token===revision){draft=blob;preview()}
    }catch{if(token===revision)error()}
    finally{if(token===revision)save.disabled=false}
  };
  save.onclick=async()=>{
    save.disabled=true;
    const value=draft?{blob:draft,shade:Number(shade.value)}:null;
    try{await store(value);apply(value);modal.close()}catch{error()}finally{save.disabled=false}
  };
})();
