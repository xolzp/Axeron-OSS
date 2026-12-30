const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {join}=require("node:path");
const core=require("../dist/browser_x.node");

test("batch process samples round sizes, expire missing PIDs and exclude shared renderers",()=>{
  const b=new core.TabBudget();
  b.measure([1,513*1024,2,600*1024,3,1024.5*1024]);
  const rows=[11,1,0,1,12,2,0,1,13,2,0,1,14,3,0,0];
  assert.equal(b.sampleMeasured(rows,0,512,0),0);
  assert.equal(b.mb(14),1025);
  assert.equal(b.mb(12),null);
  assert.equal(b.sampleMeasured(rows,0,512,5000),11);
  b.measure([]);
  assert.equal(b.sampleMeasured(rows,0,512,11000),0);
  assert.equal(b.mb(11),null);
});
test("batch lifecycle matches single-tab decisions",()=>{
  const ages=[0,9999,10000,60000,120001,300000,900001,3000000];
  for(const game of [false,true])for(const eco of [false,true]){
    const expected=ages.flatMap((age,i)=>{const a=core.lifecyclePolicy(age,true,game,eco,5);return a?[i,a]:[]});
    assert.deepEqual(core.lifecyclePlan(ages,game,eco,5),expected);
  }
});

test("Rust process accounting aggregates duplicate PIDs and expires stale samples",()=>{
  const b=new core.TabBudget();
  assert.equal(b.measure([1,512,2,1024,1,768]),2);
  assert.equal(b.processMb(1),1.25);
  assert.equal(b.heaviest([2,1],[0,10]),1);
  assert.equal(b.measure([2,2048]),2);
  assert.equal(b.processMb(1),null);
  assert.equal(b.heaviest([],[]),-1);
});

test("Rust hides static ad selectors, honors exclusions and rejects incomplete lists",()=>{
  const list="sample.org##.ad-banner\nsub.sample.org#@#.ad-banner\nsample.org##+js(test)\n";
  assert.equal(core.completeLists(list),false);
  const network=new core.Network(core.compileNetwork(list));
  assert.match(network.cosmetics("https://sample.org/"),/\.ad-banner\{display:none!important\}/);
  assert.doesNotMatch(network.cosmetics("https://sub.sample.org/"),/ad-banner/);
  assert.doesNotMatch(network.cosmetics("https://sample.org/"),/\+js/);
});

test("tab budget needs five continuous seconds and excludes shared, protected and dock renderers",()=>{
  const budget=new core.TabBudget();
  const a=[1,10,700,1],b=[2,20,600,1];
  const tick=(ms,rows,dock=0,limit=512)=>budget.sample(rows,dock,limit,ms);
  assert.equal(tick(0,a),0);
  assert.equal(budget.mb(1),700);
  assert.equal(tick(5000,[...a,2,10,700,1]),0);
  assert.equal(budget.mb(1),null);
  assert.equal(tick(5100,a),0);
  assert.equal(tick(10100,a,10),0);
  assert.equal(tick(10200,a),0);
  assert.equal(tick(15200,[1,10,700,0]),0);
  assert.equal(tick(15300,a),0);
  assert.equal(tick(20300,a,0,0),0);
  assert.equal(tick(20400,[...a,...b]),0);
  assert.equal(tick(25399,[...a,...b]),0);
  assert.equal(tick(25400,[...a,...b]),1);
  assert.equal(tick(25401,b),2);
  assert.equal(tick(26000,[]),0);
  assert.equal(budget.mb(2),null);
});

test("link clicks respect tab disposition while login windows and POST keep their native context",()=>{
  const {SiteWindows}=require("../dist/popups");
  const owner=new (require("node:events").EventEmitter)();
  owner.getURL=()=>"https://example.org/";
  let handler;
  owner.setWindowOpenHandler=fn=>{handler=fn};
  const tabs=[];
  new SiteWindows().attach(owner,false,()=>true,()=>{},(url,background)=>tabs.push({url,background}));
  const url="https://example.com/article";
  function open(disposition,features="",postBody){
    owner.emit("before-mouse-event",null,{type:"mouseDown",button:disposition==="background-tab"?"middle":"left"});
    return handler({url,disposition,features,postBody}).action;
  }
  assert.equal(open("foreground-tab","noopener,noreferrer"),"deny");
  assert.equal(open("background-tab","noopener"),"deny");
  assert.equal(open("default"),"deny");
  assert.equal(open("new-window"),"allow");
  assert.equal(open("foreground-tab","popup,width=450,height=650"),"allow");
  assert.equal(open("foreground-tab","",{data:[]}),"allow");
  assert.equal(handler({url,disposition:"foreground-tab",features:""}).action,"deny");
  assert.deepEqual(tabs,[{url,background:false},{url,background:true},{url,background:false}]);
});

