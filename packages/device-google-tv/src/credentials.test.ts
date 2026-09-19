import assert from "node:assert/strict";
import test from "node:test";

import { credentialFileName } from "./credentials.js";
import {
  isBenignGoogleTvKeyAck,
  isGoogleTvCommand
} from "./remote.js";

test("Google TV credential filenames are filesystem safe", () => {
  assert.equal(
    credentialFileName("Living Room TV.local:6467"),
    "living_room_tv.local_6467.json"
  );
});

test("Google TV command validation is case-insensitive", () => {
  assert.equal(isGoogleTvCommand("HOME"), true);
  assert.equal(isGoogleTvCommand("ok"), true);
  assert.equal(isGoogleTvCommand("volume_up"), true);
  assert.equal(isGoogleTvCommand("play_pause"), false);
  assert.equal(isGoogleTvCommand("explode"), false);
});

test("recognizes the Google TV echoed key acknowledgement", () => {
  const error = new Error(
    'Remote error: {"value":true,"message":{"remoteKeyInject":{"keyCode":"KEYCODE_HOME","direction":"SHORT"}}}'
  );

  assert.equal(isBenignGoogleTvKeyAck(error), true);
});

test("does not suppress unrelated Google TV protocol errors", () => {
  assert.equal(
    isBenignGoogleTvKeyAck(
      new Error(
        'Remote error: {"value":true,"message":{"remoteConfigure":{"code1":622}}}'
      )
    ),
    false
  );

  assert.equal(
    isBenignGoogleTvKeyAck(
      new Error(
        'Remote error: {"value":false,"message":{"remoteKeyInject":{"keyCode":"KEYCODE_HOME","direction":"SHORT"}}}'
      )
    ),
    false
  );

  assert.equal(
    isBenignGoogleTvKeyAck(new Error("ECONNRESET")),
    false
  );
});
