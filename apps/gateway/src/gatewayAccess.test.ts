import assert from "node:assert/strict";
import { test } from "node:test";
import { createGatewayAccess } from "./gatewayAccess.js";
const token = "a".repeat(64);
test("loopback preserves existing access", () => {
  const a = createGatewayAccess("127.0.0.1", undefined, true);
  assert.equal(a.lan, false);
  assert.equal(a.authorized(undefined), true);
  assert.equal(a.allows("/", "GET"), true);
  assert.equal(a.allows("/api/artwork/plex", "GET"), true);
});
test("LAN refuses broad binds, missing tokens, and static UI", () => {
  for (const host of ["0.0.0.0", "::", "8.8.8.8", "localhost", "192.168.999.1"]) {
    assert.throws(() => createGatewayAccess(host, token, false));
  }
  assert.throws(() => createGatewayAccess("192.168.0.173", undefined, false));
  assert.throws(() => createGatewayAccess("192.168.0.173", "weak", false));
  assert.throws(() => createGatewayAccess("192.168.0.173", token, true));
});
test("LAN requires the exact bearer token and restricts routes and methods", () => {
  const a = createGatewayAccess("192.168.0.173", token, false);
  for (const h of [undefined, "Bearer bad", `Bearer ${"b".repeat(64)}`, token]) assert.equal(a.authorized(h), false);
  assert.equal(a.authorized(`Bearer ${token}`), true);
  assert.equal(a.allows("/api/plex/continue-watching", "GET"), true);
  assert.equal(a.allows("/api/google-tv/key", "POST"), true);
  assert.equal(a.allows("/api/google-tv/key", "GET"), false);
  assert.equal(a.allows("/api/google-tv/app", "POST"), true);
  assert.equal(a.allows("/api/google-tv/app", "GET"), false);
  assert.equal(a.allows("/api/google-tv/launch-url", "POST"), false);
  assert.equal(a.allows("/api/companion/status", "GET"), true);
  assert.equal(a.allows("/api/companion/status", "POST"), false);
  assert.equal(a.allows("/api/companion/snapshot", "POST"), false);
  assert.equal(a.allows("/api/companion/snapshot-artwork", "POST"), false);
  assert.equal(a.allows("/api/companion/artwork", "GET"), true);
  assert.equal(a.allows("/api/companion/artwork", "POST"), false);
  assert.equal(a.allows("/api/artwork/plex", "GET"), true);
  assert.equal(a.allows("/api/artwork/plex", "POST"), false);
  assert.equal(a.allows("/api/artwork/other", "GET"), false);
  assert.equal(a.allows("/", "GET"), false);
  assert.equal(a.allows("/api/health", "OPTIONS"), false);
});
