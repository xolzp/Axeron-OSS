const test=require('node:test'),assert=require('node:assert/strict');
const {listen,validLink}=require('../dist/nearby.js');
const {spawn}=require('node:child_process');
const net=require('node:net');
const core=require('../dist/browser_x.node');

test("native tab plan and ordered bookmark union",()=>{
  assert.deepEqual(core.mergeLinks(['b','a'],['a','c','c']),['b','a','c']);
  assert.deepEqual(core.tabActions([0,1,0,3,0,4,0,2,950000,1],1000000,true,false,false,5),[0,2,1,2,3,0]);
  assert.deepEqual(core.tabActions([0,3,0,1],1000000,false,false,false,5),[0,0]);
  for(const [s,n] of [['localhost:8080',1],['[::1]',1],['a.org/test',2],['do not load.com',0],['тест',0]])
    assert.equal(core.addressKind(s),n);
});
test('transfer URL limits',()=>{
  for(const u of ['file:///x','javascript:1','https://user:pw@example.org','https://a.test/ q',null,'https://a.test/'+'a'.repeat(4096)])assert.equal(validLink(u),false);
  assert.ok(validLink('https://example.org/'));
});
test('Windows and Java exchange after an invalid first request',{skip:!process.env.AXERON_JAVA_TEST,timeout:20000},async t=>{
  let code,received,complete;
  const ready=new Promise(r=>code=r),finished=new Promise(r=>complete=r);
  const stop=listen('127.0.0.1',()=>({marks:['https://windows.example/'],tabs:[]}),data=>received=data,
      status=>status.includes('/')?code(status):complete(status));
  t.after(stop);
  const token=await ready;
  const port=Number(token.split(/[:/]/)[1]);
  await new Promise(resolve=>{const s=net.connect(port,'127.0.0.1',()=>s.end(Buffer.alloc(96)));s.on('close',resolve);s.on('error',()=>{})});
  assert.equal(received,undefined);
  const j=spawn('java',['-cp',process.env.AXERON_JAVA_TEST,'com.xolzp.axeron.ExchangeTest'],{windowsHide:true});
  j.stdin.end(token+'\n');
  const rc=await new Promise((r,reject)=>{j.once('error',reject);j.once('close',r)});
  assert.equal(rc,0);
  assert.equal(await finished,'done');
  assert.deepEqual(received,{marks:['https://mobile.example/'],tabs:['https://tab.example/']});
});
