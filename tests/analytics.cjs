const test=require('node:test');
const assert=require('node:assert/strict');
const {Analytics,heartbeat}=require('../dist/analytics');
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');

test('the public counter is accessible at every shield level and only exposes totals',async t=>{
  const {filter}=require('../dist/shield');
  const js=fs.readFileSync(path.join(__dirname,'../docs/site.js'),'utf8');
  const url=js.match(/get\("(https:\/\/[^"]+\/online)"\)/)[1];
  for(const level of [1,2,3,4]){
    assert.equal(filter(url,'xhr','https://xolzp.github.io/Axeron-OSS/',level),false);
  }
  const {default:worker}=await import('../analytics/community.mjs');
  const original=globalThis.caches;
  t.after(()=>{if(original)globalThis.caches=original;else delete globalThis.caches});
  globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
  const env={LIMITER:{limit:async()=>({success:true})},COUNTER:{fetch:async(...args)=>{
    assert.deepEqual(args,['https://axeron-analytics.axeron-xolzp.workers.dev/online']);
    return Response.json({online:0,asOf:123,extra:'private'});
  }}};
  const response=await worker.fetch(new Request(url+'?test=1',{headers:{Authorization:'Bearer fake'}}),env,{waitUntil(){}});
  assert.deepEqual(await response.json(),{online:0,asOf:123});
  for(const path of ['/stats','/beat'])assert.equal((await worker.fetch(new Request(new URL(path,url)),env)).status,404);
  assert.equal((await worker.fetch(new Request(url,{method:'POST'}),env)).status,405);
});

test('usage is opt-in, per profile, cancellable, private and throttled',async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ax-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const calls=[];
  const send=async(url,opts)=>{calls.push(opts);return new Response('ok')};
  const a=new Analytics(dir,dir,'1.5.0',send);
  await a.poll(true);
  assert.equal(calls.length,0);
  assert.equal(fs.existsSync(path.join(dir,'usage-id')),false);
  assert.ok(a.choose(true));
  await a.poll(false);
  assert.equal(calls.length,0);
  await a.poll(true,1);
  await a.poll(true,heartbeat);
  assert.equal(calls.length,1);
  await a.poll(true,heartbeat+1);
  assert.equal(calls.length,2);
  assert.equal(calls[0].body,calls[1].body);
  assert.deepEqual(Object.keys(JSON.parse(calls[0].body)),['id','version']);
  assert.equal(calls[0].redirect,'error');
  assert.equal(new Analytics(dir,dir,'1.5.0').enabled,true);
  const sub=fs.mkdtempSync(path.join(dir,'profile'));
  const b=new Analytics(dir,sub,'1.5.0',send);
  assert.equal(b.enabled,false);
  b.choose(true);await b.poll(true);
  assert.equal(calls[0].body,calls[2].body);
  a.choose(false);
  await a.poll(true);
  assert.equal(calls.length,3);
  const c=new Analytics(dir,sub,'1.5.0',(_,opts)=>new Promise(resolve=>{
    opts.signal.onabort=()=>resolve(new Response('aborted'));
  }));
  const pending=c.poll(true);
  await c.poll(false);
  await pending;
  assert.equal(c.request,undefined);
});

test('D1 query contract: no public details, deduplication, expiry, history and retention',async t=>{
  const {default:worker,snapshot}=await import('../analytics/worker.mjs');
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(fs.readFileSync(path.join(__dirname,'../analytics/schema.sql'),'utf8'));
  const env={ADMIN_KEY:crypto.randomUUID(),DB:{
    prepare(sql){
      const q=db.prepare(sql);let params=[];
      return {bind(...args){params=args;return this},first(k){return q.get(...params)[k]},
        run(){return q.run(...params)},all(){return {results:q.all(...params)}}};
    },
    batch(items){return items.map(i=>i.all())}
  }};
  const url='https://example.test/';
  const get=(p,key='')=>worker.fetch(new Request(url+p,{headers:{Authorization:'Bearer '+key}}),env);
  const post=data=>{
    const body=JSON.stringify(data);
    return worker.fetch(new Request(url+'beat',{method:'POST',headers:{'Content-Type':'application/json','Content-Length':String(body.length)},body}),env)
  };
  assert.equal((await get('stats')).status,401);
  assert.equal((await get('stats','wrong')).status,401);
  const payload={id:crypto.randomUUID(),version:'1.5.0'};
  assert.equal((await post({...payload,url:'forbidden'})).status,400);
  assert.equal((await post(payload)).status,200);
  await post(payload);
  const now=Math.floor(Date.now()/1000);
  await snapshot(env.DB,now);
  const pub=await (await get('online')).json();
  assert.equal(pub.online,1);
  assert.deepEqual(Object.keys(pub),['online','asOf']);
  const stats=await (await get('stats?days=7',env.ADMIN_KEY)).json();
  assert.equal(stats.history[0].n,1);
  assert.equal(stats.versions[0].version,payload.version);
  assert.equal(stats.peak,1);
  assert.notEqual(db.prepare('SELECT digest FROM installs').get().digest,payload.id);
  db.exec('UPDATE installs SET seen=seen-901');
  assert.equal((await (await get('online')).json()).online,0);
  await snapshot(env.DB,now+31*86400);
  assert.equal(db.prepare('SELECT count(*) n FROM installs').get().n,0);
});
