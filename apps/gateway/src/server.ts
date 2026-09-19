import http from "node:http";
import { URL } from "node:url";

import { PlexSourceAdapter } from "@mediathing/source-plex";

import { loadGatewayConfig } from "./config.js";

const config = loadGatewayConfig();

const plex = new PlexSourceAdapter({
  baseUrl: config.plexUrl,
  token: config.plexToken,
  mock: config.plexMock,
  clientIdentifier: "mediathing-development",
  product: "MediaThing",
  version: "0.1.0"
});

function sendJson(
  response: http.ServerResponse,
  statusCode: number,
  value: unknown
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });

  response.end(JSON.stringify(value));
}

function sendError(
  response: http.ServerResponse,
  statusCode: number,
  error: unknown
): void {
  const message =
    error instanceof Error ? error.message : "Unexpected gateway error";

  console.error(error);

  sendJson(response, statusCode, {
    error: message
  });
}

async function handleRequest(
  request: http.IncomingMessage,
  response: http.ServerResponse
): Promise<void> {
  if (!request.url) {
    sendJson(response, 400, { error: "Missing request URL" });
    return;
  }

  const url = new URL(
    request.url,
    `http://${request.headers.host ?? `${config.host}:${config.port}`}`
  );

  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      product: "MediaThing Gateway",
      version: "0.1.2",
      plexConfigured: plex.configured,
      plexMock: config.plexMock
    });
    return;
  }

  if (
    request.method === "GET" &&
    url.pathname === "/api/plex/continue-watching"
  ) {
    try {
      const count = Number(url.searchParams.get("count") ?? "12");
      const result = await plex.continueWatching(count);
      sendJson(response, 200, result);
    } catch (error) {
      sendError(response, 502, error);
    }

    return;
  }

  if (
    request.method === "GET" &&
    url.pathname === "/api/artwork/plex"
  ) {
    try {
      const path = url.searchParams.get("path");

      if (!path) {
        sendJson(response, 400, {
          error: "Missing Plex artwork path"
        });
        return;
      }

      const upstream = await plex.fetchArtwork(path);

      if (!upstream.ok || !upstream.body) {
        sendJson(response, 502, {
          error: `Plex artwork request failed: HTTP ${upstream.status}`
        });
        return;
      }

      response.writeHead(200, {
        "Content-Type":
          upstream.headers.get("content-type") ?? "image/jpeg",
        "Cache-Control": "private, max-age=300"
      });

      for await (const chunk of upstream.body as AsyncIterable<Uint8Array>) {
        response.write(chunk);
      }

      response.end();
    } catch (error) {
      sendError(response, 502, error);
    }

    return;
  }

  sendJson(response, 404, {
    error: "Route not found"
  });
}

const server = http.createServer((request, response) => {
  void handleRequest(request, response).catch((error) => {
    sendError(response, 500, error);
  });
});

server.listen(config.port, config.host, () => {
  console.log(
    `MediaThing Gateway 0.1.2 listening on http://${config.host}:${config.port}`
  );
  console.log(
    plex.configured
      ? config.plexMock
        ? "Plex adapter configured in MOCK mode."
        : "Plex adapter configured for a real server."
      : "Plex adapter is not configured."
  );
});
