import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

function privateV4(host: string): boolean {
  if (isIP(host) !== 4) return false;
  const [a,b] = host.split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
const readRoutes = new Set(["/api/health", "/api/plex/continue-watching", "/api/artwork/plex", "/api/google-tv/targets", "/api/google-tv/status", "/api/companion/status", "/api/companion/artwork"]);
const commandRoutes = new Set(["/api/google-tv/connect", "/api/google-tv/key", "/api/google-tv/plex", "/api/google-tv/app"]);

/** Loopback remains compatible; private LAN is explicit, authenticated, API-only. */
export function createGatewayAccess(host: string, token: string | undefined, serveUi: boolean) {
  const lan = host !== "127.0.0.1" && host !== "::1";
  if (lan && (!privateV4(host) || serveUi)) throw new Error("LAN mode requires a specific private IPv4 address and no built UI.");
  if (lan && !/^[a-f0-9]{64}$/.test(token ?? "")) throw new Error("LAN mode requires a randomly generated 32-byte hex MEDIATHING_GATEWAY_TOKEN.");
  const expected = Buffer.from(`Bearer ${token ?? ""}`);
  return {
    lan,
    authorized(header: string | undefined): boolean {
      if (!lan) return true;
      if (typeof header !== "string") return false;
      const supplied = Buffer.from(header);
      return supplied.length === expected.length && timingSafeEqual(supplied, expected);
    },
    allows(path: string, method: string | undefined): boolean {
      return !lan || (method === "GET" && readRoutes.has(path)) || (method === "POST" && commandRoutes.has(path));
    }
  };
}
