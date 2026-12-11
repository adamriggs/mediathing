import assert from "node:assert/strict";
import test from "node:test";
import { GoogleTvSession, isSessionCommand } from "./session.js";

test("persistent session accepts only explicit supported keys", () => {
  for (const key of ["HOME", "BACK", "UP", "DOWN", "LEFT", "RIGHT", "OK", "VOLUME_UP", "VOLUME_DOWN", "MUTE"]) {
    assert.equal(isSessionCommand(key), true);
  }
  for (const key of ["constructor", "__proto__", "toString", "PLAY_PAUSE", "home", null, 1]) {
    assert.equal(isSessionCommand(key), false);
  }
});

test("a new or closed session does not claim to be connected", () => {
  const session = new GoogleTvSession("192.0.2.1");
  assert.deepEqual(session.status(), {state: "disconnected"});
  session.close();
  session.close();
  assert.deepEqual(session.status(), {state: "disconnected"});
});