test("Rust policy preserves normal, disabled, gaming and eco timers",()=>{
  assert.equal(core.apiVersion(),1);
  assert.equal(core.lifecyclePolicy(300000,true,false,false,5),1);
  assert.equal(core.lifecyclePolicy(299999,true,false,false,5),0);
  assert.equal(core.lifecyclePolicy(10000,true,true,false,5),1);
  assert.equal(core.lifecyclePolicy(120001,true,true,false,5),2);
  assert.equal(core.lifecyclePolicy(10000000,false,true,true,5),0);
  assert.equal(core.lifecyclePolicy(60000,true,false,true,5),1);
  assert.equal(core.saving(false,true,true,25,25),true);
  assert.equal(core.saving(false,true,true,-1,25),false);
  assert.equal(core.saving(false,true,false,25,25),false);
  assert.equal(core.gameTarget(true,512),512);
  assert.equal(core.gameTarget(false,8192),1024);
  assert.equal(core.pressure(1590,true,2048,false,false,true),-1);
  assert.equal(core.pressure(1700,true,2048,false,false,true),1);
  assert.equal(core.pressure(1700,true,2048,false,true,false),0);
  assert.equal(core.pressure(1900,true,2048,false,true,false),2);
  assert.equal(core.victim([],[]),-1);
  assert.equal(core.victim([150,220,220],[1,4,3]),2);
});

test("adblock network rules, explicit exceptions, level restrictions and corrupted snapshot",()=>{
  const net=new core.Network(core.compileNetwork("||example.net^$script\n@@||example.net/safe.js$script\n"));
  const check=path=>net.check("https://example.net/"+path,"https://host.org/","script","GET",true);
  assert.equal(check("ad.js"),1);
  assert.equal(check("safe.js"),-1);
  assert.equal(net.check("https://example.net/ad.js","https://example.net/","script","GET",true),0);
  assert.equal(core.block("cdn.doubleclick.net","/","image",1,false),true);
  assert.equal(core.block("notdoubleclick.net","/","image",1,false),false);
  assert.equal(core.block("cdn.local","/tracking/p.js","script",3,false),true);
  assert.equal(core.block("cdn.local","/tracking/p.js","mainFrame",4,true),false);
  const data=fs.readFileSync(join(__dirname,"../dist/shield.bin"));
  const {decode}=require("../dist/rules");
  assert.equal(decode(data).network.check("https://ads.yahoo.com/test.js","https://example.org/","script","GET",true),1);
  data[100]^=1;
  assert.throws(()=>decode(data),/Damaged/);
});

