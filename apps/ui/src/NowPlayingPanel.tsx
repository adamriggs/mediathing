import { useEffect, useState } from "react";
import { NowPlayingArtwork } from "./NowPlayingArtwork";
import { gatewayFetch } from "./gatewayTransport";
import { deriveNowPlaying, formatPlaybackTime, type NowPlayingView } from "./nowPlaying";
import type { TvTarget } from "./RemotePanel";

export type NowPlayingKey = "LEFT" | "RIGHT" | "OK" | "BACK";
type Sample = { raw: unknown; started: number };
const messages: Record<Exclude<NowPlayingView["kind"], "session">, [string,string]> = {
  loading:["Checking playback…", "Waiting for a companion snapshot."],
  unconfigured:["Companion not configured", "This TV can still use the normal remote."],
  waiting:["Waiting for companion", "No playback snapshot has arrived yet."],
  stale:["Playback information is stale", "The TV may be asleep or the companion may be disconnected."],
  unavailable:["Playback information unavailable", "The TV remote still works independently of the companion."],
  standby:["TV in standby", "The latest companion snapshot reports that the TV is not interactive."],
  idle:["Nothing playing", "No active supported media session was reported."],
  ambiguous:["Multiple media sessions", "Unable to identify a single playing item."]
};
export function NowPlayingPanel({target, active, busy, notice, onKey, onPick}: {
  target?: TvTarget; active: boolean; busy: boolean; notice: string;
  onKey:(key:NowPlayingKey)=>void; onPick:()=>void;
}) {
  const host = target?.host;
  const [sample, setSample] = useState<Sample | null>(null);
  const [clock, setClock] = useState(() => performance.now());
  useEffect(() => {
    setSample(null);
    if (!host || !active) return;
    let alive = true, pending = false;
    async function poll() {
      if (pending || !alive) return;
      pending = true;
      const started = performance.now();
      try {
        const response = await gatewayFetch(`/api/companion/status?host=${encodeURIComponent(host!)}`);
        if (!response.ok) throw Error(`HTTP ${response.status}`);
        const raw: unknown = await response.json();
        if (alive) { setClock(performance.now()); setSample({raw,started}); }
      } catch {
        if (alive) setSample({raw:null,started});
      } finally { pending = false; }
    }
    void poll();
    const refresh = window.setInterval(poll, 4000);
    const tick = window.setInterval(() => setClock(performance.now()), 1000);
    return () => { alive = false; window.clearInterval(refresh); window.clearInterval(tick); };
  }, [host,active]);
  if (!target) return <div className="message-card"><div><strong>Select a television</strong><span>Choose a paired TV to see its playback status.</span></div><button type="button" onClick={onPick}>Select TV</button></div>;
  const view: NowPlayingView = sample && active ? deriveNowPlaying(sample.raw, clock - sample.started) : {kind:"loading"};
  // Retain the existing hardware wheel and Back behavior: the buttons use the same
  // data-tv-key hooks as RemotePanel. These are navigation keys, not MediaSession commands.
  const id = (sample?.raw as {artworkId?:unknown} | null)?.artworkId;
  const artworkId = view.kind === "session" && view.title && typeof id === "string" && /^[a-f0-9]{64}$/.test(id) ? id : undefined;
  const key = (command:NowPlayingKey, label:string) => <button type="button" className={`remote-key ${command === "OK" ? "remote-ok" : ""}`} data-tv-key={command} disabled={busy} aria-label={command === "OK" ? `${label} (sends TV OK)` : `TV ${command}`} onClick={() => onKey(command)}>{label}</button>;
  return <div className="remote-layout now-playing-layout">
    <div className="now-playing-copy" aria-live="polite">
      {view.kind === "session" ? <>
        <div className="now-playing-line"><span className="eyebrow">{view.app}</span><span className="now-playing-state">{view.state}</span></div>
        <div className="now-playing-content">
        {host && artworkId && <NowPlayingArtwork key={`${host}:${artworkId}`} host={host} id={artworkId}/>}
        <div className="now-playing-details">
        <h2>{view.title ?? `${view.app} · ${view.state}`}</h2>
        {(view.subtitle || view.album) && <p>{[view.subtitle,view.album].filter(Boolean).join(" · ")}</p>}
        {!view.title && <p>Content title not reported</p>}
        {view.positionMs !== undefined && <div className="now-playing-progress">
          {view.durationMs !== undefined && <div className="now-playing-track" role="progressbar" aria-label="Reported playback progress" aria-valuemin={0} aria-valuemax={view.durationMs} aria-valuenow={Math.min(view.durationMs,view.positionMs)}><div style={{width:`${Math.min(100,100*view.positionMs/view.durationMs)}%`}}/></div>}
          <div className="now-playing-line now-playing-time"><span>{formatPlaybackTime(view.positionMs)}{view.durationMs === undefined ? " elapsed" : ""}</span><span>{view.durationMs !== undefined ? formatPlaybackTime(view.durationMs) : "Duration unavailable"}</span></div>
        </div>}
        </div></div>
      </> : <><h2>{messages[view.kind][0]}</h2><p>{messages[view.kind][1]}</p></>}
    </div>
    <div className="now-playing-controls" aria-label="TV navigation controls">
      {key("LEFT","◀")}{key("OK",view.kind === "session" && view.state === "Playing" ? "Pause" : view.kind === "session" && view.state === "Paused" ? "Play" : "OK")}{key("RIGHT","▶")}{key("BACK","Back")}
    </div>
    <div className="now-playing-notice" role="status">{busy ? "Sending TV key…" : notice || "Wheel: left / right · Play/Pause sends OK; may open TV controls first"}</div>
  </div>;
}
