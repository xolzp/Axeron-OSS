// Convert the supplied logo to the multi-resolution Windows application icon.
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),path=require("node:path");
app.setPath("userData",fs.mkdtempSync(path.join(app.getPath("temp"),"bx-icon-")));
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,webPreferences:{sandbox:true}});
  await w.loadFile(path.join(__dirname,"ui/start.html"));
  const sizes=[16,20,24,32,40,48,64,128,256];
  const pngs=await w.webContents.executeJavaScript(`(async()=>{
    const img=new Image();img.src="brand.png";await img.decode();
    return ${JSON.stringify(sizes)}.map(n=>{
      const c=document.createElement("canvas");c.width=c.height=n;
      const ctx=c.getContext("2d");ctx.imageSmoothingQuality="high";
      ctx.roundRect(0,0,n,n,n*.225);ctx.clip();
      ctx.fillStyle="black";ctx.fillRect(0,0,n,n);ctx.drawImage(img,0,0,n,n);
      return c.toDataURL().split(",")[1]
    })
  })()`);
  const parts=pngs.map(s=>Buffer.from(s,"base64")),header=Buffer.alloc(6+16*parts.length);
  header.writeUInt16LE(1,2);header.writeUInt16LE(parts.length,4);
  let pos=header.length;
  parts.forEach((buf,i)=>{
    const offset=6+i*16;
    header[offset]=header[offset+1]=sizes[i]%256;
    header.writeUInt16LE(1,offset+4);header.writeUInt16LE(32,offset+6);
    header.writeUInt32LE(buf.length,offset+8);header.writeUInt32LE(pos,offset+12);pos+=buf.length;
  });
  fs.writeFileSync(path.join(__dirname,"icon.ico"),Buffer.concat([header,...parts]));
  fs.writeFileSync(path.join(__dirname,"ui/mark.png"),parts.at(-1));
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
