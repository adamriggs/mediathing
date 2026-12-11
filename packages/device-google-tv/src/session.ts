import { createAndroidRemote, RemoteDirection, RemoteKeyCode } from "@kud/androidtv-remote";
import { readdir } from "node:fs/promises";
import { googleTvCredentialDirectory, loadGoogleTvCredentials } from "./credentials.js";
import { isBenignGoogleTvKeyAck, type GoogleTvCommand } from "./remote.js";

import { resolveAppLink } from "./appLinks.js";

const keys: Record<GoogleTvCommand, number> = {
  HOME: RemoteKeyCode.KEYCODE_HOME, BACK: RemoteKeyCode.KEYCODE_BACK,
  UP: RemoteKeyCode.KEYCODE_DPAD_UP, DOWN: RemoteKeyCode.KEYCODE_DPAD_DOWN,
  LEFT: RemoteKeyCode.KEYCODE_DPAD_LEFT, RIGHT: RemoteKeyCode.KEYCODE_DPAD_RIGHT,
  OK: RemoteKeyCode.KEYCODE_DPAD_CENTER,
  VOLUME_UP: RemoteKeyCode.KEYCODE_VOLUME_UP,
  VOLUME_DOWN: RemoteKeyCode.KEYCODE_VOLUME_DOWN,
  MUTE: RemoteKeyCode.KEYCODE_VOLUME_MUTE
};
export function isSessionCommand(value: unknown): value is GoogleTvCommand {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(keys, value);
}

export interface SavedTarget { host: string; name: string; pairedAt: string }
export async function listSavedTargets(): Promise<SavedTarget[]> {
  let names: string[];
  try { names = await readdir(googleTvCredentialDirectory()); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
  const result: SavedTarget[] = [];
  for (const name of names) {
    if (!/^\d{1,3}(?:\.\d{1,3}){3}\.json$/.test(name)) continue;
    const host = name.slice(0, -5);
    try {
      const stored = await loadGoogleTvCredentials(host);
      if (stored) result.push({ host, name: stored.name || host, pairedAt: stored.pairedAt });
    } catch { /* A malformed credential is not a selectable target. */ }
  }
  return result.sort((a, b) => b.pairedAt.localeCompare(a.pairedAt));
}

export type SessionState = { state: "disconnected" | "connecting" | "ready"; currentApp?: string };
type Remote = ReturnType<typeof createAndroidRemote>;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** One reusable connection. No automatic replay of uncertain key presses. */
export class GoogleTvSession {
  private remote?: Remote;
  private connecting?: Promise<void>;
  private cancelConnection?: (error: Error) => void;
  private idle?: ReturnType<typeof setTimeout>;
  private state: SessionState = { state: "disconnected" };
  private queue: Promise<unknown> = Promise.resolve();
  private epoch = 0;
  constructor(readonly host: string) {}
  status(): SessionState { return { ...this.state }; }
  close(): void {
    ++this.epoch;
    clearTimeout(this.idle);
    const cancel = this.cancelConnection;
    this.cancelConnection = undefined;
    const remote = this.remote;
    this.remote = undefined;
    this.state = { state: "disconnected" };
    cancel?.(new Error("TV connection closed"));
    try { remote?.stop(); } catch { /* already closed */ }
  }
  private touch(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.close(), 120_000);
    this.idle.unref();
  }
  async connect(): Promise<void> {
    if (this.remote && this.state.state === "ready") { this.touch(); return; }
    if (this.connecting) return this.connecting;
    const epoch = ++this.epoch;
    this.state = { state: "connecting" };
    const work = this.open(epoch);
    this.connecting = work;
    try { await work; }
    finally { if (this.connecting === work) this.connecting = undefined; }
  }
  private async open(epoch: number): Promise<void> {
    try {
      const stored = await loadGoogleTvCredentials(this.host);
      if (epoch !== this.epoch) throw new Error("TV connection cancelled");
      if (!stored) throw new Error("No saved pairing for this television");
      const remote = createAndroidRemote(this.host, {
        cert: stored.certificate, service_name: "MediaThing",
        manufacturer: "MediaThing", model: "MediaThing"
      });
      this.remote = remote;
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let readySeen = false;
        let warmup: ReturnType<typeof setTimeout> | undefined;
        const current = () => this.remote === remote && this.epoch === epoch;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          clearTimeout(warmup);
          if (current()) this.cancelConnection = undefined;
          if (error) reject(error); else resolve();
        };
        const fail = (error: Error) => {
          if (!current()) return;
          finish(error);
          this.close();
        };
        const timeout = setTimeout(() => fail(new Error("Timed out connecting to Google TV")), 20_000);
        this.cancelConnection = error => finish(error);
        remote.on("current_app", app => {
          if (current()) this.state.currentApp = app;
        });
        remote.on("ready", () => {
          if (!current() || readySeen) return;
          readySeen = true;
          // Same warm-up interval as the successful real-TV experiment.
          warmup = setTimeout(() => {
            if (!current()) return;
            this.state.state = "ready";
            this.touch();
            finish();
          }, 2000);
        });
        remote.on("unpaired", () => fail(new Error("TV rejected saved pairing; pair again")));
        remote.on("error", error => { if (!isBenignGoogleTvKeyAck(error)) fail(error); });
        void remote.start().catch(fail);
      });
    } catch (error) {
      if (epoch === this.epoch) this.close();
      throw error;
    }
  }
  send(command: GoogleTvCommand): Promise<void> {
    if (!isSessionCommand(command)) return Promise.reject(new Error("Unsupported command"));
    return this.dispatch(remote => remote.sendKey(keys[command], RemoteDirection.SHORT));
  }
  launchApp(id: string): Promise<void> {
    let link: string;
    try { link = resolveAppLink(id); }
    catch (error) { return Promise.reject(error); }
    return this.dispatch(remote => remote.sendAppLink(link));
  }
  launchPlex(link: string): Promise<void> {
    if (!link.startsWith("plex://libraries/") && !link.startsWith("plex://watch/video?uri=")) {
      return Promise.reject(new Error("Unsupported Plex link"));
    }
    return this.dispatch(remote => remote.sendAppLink(link));
  }
  private dispatch(action: (remote: Remote) => void): Promise<void> {
    const job = this.queue.then(async () => {
      await this.connect();
      const remote = this.remote;
      if (!remote || this.state.state !== "ready") throw new Error("TV not ready");
      try {
        action(remote);
        this.touch();
        await sleep(250);
        if (this.remote !== remote) throw new Error("Connection interrupted; command execution unknown");
      } catch (error) {
        if (this.remote === remote) this.close();
        throw error;
      }
    });
    this.queue = job.catch(() => undefined);
    return job;
  }
}
