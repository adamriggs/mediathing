import assert from "node:assert/strict";
import test from "node:test";
import { normalizePlexMetadata } from "./index.js";

test("normalizes a Plex episode for MediaThing", () => {
  const item = normalizePlexMetadata(
    {
      ratingKey: "123",
      type: "episode",
      title: "The Weeping Somnambulist",
      grandparentTitle: "The Expanse",
      parentTitle: "Season 2",
      duration: 3000000,
      viewOffset: 1500000,
      thumb: "/library/metadata/123/thumb/1"
    },
    (path) => `/art${path}`
  );

  assert.equal(item.id, "plex:123");
  assert.equal(item.title, "The Expanse");
  assert.equal(item.subtitle, "The Weeping Somnambulist");
  assert.equal(item.context, "Season 2");
  assert.equal(item.progress, 0.5);
});
