const day=86400, site="https://xolzp.github.io";
const now=()=>Math.floor(Date.now()/1000);
function reply(data,status=200,type="application/json"){
  return new Response(typeof data==="string"?data:JSON.stringify(data),{status,headers:{
    "Content-Type":type,"Access-Control-Allow-Origin":site,
    "Access-Control-Allow-Headers":"Authorization,Content-Type","Access-Control-Allow-Methods":"GET, OPTIONS",
    "X-Content-Type-Options":"nosniff","Cache-Control":"no-store"
  }});
}
async function digest(s){
  return new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
}
async function authorized(request,secret){
  if(!secret||secret.length<32)return false;
  const a=await digest(request.headers.get("Authorization")||"");
  const b=await digest("Bearer "+secret);
  return a.reduce((d,v,i)=>d|(v^b[i]),0)===0;
}
async function heartbeat(r,db,time){
  if(!r.headers.get("content-type")?.startsWith("application/json") ||
     !Number(r.headers.get("content-length"))||Number(r.headers.get("content-length"))>180)return reply({},400);
  const body=await r.json().catch(()=>null);
  if(!body||Object.keys(body).length!==2||typeof body.id!=="string"||typeof body.version!=="string"||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.id)||
    !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(body.version))return reply({},400);
  const key=Array.from(await digest(body.id),v=>v.toString(16).padStart(2,"0")).join("");
  await db.prepare("INSERT INTO installs VALUES(?,?,?) ON CONFLICT(digest) DO UPDATE SET seen=excluded.seen,version=excluded.version WHERE installs.seen <= excluded.seen-60")
    .bind(key,body.version,time).run();
  return reply({ok:true});
}
export async function snapshot(db,time){
  await db.batch([
    db.prepare("INSERT OR REPLACE INTO samples SELECT ?,count(*) FROM installs WHERE seen>?").bind(Math.floor(time/600)*600,time-900),
    db.prepare("INSERT INTO record VALUES(1,(SELECT online FROM samples ORDER BY bucket DESC LIMIT 1)) ON CONFLICT(id) DO UPDATE SET peak=max(record.peak,excluded.peak)"),
    db.prepare("DELETE FROM samples WHERE bucket<?").bind(time-366*day),
    db.prepare("DELETE FROM installs WHERE seen<=?").bind(time-30*day)
  ]);
}
async function handle(r,env){
  const url=new URL(r.url),db=env.DB,time=now();
  if(r.method==="OPTIONS")return reply({});
  if(r.method==="POST"&&url.pathname==="/beat")return heartbeat(r,db,time);
  if(r.method!=="GET")return reply({},405);
  if(["/online","/badge.svg"].includes(url.pathname)){
    const n=await db.prepare("SELECT count(*) AS n FROM installs WHERE seen>?").bind(time-900).first("n");
    if(url.pathname==="/badge.svg")return reply('<svg xmlns="http://www.w3.org/2000/svg" width="152" height="24"><rect width="152" height="24" fill="#10252b" rx="6"/><circle cx="14" cy="12" r="4" fill="#61e7cb"/><text x="27" y="16" font-family="sans-serif" font-size="12" fill="white">'+n+' online · opt-in</text></svg>',200,"image/svg+xml");
    return reply({online:n,asOf:time});
  }
  if(url.pathname!=="/stats")return reply({},404);
  if(!await authorized(r,env.ADMIN_KEY))return reply({error:"Unauthorized"},401);
  const days=Number(url.searchParams.get("days"))||1;
  if(![1,7,30,365].includes(days))return reply({},400);
  const width=days===1?600:days===7?3600:days===30?21600:day;
  const [counts,versions,history,peak]=await db.batch([
    db.prepare("SELECT count(*) FILTER(WHERE seen>?) AS online,count(*) FILTER(WHERE seen>?) AS daily,count(*) FILTER(WHERE seen>?) AS weekly,count(*) AS monthly FROM installs WHERE seen>?").bind(time-900,time-day,time-7*day,time-30*day),
    db.prepare("SELECT version,count(*) AS n FROM installs WHERE seen>? GROUP BY version ORDER BY n DESC LIMIT 50").bind(time-30*day),
    db.prepare("SELECT (bucket/?)*? AS t,max(online) AS n FROM samples WHERE bucket>? GROUP BY 1 ORDER BY 1").bind(width,width,time-days*day),
    db.prepare("SELECT peak FROM record WHERE id=1")
  ]);
  return reply({...counts.results[0],versions:versions.results,history:history.results,peak:peak.results[0]?.peak??0,asOf:time});
}
export default {
  async fetch(r,env,ctx){
    try{
      if(env.LIMITER){
        const key=r.headers.get("CF-Connecting-IP")||"unknown";
        if(!(await env.LIMITER.limit({key})).success)return reply({},429);
      }
      const url=new URL(r.url);
      if(ctx&&r.method==="GET"&&["/online","/badge.svg"].includes(url.pathname)){
        const key=url.origin+url.pathname;
        const cached=await caches.default.match(key);
        if(cached)return cached;
        const response=await handle(r,env);
        response.headers.set("Cache-Control","public, max-age=30");
        ctx.waitUntil(caches.default.put(key,response.clone()));
        return response;
      }
      return await handle(r,env);
    }catch{return reply({error:"Unavailable"},503)}
  },
  scheduled(event,env,ctx){ctx.waitUntil(snapshot(env.DB,Math.floor(event.scheduledTime/1000)))}
};
