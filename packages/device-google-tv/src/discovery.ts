import { Bonjour } from "bonjour-service";

interface DiscoveredService {
  name?: string;
  host?: string;
  port: number;
  addresses?: string[];
  txt?: Record<string, unknown>;
}

export interface GoogleTvDiscovery {
  id: string;
  name: string;
  host: string;
  port: number;
  model?: string;
  serviceName: string;
}

function txtString(
  value: unknown
): string | undefined {
  if (typeof value === "string") return value;
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return undefined;
}

function firstIpv4(
  service: DiscoveredService
): string | undefined {
  return service.addresses?.find((address) =>
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)
  );
}

function normalizeService(
  service: DiscoveredService
): GoogleTvDiscovery | undefined {
  const host = firstIpv4(service) ?? service.host;

  if (!host) return undefined;

  const txt = service.txt ?? {};
  const friendlyName =
    txtString(txt.fn) ??
    service.name ??
    host;

  const model = txtString(txt.md);

  return {
    id: `google-tv:${host}`,
    name: friendlyName,
    host,
    port: service.port || 6466,
    model,
    serviceName: service.name ?? friendlyName
  };
}

export async function discoverGoogleTv(
  durationMs = 5000
): Promise<GoogleTvDiscovery[]> {
  const found = new Map<string, GoogleTvDiscovery>();

  const bonjour = new Bonjour(
    {},
    (error: Error) => {
      console.error("Google TV mDNS error:", error);
    }
  );

  const browser = bonjour.find({
    type: "androidtvremote2",
    protocol: "tcp"
  });

  const add = (service: DiscoveredService) => {
    const item = normalizeService(service);
    if (!item) return;
    found.set(item.host, item);
  };

  browser.on("up", add);
  browser.on("srv-update", add);
  browser.on("txt-update", add);
  browser.update();

  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(750, durationMs))
  );

  browser.stop();
  bonjour.destroy();

  return [...found.values()].sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}
