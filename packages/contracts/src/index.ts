export type MediaType =
  | "movie"
  | "episode"
  | "show"
  | "track"
  | "album"
  | "other";

export interface MediaItem {
  id: string;
  sourceId: string;
  sourceItemId: string;
  type: MediaType;
  title: string;
  subtitle?: string;
  context?: string;
  artworkUrl?: string;
  durationMs?: number;
  positionMs?: number;
  progress?: number;
  year?: number;
  playable: boolean;
}

export interface HomeSection {
  id: string;
  title: string;
  kind: "continue-watching" | "recent" | "favorites" | "other";
  layout: "landscape" | "poster";
  items: MediaItem[];
}

export interface MediaSourceSummary {
  id: string;
  adapter: string;
  name: string;
  connected: boolean;
}

export interface TargetCapabilities {
  navigation: boolean;
  playPause: boolean;
  seek: boolean;
  volume: boolean;
  launchApps: boolean;
  power: boolean;
}

export interface PlaybackTarget {
  id: string;
  adapter: string;
  name: string;
  online: boolean;
  capabilities: TargetCapabilities;
}

export interface ContinueWatchingResponse {
  configured: boolean;
  source: MediaSourceSummary;
  section: HomeSection;
  message?: string;
}
