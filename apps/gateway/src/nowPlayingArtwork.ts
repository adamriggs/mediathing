import { createHash } from "node:crypto";
import { isPlexArtworkPath, fetchLanArtwork } from "./lanArtwork.js";
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const txt = (v: unknown) => typeof v === "string" ? v.trim().toLowerCase() : "";
export const hash = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
export const validId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export const MAX_JPEG = 64 * 1024;
export function jpegFrom(value: unknown, id: string): Buffer | undefined {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_JPEG / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return;
  const b = Buffer.from(value,"base64");
  if (b.length < 4 || b.length > MAX_JPEG || b[0] !== 255 || b[1] !== 216 || b[b.length-2] !== 255 || b[b.length-1] !== 217 || hash(b) !== id) return;
  return b;
}
export function currentSession(snapshot: unknown) {
  if (!obj(snapshot) || snapshot.interactive !== true || !Array.isArray(snapshot.sessions) || snapshot.sessions.length !== 1) return;
  const s: unknown = snapshot.sessions[0];
  if (!obj(s) || ![2,3].includes(s.state as number) || !txt(s.displayTitle ?? s.title)) return;
  return s;
}
export function plexArtworkId(s: Record<string,unknown>) {
  return hash(JSON.stringify(["plex",s.title,s.displayTitle,s.displaySubtitle,s.artist,s.album,s.durationMs]));
}
// Prefer the exact local address; allow an explicitly configured Plex player name
// only for a unique, strongly corroborated content match when the address differs.
export function matchPlexArtwork(body: unknown, host: string, s: Record<string,unknown>, playerName?: string): string | undefined {
  if (!obj(body) || !obj(body.MediaContainer) || !Array.isArray(body.MediaContainer.Metadata)) return;
  const title = txt(s.displayTitle ?? s.title), series = txt(s.displaySubtitle ?? s.artist), season = txt(s.album);
  if (!title) return;
  const matches = body.MediaContainer.Metadata.filter((m: unknown): m is Record<string,unknown> => {
    if (!obj(m) || !obj(m.Player) || txt(m.title) !== title) return false;
    if (m.type === "episode") {
      if (!series || txt(m.grandparentTitle) !== series) return false;
      if (season && txt(m.parentTitle) && txt(m.parentTitle) !== season) return false;
    } else if (m.type !== "movie") return false;
    if (typeof s.durationMs === "number" && typeof m.duration === "number" && Math.abs(s.durationMs-m.duration)>5000) return false;
    return true;
  });
  const byAddress = matches.filter(m => obj(m.Player) && typeof m.Player.address === "string" && m.Player.address.replace(/^::ffff:/, "") === host);
  // Do not relax an ambiguous address match. Name is not an authentication credential.
  const configuredName = playerName?.trim();
  const candidates = byAddress.length > 0 ? byAddress : configuredName ? matches.filter(m =>
    obj(m.Player) && m.Player.title === configuredName &&
    typeof s.durationMs === "number" && Number.isFinite(s.durationMs) && s.durationMs > 0 &&
    typeof m.duration === "number" && Number.isFinite(m.duration) && m.duration > 0 &&
    Math.abs(s.durationMs - m.duration) <= 5000 &&
    (m.type !== "episode" || !season || txt(m.parentTitle) === season)
  ) : [];
  if (candidates.length !== 1) return;
  const path = candidates[0].thumb;
  return typeof path === "string" && isPlexArtworkPath(path) ? path : undefined;
}
export async function fetchCurrentPlexArtwork(base: string, token: string, host: string, s: Record<string,unknown>, request: typeof fetch = fetch, playerName?: string) {
  const r = await request(`${base.replace(/\/+$/, "")}/status/sessions`, {headers:{Accept:"application/json","X-Plex-Token":token}, redirect:"error",signal:AbortSignal.timeout(4000)});
  if (!r.ok || !r.body) { await r.body?.cancel(); return; }
  // Bound the sessions response without retaining the server's viewing history.
  const reader = r.body.getReader(); const chunks: Uint8Array[]=[]; let n=0;
  try { for (;;) { const {value,done}=await reader.read(); if(done) break; n+=value.byteLength; if(n>512*1024) return; chunks.push(value); } }
  finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
  const path = matchPlexArtwork(JSON.parse(Buffer.concat(chunks,n).toString("utf8")),host,s,playerName);
  if (path) return fetchLanArtwork(base,token,path,request);
}
