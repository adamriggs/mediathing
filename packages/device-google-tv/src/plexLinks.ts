export type PlexLaunchAction = "details" | "start";

export function plexRatingKey(value: string): string {
  const key = /^(?:\/library\/metadata\/)?(\d+)$/.exec(value)?.[1];
  if (!key) throw new Error("Invalid Plex item ID");
  return key;
}

/** Movie and series details use different routes. Start always targets the exact item. */
export function buildPlexLink(
  serverId: string, itemId: string, action: PlexLaunchAction,
  metadata?: { type?: unknown; grandparentRatingKey?: unknown }
): string {
  if (!/^[a-f0-9]{40}$/i.test(serverId)) throw new Error("Invalid Plex server identity");
  const key = plexRatingKey(itemId);
  const path = `/library/metadata/${key}`;
  if (action === "details") {
    if (metadata?.type === "movie") return `plex://libraries/${serverId}/unmatched/${encodeURIComponent(path)}`;
    if (metadata?.type === "episode" || metadata?.type === "show") {
      const parent = metadata.type === "show" ? key : metadata.grandparentRatingKey;
      if (typeof parent !== "string" && typeof parent !== "number") throw new Error("Plex episode has no series ID");
      const seriesKey = plexRatingKey(String(parent));
      return `plex://libraries/${serverId}/unmatched/tv/${encodeURIComponent(`/library/metadata/${seriesKey}`)}`;
    }
    throw new Error("Unsupported Plex details item type");
  }
  if (action === "start") return `plex://watch/video?uri=${encodeURIComponent(`server://${serverId}/com.plexapp.plugins.library${path}`)}`;
  throw new Error("Unsupported Plex launch action");
}
