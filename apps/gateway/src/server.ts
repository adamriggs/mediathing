import http from "node:http";
import { URL } from "node:url";
import { PlexSourceAdapter } from "@mediathing/source-plex";
import { loadGatewayConfig } from "./config.js";
import { currentSession, fetchCurrentPlexArtwork, validId } from "./nowPlayingArtwork.js";
import { createCompanionStore, handleCompanionUpload } from "./companionSnapshots.js";
import { createGatewayAccess } from "./gatewayAccess.js";
import { fetchLanArtwork, isPlexArtworkPath } from "./lanArtwork.js";
import { createBuiltUi } from "./builtUi.js";
import { handleGoogleTv, closeTvSessions } from "./googleTvRoutes.js";

import { buildPlexLink, plexRatingKey, type PlexLaunchAction } from "../../../packages/device-google-tv/src/plexLinks.js";

const config = loadGatewayConfig();
const serveUi = process.env.MEDIATHING_SERVE_UI === "1";
const access = createGatewayAccess(config.host, process.env.MEDIATHING_GATEWAY_TOKEN, serveUi);
const companion = createCompanionStore(process.env.MEDIATHING_COMPANION_HOST, process.env.MEDIATHING_COMPANION_TOKEN, undefined, process.env.MEDIATHING_GATEWAY_TOKEN);
const builtUi = serveUi ? await createBuiltUi() : undefined;
const plex = new PlexSourceAdapter({
  baseUrl: config.plexUrl, token: config.plexToken, mock: config.plexMock,
  clientIdentifier: "mediathing-development", product: "MediaThing", version: "0.1.0"
});
async function resolvePlexLink(itemId: string, action: PlexLaunchAction): Promise<string> {
  if (!config.plexUrl || !config.plexToken || config.plexMock) throw new Error("A real Plex server must be configured");
  // The browser supplies only an item ID and action, never a URL or credentials.
  const response = await fetch(`${config.plexUrl.replace(/\/+$/, "")}/identity`, {
    headers: { "X-Plex-Token": config.plexToken, Accept: "application/xml" },
    signal: AbortSignal.timeout(5000), redirect: "error"
  });
  if (!response.ok) throw new Error(`Plex identity request failed: HTTP ${response.status}`);
  const id = (await response.text()).match(/machineIdentifier="([a-f0-9]{40})"/i)?.[1];
  if (!id) throw new Error("Plex server identity unavailable");
  const key = plexRatingKey(itemId);
  if (action === "start") return buildPlexLink(id, key, action);
  // Resolve the type and series parent on the server, not from browser input.
  const metadataResponse = await fetch(`${config.plexUrl.replace(/\/+$/, "")}/library/metadata/${key}`, {
    headers: { "X-Plex-Token": config.plexToken, Accept: "application/json" },
    signal: AbortSignal.timeout(5000), redirect: "error"
  });
  if (!metadataResponse.ok) throw new Error(`Plex metadata request failed: HTTP ${metadataResponse.status}`);
  const body = await metadataResponse.json() as {
    MediaContainer?: { Metadata?: Array<{ratingKey?: unknown; type?: unknown; grandparentRatingKey?: unknown}> }
  };
  const item = body.MediaContainer?.Metadata?.find(entry => String(entry.ratingKey) === key);
  if (!item) throw new Error("Plex metadata for the selected item is unavailable");
  return buildPlexLink(id, key, action, item);
}
function sendJson(response: http.ServerResponse, statusCode: number, value: unknown): void {
  response.writeHead(statusCode, {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"});
  response.end(JSON.stringify(value));
}
function sendError(response: http.ServerResponse, statusCode: number, error: unknown): void {
  const message = error instanceof Error ? error.message : "Unexpected gateway error";
  console.error(error);
  if (response.headersSent) { response.destroy(); return; }
  sendJson(response, statusCode, {error: message});
}
async function handleRequest(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
  if (!request.url) { sendJson(response, 400, {error: "Missing request URL"}); return; }
  const url = new URL(request.url, `http://${request.headers.host ?? `${config.host}:${config.port}`}`);
  if (url.pathname === "/api/companion/snapshot" || url.pathname === "/api/companion/snapshot-artwork") {
    await handleCompanionUpload(request, response, companion, url.pathname.endsWith("-artwork")); return;
  }
  if (!access.authorized(request.headers.authorization)) {
    sendJson(response, 401, {error: "MediaThing gateway authentication required"}); return;
  }
  if (!access.allows(url.pathname, request.method)) {
    sendJson(response, 404, {error: "Route not available in LAN mode"}); return;
  }
  if (request.method === "GET" && url.pathname === "/api/companion/status") {
    sendJson(response, 200, companion.status(url.searchParams.get("host"))); return;
  }
  if (request.method === "GET" && url.pathname === "/api/companion/artwork") {
    const host=url.searchParams.get("host"), id=url.searchParams.get("id");
    const status=companion.status(host);
    if (!host || !validId(id) || status.state!=="fresh" || status.artworkId!==id) { sendJson(response,404,{error:"Current artwork unavailable"}); return; }
    const session=currentSession(status.snapshot);
    try {
      const jpeg=companion.jpeg(host,id);
      const image=jpeg ? {bytes:jpeg,contentType:"image/jpeg"} : session?.package==="com.plexapp.android" && config.plexUrl && config.plexToken && !config.plexMock ? await fetchCurrentPlexArtwork(config.plexUrl,config.plexToken,host,session,fetch,process.env.MEDIATHING_PLEX_PLAYER_NAME) : undefined;
      if (!image || companion.status(host).artworkId!==id) { sendJson(response,404,{error:"Current artwork unavailable"}); return; }
      response.writeHead(200,{"Content-Type":image.contentType,"Content-Length":image.bytes.length,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"});
      response.end(image.bytes);
    } catch { sendJson(response,502,{error:"Current artwork unavailable"}); }
    return;
  }
  if (await handleGoogleTv(request, response, url, resolvePlexLink)) return;
  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {ok: true, product: "MediaThing Gateway", version: "0.8.0-dev.8", plexConfigured: plex.configured, plexMock: config.plexMock});
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/plex/continue-watching") {
    try { sendJson(response, 200, await plex.continueWatching(Number(url.searchParams.get("count") ?? "12"))); }
    catch (error) { sendError(response, 502, error); }
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/artwork/plex") {
    try {
      const path = url.searchParams.get("path");
      if (!path) { sendJson(response, 400, {error: "Missing Plex artwork path"}); return; }
      if (access.lan) {
        if (!isPlexArtworkPath(path)) { sendJson(response, 400, {error: "Unsupported Plex artwork path"}); return; }
        if (!config.plexUrl || !config.plexToken || config.plexMock) { sendJson(response, 404, {error: "Plex artwork unavailable"}); return; }
        const thumbnail = await fetchLanArtwork(config.plexUrl, config.plexToken, path);
        response.writeHead(200, {"Content-Type": thumbnail.contentType, "Content-Length": thumbnail.bytes.length, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff"});
        response.end(thumbnail.bytes); return;
      }
      const upstream = await plex.fetchArtwork(path);
      if (!upstream.ok || !upstream.body) { sendJson(response, 502, {error: `Plex artwork request failed: HTTP ${upstream.status}`}); return; }
      response.writeHead(200, {"Content-Type": upstream.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, max-age=300"});
      for await (const chunk of upstream.body as AsyncIterable<Uint8Array>) response.write(chunk);
      response.end();
    } catch (error) { sendError(response, 502, error); }
    return;
  }
  if (builtUi && await builtUi(request, response, url)) return;
  sendJson(response, 404, {error: "Route not found"});
}
const server = http.createServer((request, response) => {
  void handleRequest(request, response).catch(error => sendError(response, 500, error));
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => {
  closeTvSessions();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
});
server.listen(config.port, config.host, () => {
  console.log(`MediaThing Gateway 0.8.0-dev.8 listening on http://${config.host}:${config.port}`);
  if (builtUi) console.log("Serving compiled MediaThing UI (no Vite development server).");
  if (access.lan) console.log("Authenticated private LAN API; bounded thumbnails enabled, static UI disabled.");
  console.log(plex.configured ? config.plexMock ? "Plex adapter configured in MOCK mode." : "Plex adapter configured for a real server." : "Plex adapter is not configured.");
});
