// Public read-only endpoint. No database, credentials or access to individual records.
const headers={
  "Access-Control-Allow-Origin":"https://xolzp.github.io",
  "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff"
};
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(url.pathname!=="/online")return new Response(null,{status:404,headers});
    if(request.method!=="GET")return new Response(null,{status:405,headers});
    try{
      const key=request.headers.get("CF-Connecting-IP")||"unknown";
      if(!(await env.LIMITER.limit({key})).success)return new Response(null,{status:429,headers});
      const cacheKey=url.origin+"/online";
      const cached=await caches.default.match(cacheKey);
      if(cached)return cached;
      // Only this fixed path can be requested. Do not forward any visitor headers or parameters.
      const upstream=await env.COUNTER.fetch("https://axeron-analytics.axeron-xolzp.workers.dev/online");
      if(!upstream.ok)throw Error();
      const {online,asOf}=await upstream.json();
      if(!Number.isSafeInteger(online)||online<0||!Number.isSafeInteger(asOf))throw Error();
      const response=Response.json({online,asOf},{headers:{...headers,"Cache-Control":"public, max-age=20"}});
      ctx.waitUntil(caches.default.put(cacheKey,response.clone()));
      return response;
    }catch{return new Response(null,{status:503,headers})}
  }
};
