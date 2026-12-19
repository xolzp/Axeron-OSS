const {latest}=require("../dist/updates.js");
const assert=require("node:assert/strict");
const test=require("node:test");
const mock=(tag_name,opts={})=>async()=>Response.json({tag_name,prerelease:false,draft:false,...opts});
test("stable semantic version ordering",async()=>{
  assert.deepEqual(await latest("1.9.0",mock("v1.10.0")),{status:"available",version:"1.10.0"});
  for(const v of ["1.1.0","v1.0.99","0.9.99"])assert.equal((await latest("1.1.0",mock(v))).status,"current");
});
test("reject nonstable, malformed and failed responses",async()=>{
  for(const req of [mock("v2.0.0",{draft:true}),mock("v2.0.0",{prerelease:true}),mock("invalid"),async()=>new Response(null,{status:403}),async()=>{throw Error("offline")}])
    assert.equal((await latest("1.1.0",req)).status,"error");
});
