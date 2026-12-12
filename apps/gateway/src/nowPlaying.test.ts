import assert from "node:assert/strict";
import { test } from "node:test";
import { deriveNowPlaying, formatPlaybackTime } from "../../ui/src/nowPlaying.js";

const plex = {package:"com.plexapp.android",state:3,positionMs:2469307,speed:1,durationMs:2731979,title:"When the Bough Breaks",displayTitle:"When the Bough Breaks",displaySubtitle:"Star Trek: The Next Generation",artist:"Star Trek: The Next Generation",album:"Season 1"};
const fresh = (sessions: unknown[], interactive = true, ageMs = 1744) => ({state:"fresh",ageMs,snapshot:{schema:1,access:"ok",interactive,sessions}});
test("Now Playing projects rich Plex metadata without duplication", () => {
  assert.deepEqual(deriveNowPlaying(fresh([plex]),100), {kind:"session",app:"Plex",state:"Playing",title:"When the Bough Breaks",subtitle:"Star Trek: The Next Generation",album:"Season 1",positionMs:2469307,durationMs:2731979});
});
test("Now Playing preserves Netflix paused position despite speed 1, no fake title or duration", () => {
  const v = deriveNowPlaying(fresh([{package:"com.netflix.ninja",state:2,speed:1,positionMs:882055,title:null,durationMs:null}]),3000);
  assert.equal(v.kind,"session"); if(v.kind !== "session") throw Error("Expected session");
  assert.equal(v.state,"Paused"); assert.equal(v.positionMs,882055); assert.equal(v.durationMs,undefined); assert.equal(v.title,undefined);
});
test("Now Playing supports partial metadata and zero position", () => {
  const v = deriveNowPlaying(fresh([{package:"com.apple.atve.androidtv.appletv",state:3,positionMs:0,durationMs:2108000}]),0);
  assert.equal(v.kind,"session"); if(v.kind !== "session") throw Error("Expected session");
  assert.equal(v.positionMs,0); assert.equal(v.durationMs,2108000); assert.equal(v.title,undefined);
});
test("Now Playing expires locally and ignores standby and ambiguous sessions", () => {
  assert.deepEqual(deriveNowPlaying(fresh([plex],true,14000),1000),{kind:"stale"});
  assert.deepEqual(deriveNowPlaying(fresh([plex],false),0),{kind:"standby"});
  assert.deepEqual(deriveNowPlaying(fresh([]),0),{kind:"idle"});
  assert.deepEqual(deriveNowPlaying(fresh([plex,plex]),0),{kind:"ambiguous"});
});
test("Now Playing handles optional companion, invalid data and retained stopped metadata", () => {
  for (const state of ["unconfigured","waiting","stale"]) assert.deepEqual(deriveNowPlaying({state,snapshot:null},0),{kind:state});
  assert.deepEqual(deriveNowPlaying(null,0),{kind:"unavailable"});
  assert.deepEqual(deriveNowPlaying(fresh([{package:"unknown"}]),0),{kind:"unavailable"});
  assert.deepEqual(deriveNowPlaying(fresh([{...plex,state:1}]),0),{kind:"session",app:"Plex",state:"Stopped"});
});
test("Now Playing formats reported position and duration in minutes or hours", () => {
  assert.equal(formatPlaybackTime(2469307),"41:09"); assert.equal(formatPlaybackTime(2731979),"45:31"); assert.equal(formatPlaybackTime(3661000),"1:01:01");
});
