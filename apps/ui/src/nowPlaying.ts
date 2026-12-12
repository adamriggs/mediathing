import { applicationCatalog } from "../../../packages/device-google-tv/src/appLinks.js";

export const MAX_SNAPSHOT_AGE_MS = 15_000;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const text = (v: unknown) => typeof v === "string" && v.trim() ? v.trim().slice(0, 512) : undefined;
const states: Record<number, string> = {
  0: "Idle", 1: "Stopped", 2: "Paused", 3: "Playing", 4: "Fast-forwarding",
  5: "Rewinding", 6: "Buffering", 7: "Playback error", 8: "Connecting",
  9: "Skipping backward", 10: "Skipping forward", 11: "Skipping"
};
export type NowPlayingView =
  | { kind: "loading" | "unconfigured" | "waiting" | "stale" | "unavailable" | "standby" | "idle" | "ambiguous" }
  | { kind: "session"; app: string; state: string; title?: string; subtitle?: string; album?: string; positionMs?: number; durationMs?: number };

/** The gateway already validates the snapshot. Fail closed on unexpected or old data.
 * elapsedMs is measured with the browser monotonic clock from request start, never TV wall time.
 * A reported position is a sample, not an extrapolated clock. */
export function deriveNowPlaying(raw: unknown, elapsedMs: number): NowPlayingView {
  if (!object(raw)) return {kind:"unavailable"};
  if (raw.state === "unconfigured" || raw.state === "waiting" || raw.state === "stale") return {kind:raw.state};
  if (raw.state !== "fresh" || !count(raw.ageMs) || !Number.isFinite(elapsedMs)) return {kind:"unavailable"};
  if (raw.ageMs + Math.max(0, elapsedMs) >= MAX_SNAPSHOT_AGE_MS) return {kind:"stale"};
  const snap = raw.snapshot;
  if (!object(snap) || snap.schema !== 1 || snap.access !== "ok" || typeof snap.interactive !== "boolean" || !Array.isArray(snap.sessions)) return {kind:"unavailable"};
  if (!snap.interactive) return {kind:"standby"};
  if (snap.sessions.length === 0) return {kind:"idle"};
  if (snap.sessions.length !== 1) return {kind:"ambiguous"};
  const s: unknown = snap.sessions[0];
  if (!object(s)) return {kind:"unavailable"};
  const app = applicationCatalog.find(a => a.packageName === s.package);
  if (!app) return {kind:"unavailable"};
  const state = typeof s.state === "number" && Object.hasOwn(states, s.state) ? states[s.state] : "State unavailable";
  // Idle/stopped/error can retain the last title and position. Do not present them as current content.
  if (![2,3,4,5,6,8,9,10,11].includes(s.state as number)) return {kind:"session", app:app.name, state};
  const title = text(s.displayTitle) ?? text(s.title);
  const subtitle = text(s.displaySubtitle) ?? text(s.artist);
  const album = text(s.album);
  return {kind:"session", app:app.name, state,
    title: title === app.name ? undefined : title,
    subtitle: subtitle === title || subtitle === app.name ? undefined : subtitle,
    album: album === title || album === subtitle || album === app.name ? undefined : album,
    positionMs: count(s.positionMs) ? s.positionMs : undefined,
    durationMs: count(s.durationMs) && s.durationMs > 0 ? s.durationMs : undefined
  };
}
export function formatPlaybackTime(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${m}:${String(s).padStart(2,"0")}`;
}
