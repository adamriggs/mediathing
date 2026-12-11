import type { IncomingMessage, ServerResponse } from "node:http";
import { GoogleTvSession, isSessionCommand, listSavedTargets } from "../../../packages/device-google-tv/src/session.js";

import type { PlexLaunchAction } from "../../../packages/device-google-tv/src/plexLinks.js";

type ResolvePlexLink = (itemId: string, action: PlexLaunchAction) => Promise<string>;

const sessions = new Map<string, GoogleTvSession>();
export function closeTvSessions(): void { for (const session of sessions.values()) session.close(); }
function json(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}
export async function handleGoogleTv(req: IncomingMessage, res: ServerResponse, url: URL, resolvePlexLink: ResolvePlexLink): Promise<boolean> {
  if (!url.pathname.startsWith("/api/google-tv/")) return false;
  const targets = await listSavedTargets();
  if (req.method === "GET" && url.pathname === "/api/google-tv/targets") {
    json(res, 200, targets); return true;
  }
  const target = targets.find(t => t.host === url.searchParams.get("host"));
  if (!target) { json(res, 400, {error: "Select a previously paired television"}); return true; }
  let session = sessions.get(target.host);
  if (!session) { session = new GoogleTvSession(target.host); sessions.set(target.host, session); }
  if (req.method === "GET" && url.pathname === "/api/google-tv/status") {
    json(res, 200, session.status()); return true;
  }
  // A custom header prevents cross-origin HTML forms from dispatching keys.
  // Gateway remains a loopback-only development service, not an authenticated LAN API.
  if (req.method !== "POST" || req.headers["x-mediathing-command"] !== "1") {
    json(res, 405, {error: "POST with MediaThing command header required"}); return true;
  }
  try {
    if (url.pathname === "/api/google-tv/connect") await session.connect();
    else if (url.pathname === "/api/google-tv/key") {
      const key = url.searchParams.get("key");
      if (!isSessionCommand(key)) { json(res, 400, {error: "Unsupported remote key"}); return true; }
      await session.send(key);
    } else if (url.pathname === "/api/google-tv/plex") {
      const itemId = url.searchParams.get("item");
      const action = url.searchParams.get("action");
      if (!itemId || !/^(?:\/library\/metadata\/)?\d+$/.test(itemId) || (action !== "details" && action !== "start")) {
        json(res, 400, {error: "Invalid Plex item or launch action"}); return true;
      }
      await session.launchPlex(await resolvePlexLink(itemId, action));
    } else { json(res, 404, {error: "Unknown TV route"}); return true; }
    json(res, 200, { ...session.status(), dispatched: url.pathname.endsWith("/key") || url.pathname.endsWith("/plex") });
  } catch (error) {
    json(res, 502, {error: error instanceof Error ? error.message : "TV connection failed"});
  }
  return true;
}
