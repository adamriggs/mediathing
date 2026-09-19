import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const localEnvPath = fileURLToPath(
  new URL("../.env.local", import.meta.url)
);

const fallbackEnvPath = fileURLToPath(
  new URL("../.env", import.meta.url)
);

// Prefer the ignored developer-local file documented by MediaThing.
// Do not override values explicitly supplied by the shell.
dotenv.config({
  path: localEnvPath,
  override: false,
  quiet: true
});

dotenv.config({
  path: fallbackEnvPath,
  override: false,
  quiet: true
});

export interface GatewayConfig {
  host: string;
  port: number;
  plexUrl?: string;
  plexToken?: string;
  plexMock: boolean;
}

function boolValue(value: string | undefined): boolean {
  return /^(1|true|yes)$/i.test(value ?? "false");
}

export function loadGatewayConfig(): GatewayConfig {
  return {
    host: process.env.MEDIATHING_GATEWAY_HOST ?? "127.0.0.1",
    port: Number(process.env.MEDIATHING_GATEWAY_PORT ?? "8787"),
    plexUrl: process.env.PLEX_URL?.trim() || undefined,
    plexToken: process.env.PLEX_TOKEN?.trim() || undefined,
    plexMock: boolValue(process.env.PLEX_MOCK)
  };
}
