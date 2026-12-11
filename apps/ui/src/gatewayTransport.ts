import type { BridgethingClient } from "@bridgething/client";

type BridgeConfig = { gateway: string; token: string };
const bridge = (window as Window & { __MEDIATHING_BRIDGE__?: BridgeConfig }).__MEDIATHING_BRIDGE__;
export const isBridgeThing = Boolean(bridge);
let clientPromise: Promise<BridgethingClient> | undefined;
export function getBridgeClient() {
  return clientPromise ??= import("@bridgething/client").then(({ BridgethingClient }) =>
    new BridgethingClient({ url: `ws://${window.location.host}/` })
  ).catch(error => { clientPromise = undefined; throw error; });
}

/** Only forward our own gateway calls. Never retry a potentially dispatched TV command. */
export async function gatewayFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!bridge) return fetch(path, init);
  if (!path.startsWith("/api/")) throw new Error("Invalid MediaThing API path");
  const base = new URL(bridge.gateway);
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith("/api/")) throw new Error("Invalid MediaThing gateway URL");
  const method = (init?.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") throw new Error("Unsupported MediaThing request method");
  if (init?.body != null) throw new Error("Request bodies are not supported by this adapter yet");
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${bridge.token}`);
  const client = await getBridgeClient();
  const result = await client.net.fetch({ request: {
    url: url.href, method,
    headers: Array.from(headers.entries(), ([name,value]) => ({name,value})),
    body: null, redirect: "error", timeoutMs: 20000
  } }, { timeoutMs: 25000 });
  if (!result.ok) {
    throw new Error("BridgeThing request failed: " + JSON.stringify(result).replaceAll(bridge.token, "[redacted]"));
  }
  const response = result.response.response;
  const contentType = response.headers.find(header => header.name.toLowerCase() === "content-type")?.value;
  // Make a fresh ArrayBuffer to support both SDK Uint8Array and DOM BodyInit typings.
  const bytes = Uint8Array.from(response.body);
  return new Response(bytes.buffer, { status: response.status, headers: contentType ? {"Content-Type": contentType} : undefined });
}
