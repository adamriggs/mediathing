import {test} from "node:test";
import assert from "node:assert/strict";
import {createBridgeBacklight,RECOVERY_KEY,SLEEP_LEVEL,type Brightness} from "../../ui/src/bridgeBacklight.js";
function fixture(initial:Brightness) {
  let state={...initial}; let refuse=false;
  const map=new Map<string,string>();
  const store={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);},removeItem:(key:string)=>{map.delete(key);}};
  const hardware={stateGet:async()=>({ok:true as const,response:{state:{brightness:{...state}}}}),displaySetMode:async({mode}:Pick<Brightness,"mode">)=>{if(!refuse)state.mode=mode;},displaySetLevel:async({level}:Pick<Brightness,"level">)=>{if(!refuse && state.mode==="manual")state.level=level;}};
  return {store,hardware,read:()=>({...state}),refuse:()=>{refuse=true;},allow:()=>{refuse=false;},display:createBridgeBacklight(hardware,store)};
}
test("BridgeThing sleep saves auto mode and restores the original manual preference",async()=>{
  const f=fixture({mode:"auto",level:0.7});
  await f.display.sleep(); assert.deepEqual(f.read(),{mode:"manual",level:SLEEP_LEVEL}); assert.ok(f.display.hasRecovery());
  await f.display.sleep(); await f.display.wake(); assert.deepEqual(f.read(),{mode:"auto",level:0.7}); assert.equal(f.display.hasRecovery(),false);
});
test("BridgeThing sleep never brightens a low manual level",async()=>{
  const f=fixture({mode:"manual",level:0.01}); await f.display.sleep(); assert.equal(f.read().level,0.01); await f.display.wake(); assert.equal(f.read().level,0.01);
});
test("BridgeThing recovery survives creation of a new adapter and failed wake",async()=>{
  const f=fixture({mode:"manual",level:0.8}); await f.display.sleep();
  const reloaded=createBridgeBacklight(f.hardware,f.store); f.refuse(); await assert.rejects(reloaded.wake(),/not confirmed/); assert.ok(f.store.getItem(RECOVERY_KEY));
  f.allow(); await reloaded.wake(); assert.deepEqual(f.read(),{mode:"manual",level:0.8}); assert.equal(reloaded.hasRecovery(),false);
});
test("BridgeThing refuses to dim if recovery storage cannot be written",async()=>{
  const f=fixture({mode:"auto",level:0.5});
  const display=createBridgeBacklight(f.hardware,{...f.store,setItem:()=>{throw Error("storage failed");}});
  await assert.rejects(display.sleep(),/storage failed/); assert.deepEqual(f.read(),{mode:"auto",level:0.5});
});
