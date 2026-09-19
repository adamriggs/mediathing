import { randomUUID } from "node:crypto";

import type {
  ContinueWatchingResponse,
  MediaItem,
  MediaType
} from "@mediathing/contracts";
import type { ContentSourceAdapter } from "@mediathing/core";

export interface PlexAdapterOptions {
  baseUrl?: string;
  token?: string;
  clientIdentifier: string;
  product?: string;
  version?: string;
  mock?: boolean;
}

type PlexMetadata = Record<string, unknown>;

function numberValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function mediaType(value: unknown): MediaType {
  const type = stringValue(value);
  if (
    type === "movie" ||
    type === "episode" ||
    type === "show" ||
    type === "track" ||
    type === "album"
  ) return type;
  return "other";
}

export function normalizePlexMetadata(
  raw: PlexMetadata,
  artworkBuilder: (path: string) => string
): MediaItem {
  const sourceItemId =
    stringValue(raw.ratingKey) ??
    stringValue(raw.key) ??
    randomUUID();

  const type = mediaType(raw.type);
  const rawTitle = stringValue(raw.title) ?? "Untitled";
  const showTitle = stringValue(raw.grandparentTitle);
  const seasonTitle = stringValue(raw.parentTitle);
  const year = numberValue(raw.year);
  const durationMs = numberValue(raw.duration);
  const positionMs = numberValue(raw.viewOffset);

  let title = rawTitle;
  let subtitle: string | undefined;
  let context: string | undefined;

  if (type === "episode" && showTitle) {
    title = showTitle;
    subtitle = rawTitle;
    context = seasonTitle;
  } else {
    subtitle = year ? String(year) : undefined;
  }

  const thumb = stringValue(raw.thumb) ?? stringValue(raw.art);
  const progress =
    durationMs && positionMs !== undefined
      ? Math.max(0, Math.min(1, positionMs / durationMs))
      : undefined;

  return {
    id: `plex:${sourceItemId}`,
    sourceId: "plex",
    sourceItemId,
    type,
    title,
    subtitle,
    context,
    artworkUrl: thumb ? artworkBuilder(thumb) : undefined,
    durationMs,
    positionMs,
    progress,
    year,
    playable: true
  };
}

function mockResponse(count: number): ContinueWatchingResponse {
  const seed = [
    ["Silo", "The Getaway", 0.63],
    ["The Expanse", "Home", 0.28],
    ["Alien", "1979", 0.47],
    ["Severance", "Good News About Hell", 0.12]
  ] as const;

  const items: MediaItem[] = seed.slice(0, count).map(
    ([title, subtitle, progress], index) => ({
      id: `mock:${index}`,
      sourceId: "plex",
      sourceItemId: String(index),
      type: index === 2 ? "movie" : "episode",
      title,
      subtitle,
      progress,
      playable: true
    })
  );

  return {
    configured: true,
    source: {
      id: "plex",
      adapter: "plex",
      name: "Plex (mock)",
      connected: true
    },
    section: {
      id: "plex:continue-watching",
      title: "Continue Watching",
      kind: "continue-watching",
      layout: "landscape",
      items
    },
    message: "Mock Plex data is enabled."
  };
}

export class PlexSourceAdapter implements ContentSourceAdapter {
  readonly id = "plex";
  readonly name = "Plex";

  constructor(private readonly options: PlexAdapterOptions) {}

  get configured(): boolean {
    return Boolean(
      this.options.mock ||
      (this.options.baseUrl && this.options.token)
    );
  }

  private headers(): HeadersInit {
    return {
      Accept: "application/json",
      "X-Plex-Token": this.options.token ?? "",
      "X-Plex-Client-Identifier": this.options.clientIdentifier,
      "X-Plex-Product": this.options.product ?? "MediaThing",
      "X-Plex-Version": this.options.version ?? "0.1.0"
    };
  }

  private serverUrl(path: string): string {
    const base = (this.options.baseUrl ?? "").replace(/\/+$/, "");
    return `${base}${path.startsWith("/") ? path : `/${path}`}`;
  }

  async continueWatching(count = 12): Promise<ContinueWatchingResponse> {
    const safeCount = Math.max(1, Math.min(30, count));

    if (this.options.mock) return mockResponse(safeCount);

    if (!this.options.baseUrl || !this.options.token) {
      return {
        configured: false,
        source: {
          id: "plex",
          adapter: "plex",
          name: "Plex",
          connected: false
        },
        section: {
          id: "plex:continue-watching",
          title: "Continue Watching",
          kind: "continue-watching",
          layout: "landscape",
          items: []
        },
        message:
          "Plex is not configured. Set PLEX_URL and PLEX_TOKEN in apps/gateway/.env.local."
      };
    }

    const url = this.serverUrl(
      `/hubs/continueWatching?count=${encodeURIComponent(String(safeCount))}`
    );

    const response = await fetch(url, { headers: this.headers() });

    if (!response.ok) {
      throw new Error(
        `Plex Continue Watching request failed: HTTP ${response.status}`
      );
    }

    const body = (await response.json()) as {
      MediaContainer?: {
        Hub?: Array<Record<string, unknown>>;
      };
    };

    const hubs = Array.isArray(body.MediaContainer?.Hub)
      ? body.MediaContainer!.Hub!
      : [];

    const continueHub =
      hubs.find((hub) => hub.hubIdentifier === "home.continue") ??
      hubs.find((hub) => hub.title === "Continue Watching") ??
      hubs[0];

    const rawItems =
      continueHub && Array.isArray(continueHub.Metadata)
        ? (continueHub.Metadata as PlexMetadata[])
        : [];

    const items = rawItems
      .slice(0, safeCount)
      .map((raw) =>
        normalizePlexMetadata(
          raw,
          (path) => `/api/artwork/plex?path=${encodeURIComponent(path)}`
        )
      );

    return {
      configured: true,
      source: {
        id: "plex",
        adapter: "plex",
        name: "Plex",
        connected: true
      },
      section: {
        id: "plex:continue-watching",
        title: "Continue Watching",
        kind: "continue-watching",
        layout: "landscape",
        items
      }
    };
  }

  async fetchArtwork(path: string): Promise<Response> {
    if (!this.options.baseUrl || !this.options.token) {
      throw new Error("Plex is not configured.");
    }

    if (!path.startsWith("/") || path.startsWith("//")) {
      throw new Error("Invalid Plex artwork path.");
    }

    return fetch(this.serverUrl(path), {
      headers: this.headers()
    });
  }
}
