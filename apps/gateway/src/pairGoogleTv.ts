import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import { pairGoogleTv } from "@mediathing/device-google-tv";

const host = process.argv[2];
const name = process.argv.slice(3).join(" ") || undefined;

if (!host) {
  console.error(
    "Usage: npm run tv:pair -w @mediathing/gateway -- <TV-IP> [friendly name]"
  );
  process.exit(2);
}

const readline = createInterface({
  input,
  output
});

try {
  console.log(`Starting pairing with Google TV at ${host}…`);
  console.log(
    "The TV should display a 6-character pairing code."
  );

  const path = await pairGoogleTv(
    host,
    async () =>
      readline.question("Enter the code shown on the TV: "),
    name
  );

  console.log();
  console.log("Google TV pairing: OK");
  console.log(`Credentials saved locally: ${path}`);
  console.log("The credential file is outside the MediaThing repository.");
} catch (error) {
  console.error();
  console.error(
    "Google TV pairing failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
} finally {
  readline.close();
}
