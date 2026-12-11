import assert from "node:assert/strict";
import test from "node:test";
import { buildPlexLink } from "./plexLinks.js";
const server = "a".repeat(40);
test("Plex movie details link preserves the encoded metadata path", () => {
  assert.equal(buildPlexLink(server, "123", "details", {type:"movie"}), `plex://libraries/${server}/unmatched/%2Flibrary%2Fmetadata%2F123`);
});
test("Plex episode details opens its parent series using the TV route", () => {
  assert.equal(buildPlexLink(server, "35685", "details", {type:"episode",grandparentRatingKey:"35666"}), `plex://libraries/${server}/unmatched/tv/%2Flibrary%2Fmetadata%2F35666`);
});
test("Plex series details supports a series key and numeric parent IDs", () => {
  const expected = `plex://libraries/${server}/unmatched/tv/%2Flibrary%2Fmetadata%2F35666`;
  assert.equal(buildPlexLink(server, "35666", "details", {type:"show"}), expected);
  assert.equal(buildPlexLink(server, "35685", "details", {type:"episode",grandparentRatingKey:35666}), expected);
});
test("Plex start link targets the exact item and does not promise resume", () => {
  const link = new URL(buildPlexLink(server, "/library/metadata/456", "start", {type:"episode",grandparentRatingKey:"123"}));
  assert.equal(link.searchParams.get("uri"), `server://${server}/com.plexapp.plugins.library/library/metadata/456`);
  assert.equal(link.searchParams.has("viewOffset"), false);
});
test("Plex details refuses missing or invalid metadata rather than launching the wrong page", () => {
  assert.throws(() => buildPlexLink(server, "1", "details"));
  assert.throws(() => buildPlexLink(server, "1", "details", {type:"episode"}));
  assert.throws(() => buildPlexLink(server, "1", "details", {type:"episode",grandparentRatingKey:"1?x=2"}));
  assert.throws(() => buildPlexLink(server, "1", "details", {type:"track"}));
});
test("Plex link rejects arbitrary URLs and invalid server IDs", () => {
  assert.throws(() => buildPlexLink(server, "https://example.com", "start"));
  assert.throws(() => buildPlexLink(server, "1?x=2", "details", {type:"movie"}));
  assert.throws(() => buildPlexLink("bad/server", "1", "details", {type:"movie"}));
});
