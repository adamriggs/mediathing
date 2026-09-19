import type {
  ContinueWatchingResponse,
  PlaybackTarget
} from "@mediathing/contracts";

export interface ContentSourceAdapter {
  readonly id: string;
  readonly name: string;
  continueWatching(count?: number): Promise<ContinueWatchingResponse>;
}

export interface PlaybackTargetAdapter {
  readonly id: string;
  discover(): Promise<PlaybackTarget[]>;
}

export interface PlaybackRequest {
  mediaItemId: string;
  sourceId: string;
  targetId: string;
}
