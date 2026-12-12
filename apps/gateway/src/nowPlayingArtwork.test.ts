import assert from "node:assert/strict";
import {test} from "node:test";
import {createCompanionStore} from "./companionSnapshots.js";
import {hash,jpegFrom,matchPlexArtwork,fetchCurrentPlexArtwork} from "./nowPlayingArtwork.js";
const host="192.168.0.140", token="a".repeat(64);
const youtube={package:"com.google.android.youtube.tv",state:3,title:"Video",durationMs:123000};
const plex={package:"com.plexapp.android",state:2,title:"Episode",displaySubtitle:"Series",album:"Season 1",durationMs:123000};
const snapshot=(session:Record<string,unknown>)=>({schema:1,access:"ok",interactive:true,capturedAtEpochMs:100,capturedElapsedMs:100,sessions:[session]});
const image=Buffer.from([255,216,1,2,3,255,217]), id=hash(image);
const episode={title:"Episode",type:"episode",grandparentTitle:"Series",parentTitle:"Season 1",duration:123000,thumb:"/library/metadata/123/thumb/456",Player:{address:host}};
const sessions=(...items:unknown[])=>({MediaContainer:{Metadata:items}});
test("artwork payload is bounded, JPEG-marked and hash verified",()=>{
  assert.deepEqual(jpegFrom(image.toString("base64"),id),image);
  assert.equal(jpegFrom(image.toString("base64"),"b".repeat(64)),undefined);
  assert.equal(jpegFrom(Buffer.alloc(65537).toString("base64"),id),undefined);
  assert.equal(jpegFrom("!!!!",id),undefined);
});
test("YouTube artwork requests missing bytes, reuses the current hash and clears on change",()=>{
  let now=0;const s=createCompanionStore(host,token,()=>now);
  assert.equal(s.accept({...snapshot(youtube),artworkId:id}),true);
  assert.equal(s.status(host).artworkId,undefined);
  assert.equal(s.accept({...snapshot(youtube),artworkId:id,artworkJpeg:image.toString("base64")}),false);
  assert.equal(s.status(host).artworkId,id);
  assert.deepEqual(s.jpeg(host,id),image);
  assert.equal(s.accept({...snapshot(youtube),artworkId:id}),false);
  assert.equal(s.jpeg("192.168.0.141",id),undefined);
  now=15000;assert.equal(s.jpeg(host,id),undefined);assert.equal(s.status(host).artworkId,undefined);
  s.accept({...snapshot(plex),artworkId:id});assert.notEqual(s.status(host).artworkId,id);assert.equal(s.jpeg(host,id),undefined);
  s.accept({...snapshot(youtube),artworkId:id});assert.equal(s.status(host).artworkId,undefined);
});
test("standby, stopped and ambiguous sessions do not expose artwork",()=>{
  const s=createCompanionStore(host,token);
  for(const snap of [{...snapshot(youtube),interactive:false},{...snapshot(youtube),sessions:[youtube,plex]},snapshot({...youtube,state:1})]){
    s.accept({...snap,artworkId:id,artworkJpeg:image.toString("base64")});assert.equal(s.status(host).artworkId,undefined);assert.equal(s.jpeg(host,id),undefined);
  }
});
test("Plex requires exact TV and content match and refuses ambiguity or arbitrary image URLs",()=>{
  assert.equal(matchPlexArtwork(sessions(episode),host,plex),episode.thumb);
  assert.equal(matchPlexArtwork(sessions({...episode,Player:{address:"192.168.0.141"}}),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions({...episode,grandparentTitle:"Other"}),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions(episode,episode),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions({...episode,thumb:"https://example.com/image"}),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions({...episode,duration:130000}),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions({type:"movie",title:"Movie",thumb:"/library/metadata/7/thumb",Player:{address:host}}),host,{title:"Movie"}),"/library/metadata/7/thumb");
});
test("Plex retrieves active sessions then a fixed-server bounded image",async()=>{
  const calls:string[]=[];
  const request:typeof fetch=async(input,init)=>{
    calls.push(String(input));assert.equal(new Headers(init?.headers).get("X-Plex-Token"),token);assert.equal(init?.redirect,"error");
    if(calls.length===1)return Response.json(sessions(episode));
    return new Response(new Uint8Array(image),{headers:{"Content-Type":"image/jpeg"}});
  };
  const result=await fetchCurrentPlexArtwork("http://192.168.0.5:32400",token,host,plex,request);
  assert.deepEqual(result?.bytes,image);assert.equal(calls[0],"http://192.168.0.5:32400/status/sessions");
  assert.equal(new URL(calls[1]).searchParams.get("url"),episode.thumb);
});
test("separate artwork upload stays authenticated and normal snapshot requests recover missing artwork",async()=>{
  const {createServer}=await import("node:http");
  const {handleCompanionUpload}=await import("./companionSnapshots.js");
  const store=createCompanionStore(host,token);
  const server=createServer((req,res)=>void handleCompanionUpload(req,res,{...store,authorized:h=>store.authorized(h,host)},req.url==="/art"));
  await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
  try {
    const a=server.address();if(!a||typeof a==="string")throw Error("test address");
    const post=(path:string,body:unknown,t=token)=>fetch(`http://127.0.0.1:${a.port}${path}`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${t}`},body:JSON.stringify(body)});
    const payload={...snapshot(youtube),artworkId:id,artworkJpeg:image.toString("base64")};
    assert.equal((await post("/art",payload,"b".repeat(64))).status,401);
    assert.equal((await post("/art","x".repeat(110001))).status,413);
    const missing=await post("/snapshot",payload);assert.equal(missing.status,200);assert.equal(missing.headers.get("X-MediaThing-Artwork-Needed"),"1");
    const received=await post("/art",payload);assert.equal(received.status,200);assert.equal(received.headers.get("X-MediaThing-Artwork-Needed"),null);
    assert.deepEqual(store.jpeg(host,id),image);
  } finally {server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});

test("Plex configured name fallback requires unique matching content and duration",()=>{
  const remote={...episode,Player:{address:"203.0.113.12",title:"Bedroom TV"}};
  const name="Bedroom TV";
  assert.equal(matchPlexArtwork(sessions(remote),host,plex,name),episode.thumb);
  assert.equal(matchPlexArtwork(sessions(remote),host,plex),undefined);
  assert.equal(matchPlexArtwork(sessions(remote),host,plex,"Other TV"),undefined);
  assert.equal(matchPlexArtwork(sessions(remote),host,plex,"bedroom tv"),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,title:"Other"}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,grandparentTitle:"Other"}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,parentTitle:undefined}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,duration:undefined}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,duration:130000}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions(remote),host,{...plex,durationMs:undefined},name),undefined);
  assert.equal(matchPlexArtwork(sessions(remote,remote),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions({...remote,thumb:"https://example.com/image"}),host,plex,name),undefined);
  assert.equal(matchPlexArtwork(sessions(episode,{...remote,thumb:"/library/metadata/999/thumb"}),host,plex,name),episode.thumb);
  assert.equal(matchPlexArtwork(sessions(episode,episode,remote),host,plex,name),undefined);
});
test("Plex fetch passes configured player name through to artwork matching",async()=>{
  const remote={...episode,Player:{address:"203.0.113.12",title:"Bedroom TV"}};
  const calls:string[]=[];
  const request:typeof fetch=async(input)=>{
    calls.push(String(input));
    return calls.length===1 ? Response.json(sessions(remote)) : new Response(new Uint8Array(image),{headers:{"Content-Type":"image/jpeg"}});
  };
  const result=await fetchCurrentPlexArtwork("http://192.168.0.5:32400",token,host,plex,request,"Bedroom TV");
  assert.deepEqual(result?.bytes,image);
  assert.equal(new URL(calls[1]).searchParams.get("url"),episode.thumb);
});