test("filter snapshot is lazy, reloads after idle and falls back on corruption",t=>{
  const root=fs.mkdtempSync(join(require("node:os").tmpdir(),"axeron-filter-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const shield=require("../dist/shield");
  const file=join(root,"easy-v3.bin");
  const stamp=Date.now(),header=Buffer.alloc(24);
  [stamp,...require("../dist/versions.json")].forEach((n,i)=>header.writeDoubleLE(n,i*8));
  fs.writeFileSync(file,Buffer.concat([header,fs.readFileSync(join(__dirname,"../dist/shield.bin"))]));
  shield.loadFilters(root);
  const blocked=()=>shield.filter("https://ads.yahoo.com/test.js","script","https://example.org/",2);
  assert.equal(blocked(),true);
  assert.equal(shield.filterState.checked,stamp);
  shield.releaseRules();
  fs.writeFileSync(file,header);
  assert.equal(blocked(),true);
  assert.equal(shield.filterState.checked,0);
});

test("download names, duplicates and Windows devices",()=>{
  assert.equal(core.downloadName("../file.txt","uid",[]),"file.txt");
  assert.equal(core.downloadName("con.txt","uid",[]),"uid-con.txt");
  assert.equal(core.downloadName("a.txt","uid",["A.txt"]),"uid-a.txt");
  assert.equal(core.downloadName("...","uid",[]),"download");
});

test("SQLite rejects private rows and keeps the last 1000 history items in order",()=>{
  const db=new core.LibraryDb(":memory:");
  db.replace("downloads","[]");
  assert.throws(()=>db.replace("downloads",JSON.stringify([{private:true,id:"1",path:"x",name:"name"}])));
  assert.equal(db.read("downloads"),"[]");
  const rows=Array.from({length:1010},(_,i)=>({time:i,url:"https://example.org/"+i,title:String(i)}));
  db.appendVisits(JSON.stringify(rows));
  db.appendVisits(JSON.stringify([{...rows.at(-1),title:"changed"}]));
  const result=JSON.parse(db.read("history"));
  assert.equal(result.length,1000);
  assert.equal(result[0].title,"changed");
  assert.equal(result.at(-1).time,10);
});

test("1.2 JSON profile migration, edits, restart and clearing without re-import",t=>{
  const root=fs.mkdtempSync(join(require("node:os").tmpdir(),"bx-migrate-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const marks=["https://github.com/","https://example.org/"];
  const items={bookmarks:marks,history:[{time:42,url:marks[0],title:"Test"}],
    downloads:[{private:false,id:"fixture",name:"x",path:"x",state:"completed",size:20,total:20}]};
  for(const [kind,rows] of Object.entries(items))fs.writeFileSync(join(root,kind+".json"),JSON.stringify(rows));
  const runner=[
    'const assert=require("node:assert/strict");',
    'require.cache[require.resolve("electron")]={exports:{app:{getPath:()=>process.argv[1]}}};',
    'const store=require("./dist/storage");const items=JSON.parse(process.argv[2]);',
    'for(const [kind,rows] of Object.entries(items))assert.deepEqual(store.collection(kind,[]),rows);',
    'store.saveCollection("bookmarks",items.bookmarks.reverse());store.saveCollection("history",[]);'
  ].join("\n");
  const run=()=>require("node:child_process").execFileSync(process.execPath,["-e",runner,root,JSON.stringify(items)],{cwd:join(__dirname,".."),windowsHide:true});
  run();
  assert.equal(fs.readFileSync(join(root,"history.json"),"utf8"),"[]");
  items.history=[];items.bookmarks.reverse();
  fs.writeFileSync(join(root,"history.json"),'[{"time":1,"url":"https://stale.test","title":"stale"}]');
  run();
});

test("task report counts each PID once, orders by memory and rounds after summation",()=>{
  const b=new core.TabBudget();
  assert.deepEqual(b.taskReport([]),[0,0]);
  assert.deepEqual(b.taskReport([1,1024,4,2,2560,3,1,1024,4]),[4,7,2,3,3,1,1,4]);
});
test("reclaim targets skip shared, dock and missing processes and prefer oldest ties",()=>{
  const b=new core.TabBudget();
  b.measure([1,2048,2,2048,3,4096,4,8192]);
  b.sampleMeasured([10,1,0,1,20,2,0,1,30,3,0,1,31,3,0,1,40,4,0,1],4,0,0);
  assert.equal(b.reclaimTarget([30,3,0,40,4,0,50,5,0]),0);
  assert.equal(b.reclaimTarget([10,1,300,20,2,100,30,3,0]),20);
});
test("browser shortcuts use physical keys across layouts with legacy fallback",()=>{
  const {physical}=require("../dist/shortcuts");
  for(const [key,code,expected] of [["ц","KeyW","w"],["Е","KeyT","t"],["і","KeyS","s"],["Tab","Tab","tab"],["R",undefined,"r"]]){
    assert.equal(physical({key,code}),expected);
  }
});

test("Rust request routing preserves platform URL handling and explicit exceptions",()=>{
  const net=new core.Network(core.compileNetwork("||doubleclick.net^$script\n@@||doubleclick.net/safe.js$script\n"));
  const src="https://news.example.org/article";
  const choose=(url,level=2,type="script")=>net.decide(url,src,type,"GET",level);
  assert.equal(choose("https://doubleclick.net/safe.js"),0);
  assert.equal(choose("https://doubleclick.net/ad.js"),1);
  assert.equal(choose("https://doubleclick.net/ad.js",4,"mainFrame"),0);
  assert.equal(core.basicDecision(src,src,"image",2),0);
  assert.equal(core.basicDecision("https://news.example.org.test/img",src,"image",2),2);
  for(const host of ["pixel.wp.com","a.b.c.pixel.wp.com","a.b.c.google-analytics.com."]){
    assert.equal(core.basicDecision("https://"+host+"/",src,"script",1),Number(host.includes("google-analytics")));
    assert.equal(core.block(host,"/","script",2,false),true);
  }
  for(const url of ["https://name:pass@x.org/a","https://[::1]/","https://x.org:9000/","https://X.org/","https://київ.ua/","ws://x.org/"]){
    assert.equal(choose(url),-1);
  }
  const {filter}=require("../dist/shield");
  assert.equal(filter("https://EXAMPLE.ORG:8443/Tracking/p.gif","image",src,3),true);
  // The bundled network rules can match /ads/ before URL normalization.
  // Isolate path policy with the controlled list above.
  assert.equal(choose("https://x.org/ads/../safe.js",3),-1);
  assert.equal(choose("https://x.org/img?q=/ads/",3),0);
  assert.equal(filter("https://x.org/ads/../safe.js","script",src,3),true);
  assert.equal(filter("https://x.org/img?q=/ads/","image",src,3),false);
});

test("sampling stays responsive under pressure and slows down while minimized",()=>{
  const delay=(used,game=false,cap=false,busy=false)=>core.sampleDelay(true,false,game,cap,busy,used,2048);
  assert.equal(delay(1535),5000);
  assert.equal(delay(1536),1000);
  assert.equal(delay(500,true),3000);
  assert.equal(delay(768,true),1000);
  assert.equal(delay(500,false,true),1000);
  assert.equal(delay(500,false,false,true),1000);
  assert.equal(core.sampleDelay(false,true,false,false,false,512,0),2000);
  assert.equal(core.sampleDelay(false,false,false,false,false,512,0),1000);
});
test("latest visit distinguishes missing history from cleared history and title edits",()=>{
  const db=new core.LibraryDb(":memory:");
  assert.equal(db.latestVisit(),null);
  db.replace("history","[]");
  assert.equal(db.latestVisit(),"null");
  const v={url:"https://example.org",time:123,title:"old"};
  db.appendVisits(JSON.stringify([v,{...v,title:"updated"}]));
  assert.equal(JSON.parse(db.latestVisit()).title,"updated");
  assert.equal(JSON.parse(db.read("history")).length,1);
});

test("deferred history imports legacy visits and preserves pending writes after release",t=>{
  const root=fs.mkdtempSync(join(require("node:os").tmpdir(),"axeron-visits-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const legacy={url:"https://old.example/",title:"old",time:1};
  fs.writeFileSync(join(root,"history.json"),JSON.stringify([legacy]));
  const run=[
    'const assert=require("node:assert/strict");',
    'require.cache[require.resolve("electron")]={exports:{app:{getPath:()=>process.argv[1]}}};',
    'const {Library}=require("./dist/library");const lib=new Library({});',
    'lib.record("https://new.example","new");lib.record("https://new.example","changed");',
    'assert.deepEqual(lib.visits.map(v=>v.title),["changed","old"]);',
    'lib.releaseHistory();assert.equal(lib.visits.length,2);lib.flushHistory();',
    'const next=new Library({});assert.equal(next.latest.title,"changed");',
    'next.history([]);next.releaseHistory();assert.equal(next.visits.length,0);'
  ].join("\n");
  require("node:child_process").execFileSync(process.execPath,["-e",run,root],{cwd:join(__dirname,".."),windowsHide:true});
});

test("game mode freezes at 2s, evicts after 45s and respects the timer setting",()=>{
  assert.deepEqual([1999,2000,45000,45001].map(age=>core.lifecyclePolicy(age,true,true,false,5)),[0,1,1,2]);
  assert.equal(core.lifecyclePolicy(50000,false,true,false,5),0);
  assert.equal(core.lifecyclePolicy(50000,true,false,false,5),0);
});
test("Windows protocol launch only accepts an explicit HTTP(S) argument",()=>{
  const {launchLink,settingsUri}=require("../dist/default-browser");
  assert.equal(launchLink(["app.exe","--","https://example.org?a=5#abc"]),"https://example.org/?a=5#abc");
  assert.equal(launchLink(["app.exe","--","http://example.org"]),"http://example.org/");
  assert.equal(launchLink(["app.exe","https://example.org/"]),undefined);
  for(const raw of ["file:///a","javascript:alert(1)","http://","https://user@example.org/","--disable-gpu"])
    assert.equal(launchLink(["--",raw]),undefined);
  assert.equal(settingsUri(19045),"ms-settings:defaultapps");
  assert.match(settingsUri(26100),/registeredAppUser=Axeron%20Browser/);
});
test("private working set API returns one measurement per PID and flags inaccessible PIDs",()=>{
  const [self,invalid]=core.privateWorkingSets([process.pid,0]);
  assert.ok(self===-1||self>0&&self<process.memoryUsage().rss/1024+4096);
  assert.equal(invalid,-1);
});
