import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { IncomingMessage, ServerResponse } from "node:http";
import { performance } from "node:perf_hooks";
import { applicationCatalog } from "../../../packages/device-google-tv/src/appLinks.js";

import { currentSession, jpegFrom, plexArtworkId, validId } from "./nowPlayingArtwork.js";

const MAX_BYTES = 16_384;
const STALE_MS = 15_000;
const supported = new Set(applicationCatalog.map(app => app.packageName));
const textKeys = ["title", "displayTitle", "displaySubtitle", "artist", "album"] as const;
const numberKeys = ["positionMs", "updatedElapsedMs", "actions", "durationMs"] as const;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const privateIp = (host: string) => {
  if (isIP(host) !== 4) return false;
  const [a,b] = host.split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
};

// Project only supported fields; do not retain arbitrary notification content.
export function normalizeSnapshot(v: unknown) {
  if (!record(v) || v.schema !== 1 || !count(v.capturedAtEpochMs) || !count(v.capturedElapsedMs) ||
      typeof v.interactive !== "boolean" || v.access !== "ok" || !Array.isArray(v.sessions) || v.sessions.length > 12) {
    throw new Error("Invalid companion snapshot");
  }
  const sessions = v.sessions.map(s => {
    if (!record(s) || typeof s.package !== "string" || !supported.has(s.package)) throw new Error("Unsupported session");
    const state = s.state === null ? null : count(s.state) && s.state <= 11 ? s.state : null;
    const speed = typeof s.speed === "number" && Number.isFinite(s.speed) && Math.abs(s.speed) <= 64 ? s.speed : null;
    const result: Record<string, unknown> = {package:s.package, state, speed, metadataPresent:s.metadataPresent === true};
    for (const k of numberKeys) result[k] = count(s[k]) ? s[k] : null;
    for (const k of textKeys) result[k] = typeof s[k] === "string" ? s[k].slice(0,512) : null;
    return result;
  });
  return {schema:1, capturedAtEpochMs:v.capturedAtEpochMs, capturedElapsedMs:v.capturedElapsedMs, interactive:v.interactive, sessions, access:"ok"};
}
type Snapshot = ReturnType<typeof normalizeSnapshot>;
export function createCompanionStore(host: string | undefined, token: string | undefined, clock = () => performance.now(), gatewayToken?: string) {
  if ((host || token) && (!host || !privateIp(host) || !/^[a-f0-9]{64}$/.test(token ?? "") || token === gatewayToken)) throw new Error("Companion requires a private TV IPv4 and distinct 32-byte hex token");
  const enabled = Boolean(host && token);
  const expected = Buffer.from(`Bearer ${token ?? ""}`);
  let jpeg: {id:string; bytes:Buffer} | undefined;
  let latest: {snapshot:Snapshot; received:number} | undefined;
  return {
    enabled,
    authorized(header: string | undefined, remote: string | undefined) {
      if (!enabled || typeof header !== "string" || remote?.replace(/^::ffff:/, "") !== host) return false;
      const actual = Buffer.from(header);
      return actual.length === expected.length && timingSafeEqual(expected, actual);
    },
    accept(value: unknown) {
      if (!enabled) throw new Error("Companion disabled");
      const snapshot = normalizeSnapshot(value);
      const session = currentSession(snapshot);
      const id = record(value) && session?.package === "com.google.android.youtube.tv" && validId(value.artworkId) ? value.artworkId : undefined;
      if (jpeg?.id !== id) jpeg = undefined;
      if (id && record(value) && value.artworkJpeg !== undefined) {
        const bytes = jpegFrom(value.artworkJpeg,id);
        if (bytes) jpeg = {id,bytes};
      }
      latest = {snapshot, received:clock()};
      return Boolean(id && !jpeg);
    },
    jpeg(requestedHost: string | null, id: string) {
      if (requestedHost !== host || !latest || clock()-latest.received >= STALE_MS || jpeg?.id !== id) return;
      return jpeg.bytes;
    },
    status(requestedHost: string | null) {
      if (!enabled || requestedHost !== host) return {state:"unconfigured", snapshot:null};
      if (!latest) return {state:"waiting", snapshot:null};
      const ageMs = Math.max(0, Math.round(clock() - latest.received));
      if (ageMs >= STALE_MS) return {state:"stale", ageMs, snapshot:null};
      const s = currentSession(latest.snapshot);
      const artworkId = s?.package === "com.plexapp.android" ? plexArtworkId(s) : s?.package === "com.google.android.youtube.tv" ? jpeg?.id : undefined;
      return {state:"fresh", ageMs, snapshot:latest.snapshot, artworkId};
    }
  };
}
function json(res: ServerResponse, code: number, value: unknown) {
  res.writeHead(code, {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"});
  res.end(JSON.stringify(value));
}
// Separate credential and route; this token cannot authorize the normal gateway API.
export async function handleCompanionUpload(req: IncomingMessage, res: ServerResponse, store: ReturnType<typeof createCompanionStore>, withArtwork = false) {
  if (req.method !== "POST") { json(res,405,{error:"POST required"}); return; }
  if (!store.authorized(req.headers.authorization, req.socket.remoteAddress)) { json(res,401,{error:"Companion authentication required"}); return; }
  if (req.headers["content-type"]?.split(";")[0]?.trim() !== "application/json") { json(res,415,{error:"JSON required"}); return; }
  const limit = withArtwork ? 110_000 : MAX_BYTES;
  const declared = req.headers["content-length"];
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) { res.setHeader("Connection","close"); json(res,413,{error:"Snapshot too large"}); return; }
  // Limit both memory and time even for chunked requests. No request bodies in logs.
  await new Promise<void>(resolve => {
    let size = 0, done = false;
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => finish(408,"Snapshot timed out"), 5000);
    function finish(code: number, error?: string) {
      if (done) return;
      done = true; clearTimeout(timer);
      if (!res.destroyed && !res.writableEnded) {
        if (code === 413 || code === 408) res.setHeader("Connection","close");
        json(res,code,error ? {error} : {ok:true});
      }
      resolve();
    }
    req.on("data", (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { finish(413,"Snapshot too large"); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (done) return;
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!withArtwork && record(value)) delete value.artworkJpeg;
        if (store.accept(value)) res.setHeader("X-MediaThing-Artwork-Needed", "1");
      }
      catch { finish(400,"Invalid snapshot"); return; }
      finish(200);
    });
    req.on("error", () => finish(400,"Incomplete snapshot"));
    req.on("aborted", () => finish(400,"Incomplete snapshot"));
  });
}
