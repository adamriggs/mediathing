import {
  isGoogleTvCommand,
  sendGoogleTvCommand
} from "@mediathing/device-google-tv";

const host = process.argv[2];
const requested = (process.argv[3] ?? "").toUpperCase();

if (!host || !requested || !isGoogleTvCommand(requested)) {
  console.error(
    "Usage: npm run tv:key -w @mediathing/gateway -- <TV-IP> <COMMAND>"
  );
  console.error();
  console.error(
    "Commands: HOME BACK UP DOWN LEFT RIGHT OK VOLUME_UP VOLUME_DOWN MUTE"
  );
  process.exit(2);
}

try {
  await sendGoogleTvCommand(host, requested);
  console.log(`Google TV command sent: ${requested}`);
} catch (error) {
  console.error(
    "Google TV command failed:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
}
