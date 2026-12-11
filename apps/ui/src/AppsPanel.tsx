import { useEffect, useState } from "react";
import { applicationCatalog, type AppId } from "../../../packages/device-google-tv/src/appLinks";
import { getTvStatus, type TvTarget, type Status } from "./RemotePanel";

export function AppsPanel({ target, busy, notice, onLaunch, onPick }: {
  target?: TvTarget; busy: boolean; notice: string;
  onLaunch: (id: AppId) => void; onPick: () => void;
}) {
  const [status, setStatus] = useState<Status>({state:"disconnected"});
  useEffect(() => {
    if (!target) return;
    let active = true, pending = false;
    async function poll() {
      if (pending || !target) return;
      pending = true;
      try { const next = await getTvStatus(target); if (active) setStatus(next); }
      catch { if (active) setStatus({state:"disconnected"}); }
      finally { pending = false; }
    }
    void poll();
    const timer = window.setInterval(poll, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [target]);
  if (!target) return <div className="message-card"><div><strong>Select a television</strong><span>Choose a paired TV to open an application.</span></div><button type="button" onClick={onPick}>Select TV</button></div>;
  return <div className="apps-panel">
    <div className="app-grid" aria-label="Streaming applications">
      {applicationCatalog.map(app => {
        const current = status.state === "ready" && status.currentApp === app.packageName;
        return <button key={app.id} type="button" className={`app-card app-${app.id}`} disabled={busy} onClick={() => onLaunch(app.id)} aria-label={`${app.name}${current ? ", currently active" : ""}`}>
          <span className="app-wordmark">{app.name}</span>
          <small>{current ? "On TV now" : "Open on TV"}</small>
        </button>;
      })}
    </div>
    <div className="apps-notice" role="status">{busy ? "Sending application launch…" : notice || "Turn the wheel to select an app; press to open."}</div>
  </div>;
}
