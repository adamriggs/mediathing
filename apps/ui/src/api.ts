import type { ContinueWatchingResponse } from "@mediathing/contracts";
import { gatewayFetch } from "./gatewayTransport";

export async function getContinueWatching(
  count = 12
): Promise<ContinueWatchingResponse> {
  const response = await gatewayFetch(
    `/api/plex/continue-watching?count=${encodeURIComponent(String(count))}`
  );
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? `HTTP ${response.status}`);
  }
  return body as ContinueWatchingResponse;
}
