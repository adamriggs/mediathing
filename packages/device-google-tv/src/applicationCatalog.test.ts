import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationCatalog, appName, resolveAppLink } from "./appLinks.js";
test("verified application catalog has unique IDs and foreground packages", () => {
  assert.equal(applicationCatalog.length, 6);
  assert.equal(new Set(applicationCatalog.map(a => a.id)).size, 6);
  assert.equal(new Set(applicationCatalog.map(a => a.packageName)).size, 6);
  for (const app of applicationCatalog) {
    assert.ok(resolveAppLink(app.id));
    assert.equal(appName(app.packageName), app.name);
  }
  assert.equal(appName("com.android.tv.launcher"), undefined);
  assert.equal(appName(undefined), undefined);
});
