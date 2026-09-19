import { PlexSourceAdapter } from "@mediathing/source-plex";

import { loadGatewayConfig } from "./config.js";

const config = loadGatewayConfig();

if (config.plexMock) {
  console.log("PLEX_MOCK=true");
  console.log("Disable mock mode before checking the real server.");
  process.exitCode = 2;
} else if (!config.plexUrl || !config.plexToken) {
  console.log("Plex is not configured.");
  console.log(
    "Set PLEX_URL and PLEX_TOKEN in apps/gateway/.env.local."
  );
  process.exitCode = 2;
} else {
  const plex = new PlexSourceAdapter({
    baseUrl: config.plexUrl,
    token: config.plexToken,
    mock: false,
    clientIdentifier: "mediathing-development-check",
    product: "MediaThing",
    version: "0.1.2"
  });

  try {
    const result = await plex.continueWatching(4);

    console.log("Plex connection: OK");
    console.log(`Continue Watching items: ${result.section.items.length}`);

    for (const item of result.section.items) {
      console.log(
        `- ${item.title}${item.subtitle ? ` — ${item.subtitle}` : ""}`
      );
    }
  } catch (error) {
    console.error(
      "Plex connection failed:",
      error instanceof Error ? error.message : error
    );
    process.exitCode = 1;
  }
}
