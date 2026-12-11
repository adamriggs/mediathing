import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createBuiltUi } from "./builtUi.js";

test("built UI serves the bundle but not private files, missing assets or API routes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mediathing-ui-"));
  const root = join(dir, "dist");
  await mkdir(join(root, "assets"), {recursive: true});
  await writeFile(join(root, "index.html"), "<h1>MediaThing</h1>");
  await writeFile(join(root, "assets", "index-test.js"), "console.log('bundle')");
  await writeFile(join(root, "assets", "index-test.css"), "body{color:red}");
  await writeFile(join(dir, "private.txt"), "private fixture");
  await symlink(join(dir, "private.txt"), join(root, "assets", "escape.js"));
  const handler = await createBuiltUi(root);
  const server = createServer((req,res) => {void handler(req,res,new URL(req.url!, "http://localhost")).then(handled => {if (!handled) {res.writeHead(404);res.end();}}).catch(() => {res.writeHead(500);res.end();});});
  try {
    server.listen(0,"127.0.0.1"); await once(server,"listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const index = await fetch(base + "/");
    assert.equal(index.status,200); assert.match(index.headers.get("content-type")!, /text\/html/);
    assert.equal(index.headers.get("cache-control"), "no-store"); assert.match(await index.text(),/MediaThing/);
    const js = await fetch(base+"/assets/index-test.js"); assert.equal(js.status,200); assert.match(js.headers.get("content-type")!, /javascript/); assert.match(await js.text(),/bundle/);
    const css = await fetch(base+"/assets/index-test.css",{method:"HEAD"}); assert.equal(css.status,200); assert.match(css.headers.get("content-type")!, /text\/css/); assert.equal(await css.text(), "");
    for (const path of ["/api/health","/assets/missing.js","/assets/escape.js","/assets/%2e%2e/private.txt","/assets/%2e%2e%2fprivate.txt","/.env.local","/src/server.ts"]) assert.equal((await fetch(base+path)).status,404,path);
    assert.equal((await fetch(base+"/",{method:"POST"})).status,404);
  } finally {
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(dir,{recursive:true,force:true});
  }
});
test("built UI requires an index", async () => {
  const dir = await mkdtemp(join(tmpdir(),"mediathing-empty-"));
  try { await assert.rejects(createBuiltUi(dir), /Built UI missing/); }
  finally { await rm(dir,{recursive:true,force:true}); }
});
