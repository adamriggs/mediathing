import { discoverGoogleTv } from "@mediathing/device-google-tv";

const seconds = Number(process.argv[2] ?? "6");
const durationMs = Math.max(1, Math.min(30, seconds)) * 1000;

console.log(
  `Searching ${durationMs / 1000}s for Google / Android TV Remote v2 devices…`
);

const devices = await discoverGoogleTv(durationMs);

if (devices.length === 0) {
  console.log("No Google TV devices discovered.");
  console.log();
  console.log(
    "The TV and this Mac must be on the same LAN, and multicast/mDNS must be allowed."
  );
  process.exitCode = 1;
} else {
  console.log(`Found ${devices.length} device(s):`);

  for (const device of devices) {
    console.log();
    console.log(`Name:  ${device.name}`);
    console.log(`Host:  ${device.host}`);
    console.log(`Port:  ${device.port}`);
    console.log(`Model: ${device.model ?? "(not advertised)"}`);
  }
}
