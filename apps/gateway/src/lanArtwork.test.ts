import {test} from "node:test";
import assert from "node:assert/strict";
import {fetchLanArtwork, isPlexArtworkPath, MAX_ARTWORK_BYTES} from "./lanArtwork.js";

test("LAN artwork accepts only numeric Plex metadata image paths", () => {
  for (const path of ["/library/metadata/12/thumb/12345", "/library/metadata/42/art", "/library/metadata/42/art/123"]) assert.ok(isPlexArtworkPath(path));
  for (const path of ["http://evil.test/", "//evil.test/x", "/identity", "/library/metadata/12", "/library/metadata/12/thumb?url=http://evil.test", "/library/metadata/12/thumb/../", "/library/metadata/12/thumb/1%2f..", "/library/metadata/12/thumb\n"]) assert.equal(isPlexArtworkPath(path), false);
});
test("LAN artwork requests a fixed-size thumbnail from configured Plex only", async () => {
  const path = "/library/metadata/12/thumb/12345";
  const fake: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "http://192.168.0.68:32400");
    assert.equal(url.pathname, "/photo/:/transcode");
    assert.equal(url.searchParams.get("url"), path);
    assert.equal(url.searchParams.get("width"), "320");
    assert.equal(url.searchParams.get("height"), "180");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("X-Plex-Token"), "test-only");
    assert.equal(url.searchParams.has("X-Plex-Token"), false);
    return new Response(new Uint8Array([1,2,3]), {headers:{"content-type":"image/jpeg"}});
  };
  const result = await fetchLanArtwork("http://192.168.0.68:32400", "test-only", path, fake);
  assert.equal(result.contentType, "image/jpeg");
  assert.deepEqual([...result.bytes], [1,2,3]);
});
test("LAN artwork rejects non-image and oversized response bodies", async () => {
  const path = "/library/metadata/12/thumb/123";
  for (const response of [new Response("not image", {headers:{"content-type":"text/html"}}), new Response(new Uint8Array(MAX_ARTWORK_BYTES+1), {headers:{"content-type":"image/jpeg"}}), new Response("", {headers:{"content-type":"image/jpeg"}})]) {
    await assert.rejects(fetchLanArtwork("http://192.168.0.68:32400", "test-only", path, async () => response));
  }
  await assert.rejects(fetchLanArtwork("http://192.168.0.68:32400", "test-only", "/identity", async () => {throw new Error("Must not fetch");}), /Unsupported Plex artwork path/);
});
