const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {Privacy,defaults}=require("../dist/privacy");
const {Analytics}=require("../dist/analytics");
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"axeron-privacy-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test("first launch requires choices, silent upgrades keep preferences",t=>{
  const dir=fixture(t),p=new Privacy(dir);
  assert.equal(p.load(),false);
  assert.equal(defaults.icons,false);
  assert.equal(defaults.ask,false);
  p.initialize({...defaults,updates:false,filters:false});
  const q=new Privacy(dir);
  assert(q.load());
  assert.deepEqual(q.choices,p.choices);
  assert.equal(p.revision,q.revision);
});
test("installer choices override previous consent, including when the prompt is requested",async t=>{
  const dir=fixture(t),p=new Privacy(dir);
  p.initialize(defaults);
  let sent=0;
  const stats=()=>new Analytics(dir,dir,"1.6.7",async()=>{sent++;return new Response()},p.revision);
  stats().choose(true);
  for(const ask of [true,false]){
    const choices={updates:false,filters:false,icons:true,ask};
    fs.writeFileSync(path.join(dir,"install.json"),JSON.stringify(choices));
    assert(p.load());
    assert.deepEqual(p.choices,choices);
    assert.equal(fs.existsSync(path.join(dir,"install.json")),false);
    assert.equal(stats().enabled,false);
    await stats().poll(true);
    assert.equal(sent,0);
    stats().choose(true);
    assert(stats().enabled);
  }
});
test("incomplete or malformed setup never enables transfers",t=>{
  const dir=fixture(t),p=new Privacy(dir);
  fs.writeFileSync(path.join(dir,"install.json"),'{"ask":true}');
  assert.throws(()=>p.load());
  assert.throws(()=>p.initialize({...defaults,icons:"false"}));
});
