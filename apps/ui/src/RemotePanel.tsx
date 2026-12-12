import { useEffect, useRef, useState } from "react";
import { gatewayFetch, isBridgeThing } from "./gatewayTransport";
import { appName, type AppId } from "../../../packages/device-google-tv/src/appLinks";
export type TvTarget = { host: string; name: string; pairedAt: string };
export type Status = { state: "disconnected" | "connecting" | "ready"; currentApp?: string; dispatched?: boolean };
async function request<T>(path: string, post = false): Promise<T> {
  const response = await gatewayFetch(`/api/google-tv/${path}`, post ? {method: "POST", headers: {"X-MediaThing-Command": "1"}} : undefined);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body as T;
}
export function launchPlexItem(target: TvTarget, itemId: string, action: "details" | "start") {
  const query = new URLSearchParams({host: target.host, item: itemId, action});
  return request<Status>(`plex?${query}`, true);
}
export function confirmPlexPlayback(target: TvTarget) {
  const query = new URLSearchParams({host: target.host, key: "OK"});
  return request<Status>(`key?${query}`, true);
}
export function launchTvApp(target: TvTarget, id: AppId) {
  const query = new URLSearchParams({host: target.host, id});
  return request<Status>(`app?${query}`, true);
}
export function sendTvKey(target: TvTarget, key: "LEFT" | "RIGHT" | "OK" | "BACK") {
  const query = new URLSearchParams({host: target.host, key});
  return request<Status>(`key?${query}`, true);
}
export function getTvStatus(target: TvTarget) {
  return request<Status>(`status?host=${encodeURIComponent(target.host)}`);
}
export const getTargets = () => request<TvTarget[]>("targets");
export function RemotePanel({target, initialNotice = ""}: {target: TvTarget; initialNotice?: string}) {
  const [status, setStatus] = useState<Status>({state:"disconnected"});
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState(initialNotice);
  const host = encodeURIComponent(target.host);
  useEffect(() => {
    let alive = true;
    let pending = false;
    async function poll() {
      if (pending) return;
      pending = true;
      try { const next = await request<Status>(`status?host=${host}`); if (alive) setStatus(next); }
      catch { if (alive) setStatus({state:"disconnected"}); }
      finally { pending = false; }
    }
    void poll();
    const timer = window.setInterval(poll, isBridgeThing ? 5000 : 1500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [host]);
  async function send(key?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setNotice("");
    try {
      const path = key ? `key?host=${host}&key=${encodeURIComponent(key)}` : `connect?host=${host}`;
      const next = await request<Status>(path, true);
      setStatus(next); setNotice(key ? `${key.replaceAll("_", " ")} sent` : "Connected");
    } catch (e) { setNotice(e instanceof Error ? e.message : "TV unavailable"); }
    finally { inFlight.current = false; setBusy(false); }
  }
  function key(command: string, label: string, className = "") {
    return <button type="button" data-tv-key={command} className={`remote-key ${className}`} disabled={busy} aria-label={command.replaceAll("_", " ")} onClick={() => void send(command)}>{label}</button>;
  }
  return <div className="remote-layout">
    <div className="remote-side">
      <strong>{target.name}</strong>
      <small>{target.host} · {status.state}</small>
      <small className="remote-app">{status.state === "ready" ? (appName(status.currentApp) || status.currentApp || "Current app not reported") : "Current app not reported"}</small>
      <button type="button" className="remote-key" disabled={busy || status.state === "ready"} onClick={() => void send()}>Connect</button>
      <div role="status" className="remote-notice">{busy ? "Sending…" : notice}</div>
    </div>
    <div className="remote-dpad">
      <span/>{key("UP", "▲")}<span/>
      {key("LEFT", "◀")}{key("OK", "OK", "remote-ok")}{key("RIGHT", "▶")}
      <span/>{key("DOWN", "▼")}<span/>
    </div>
    <div className="remote-side remote-actions">
      {key("HOME", "Home")}{key("BACK", "Back")}
      {key("VOLUME_UP", "Vol +")}{key("VOLUME_DOWN", "Vol −")}{key("MUTE", "Mute")}
    </div>
  </div>;
}
