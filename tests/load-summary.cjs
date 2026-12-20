// Run each unpacked build with --bx-20 in its own empty working directory.
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
function summarize(dir){
  const files=fs.readdirSync(dir).filter(x=>/^load-\d+\.jsonl$/.test(x));
  assert.equal(files.length,1,"Expected one load log per directory");
  const rows=fs.readFileSync(path.join(dir,files[0]),"utf8").trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(rows.at(-1).done,true);
  const start=rows[0].time;
  const probe=rows.find(r=>r.before!==undefined);
  const before=rows.filter(r=>r.time<(probe?.time??start+66000));
  const samples=before.filter(r=>r.metrics);
  const full=samples.filter(r=>r.tabs>=20);
  assert.ok(full.length);
  const unique=fn=>new Set(before.filter(fn).map(r=>r.host)).size;
  const commit=full.map(r=>r.job.commit).sort((a,b)=>a-b);
  const mid=Math.floor(commit.length/2);
  const snapshot=full.at(-1);
  const ok=new Set(before.filter(r=>r.code>=200&&r.code<300).map(r=>r.host));
  return {
    run:path.basename(dir),
    http2xx:unique(r=>r.code>=200&&r.code<300),
    finished:unique(r=>r.title!==undefined&&ok.has(r.host)),
    tabs:snapshot.tabs,live:snapshot.live,
    blocked:snapshot.blocked,
    samples:full.length,
    medianCommitMB:(commit[mid]+commit[commit.length-1-mid])/2,
    peakSampledMB:Math.max(...samples.map(r=>r.job.commit)),
    beforeProbeMB:probe?.before,
    limitVerified:samples.every(r=>r.job.limit===2048),
    probeDenied:probe?.winError>0,
    finalProcessesInJob:snapshot.metrics.every(([pid])=>snapshot.job.pids.includes(pid)),
    abnormalExits:rows.filter(r=>r.gone||r.child).length,
    finalTabs:rows.filter(r=>r.metrics).at(-1).tabs
  }
}
console.table(process.argv.slice(2).map(summarize))
