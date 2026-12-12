import assert from "node:assert/strict";
import { test } from "node:test";
import { createCompanionStore, normalizeSnapshot } from "./companionSnapshots.js";
const token = "a".repeat(64), host = "192.168.0.140";
const sample = {schema:1,capturedAtEpochMs:1797082783122,capturedElapsedMs:132335752,interactive:true,access:"ok",sessions:[{package:"com.netflix.ninja",state:2,positionMs:882055,speed:1,title:null,actions:1049468,extra:"not retained"}]};
test("companion uses separate token, private configured host and exact source address",()=>{
  const s=createCompanionStore(host,token,()=>0,"b".repeat(64));
  assert.equal(s.authorized(`Bearer ${token}`,host),true);
  assert.equal(s.authorized(`Bearer ${token}`,`::ffff:${host}`),true);
  assert.equal(s.authorized(`Bearer ${token}`,"192.168.0.141"),false);
  assert.equal(s.authorized(`Bearer ${"b".repeat(64)}`,host),false);
  assert.throws(()=>createCompanionStore(host,token,()=>0,token));
  assert.throws(()=>createCompanionStore("8.8.8.8",token));
  assert.equal(createCompanionStore(undefined,undefined).enabled,false);
});
test("snapshot projects known fields and preserves paused state independent of speed",()=>{
  const s=normalizeSnapshot(sample);
  assert.equal(s.sessions[0].state,2); assert.equal(s.sessions[0].speed,1);
  assert.equal(s.sessions[0].extra,undefined);
  assert.equal(s.sessions[0].durationMs,null);
  assert.throws(()=>normalizeSnapshot({...sample,sessions:[{package:"other"}]}));
  assert.throws(()=>normalizeSnapshot({...sample,access:"SecurityException"}));
});
test("companion status is host-scoped and stale snapshots are not exposed",()=>{
  let now=0; const s=createCompanionStore(host,token,()=>now);
  assert.equal(s.status(host).state,"waiting");
  s.accept(sample); assert.equal(s.status(host).state,"fresh");
  assert.equal(s.status("192.168.0.147").state,"unconfigured");
  s.accept({...sample,interactive:false,sessions:[]});
  assert.equal(s.status(host).snapshot?.interactive,false);
  now=15_000; assert.equal(s.status(host).state,"stale"); assert.equal(s.status(host).snapshot,null);
});

test("upload handler rejects missing auth and invalid or oversized bodies, accepts a valid snapshot",async()=>{
  const {createServer} = await import("node:http");
  const {handleCompanionUpload} = await import("./companionSnapshots.js");
  const store = createCompanionStore(host,token);
  // A loopback-only test server simulates the known TV source address. Production checks the socket address.
  const server = createServer((req,res)=>{ void handleCompanionUpload(req,res,{...store,authorized:(h)=>store.authorized(h,host)}); });
  await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  try {
    const addr=server.address(); if (!addr || typeof addr==="string") throw new Error("No test address");
    const url=`http://127.0.0.1:${addr.port}/api/companion/snapshot`;
    const post=(body:string,auth=true)=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:`Bearer ${token}`}:{})},body});
    assert.equal((await post(JSON.stringify(sample),false)).status,401);
    assert.equal((await post("not json")).status,400);
    assert.equal((await post("x".repeat(16385))).status,413);
    assert.equal((await post(JSON.stringify(sample))).status,200);
    assert.equal(store.status(host).state,"fresh");
  } finally { server.closeAllConnections(); await new Promise<void>(resolve=>server.close(()=>resolve())); }
});
