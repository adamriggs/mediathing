import { useEffect, useMemo, useState } from "react";
import type { ContinueWatchingResponse, MediaItem } from "@mediathing/contracts";
import { getContinueWatching } from "./api";
import { type SleepMinutes, useIdleScreen } from "./useIdleScreen";
import { getTargets, launchPlexItem, confirmPlexPlayback, RemotePanel, type TvTarget } from "./RemotePanel";
import "./remote.css";

function MediaCard({ item, onSelect }: { item: MediaItem; onSelect: () => void }) {
  return (
    <button className="media-card" type="button" title={item.subtitle} onClick={onSelect}>
      <div className="media-art">
        {item.artworkUrl ? <img src={item.artworkUrl} alt="" /> :
          <div className="art-placeholder"><span>{item.title.slice(0, 1).toUpperCase()}</span></div>}
        {item.progress !== undefined && <div className="progress-track"><div className="progress-value" style={{width: `${Math.max(2, item.progress * 100)}%`}} /></div>}
      </div>
      <div className="media-copy"><strong>{item.title}</strong>{item.subtitle && <span>{item.subtitle}</span>}</div>
    </button>
  );
}
function SettingsPanel({ sleepMinutes, onSleepChange, onClose }: {sleepMinutes: SleepMinutes; onSleepChange: (value: SleepMinutes) => void; onClose: () => void}) {
  return <div className="settings-scrim"><section className="settings-panel">
    <div className="settings-heading"><div><span className="eyebrow">MediaThing</span><h2>Settings</h2></div><button className="icon-button" type="button" aria-label="Close settings" onClick={onClose}>×</button></div>
    <label className="settings-field"><span>Screen sleep</span><select value={sleepMinutes} onChange={event => onSleepChange(Number(event.target.value) as SleepMinutes)}>
      <option value={0}>Never</option><option value={5}>After 5 minutes</option><option value={10}>After 10 minutes</option><option value={20}>After 20 minutes</option>
    </select><small>Desktop mode blacks out this UI. Nocturne will later use real backlight sleep/wake.</small></label>
    <div className="settings-coming"><span>Coming next</span><p>App launching, item playback and on-device pairing.</p></div>
  </section></div>;
}
function App() {
  const [plex, setPlex] = useState<ContinueWatchingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<"home" | "remote">("home");
  const [targets, setTargets] = useState<TvTarget[]>([]);
  const [targetError, setTargetError] = useState("");
  const [host, setHost] = useState("");
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [launchBusy, setLaunchBusy] = useState(false);
  const [launchNotice, setLaunchNotice] = useState("");
  const [opened, setOpened] = useState<{host: string; itemId: string} | null>(null);
  const canConfirm = !!selected && opened?.host === host && opened?.itemId === selected.id;
  const target = targets.find(t => t.host === host);
  const {sleepMinutes, sleeping, setSleepMinutes, wake} = useIdleScreen();
  async function refresh() {
    setLoading(true); setError("");
    try { setPlex(await getContinueWatching(16)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load Plex"); }
    finally { setLoading(false); }
  }
  async function refreshTargets() {
    setTargetError("");
    try { setTargets(await getTargets()); }
    catch (e) { setTargetError(e instanceof Error ? e.message : "Unable to load paired TVs"); }
  }
  useEffect(() => { void refresh(); void refreshTargets(); }, []);
  async function launch(action: "details" | "start") {
    if (!selected || !target || launchBusy) return;
    setLaunchBusy(true); setLaunchNotice(""); setOpened(null);
    try {
      await launchPlexItem(target, selected.sourceItemId, action);
      if (action === "details") {
        setOpened({host: target.host, itemId: selected.id});
        setLaunchNotice("Link sent. When the correct page and playback button are visible on TV, tap Play / Resume.");
      } else {
        setLaunchNotice("Request sent. Check the TV to confirm.");
      }
    } catch (e) { setLaunchNotice(e instanceof Error ? e.message : "Unable to send playback request"); }
    finally { setLaunchBusy(false); }
  }
  async function playConfirmed() {
    if (!target || !canConfirm || launchBusy) return;
    setLaunchBusy(true); setLaunchNotice("");
    // Consume the confirmation before dispatch. Never automatically repeat an OK.
    setOpened(null);
    try {
      await confirmPlexPlayback(target);
      setSelected(null);
      setScreen("remote");
    } catch (e) {
      setLaunchNotice(`${e instanceof Error ? e.message : "Unable to send OK"}. Check the TV before retrying; use the TV remote if needed.`);
    } finally { setLaunchBusy(false); }
  }
  const status = useMemo(() => {
    if (loading) return "Connecting";
    if (error) return "Needs attention";
    if (!plex?.configured) return "Plex setup";
    return `${plex.section.items.length} to continue`;
  }, [loading, error, plex]);
  if (sleeping) return <button className="sleep-screen" type="button" aria-label="Wake MediaThing" onClick={wake} onPointerDown={wake}><span className="sleep-dot" /></button>;
  return <main className="device-shell">
    <header className="topbar"><div><span className="brand">MediaThing</span><span className="status">{status}</span></div>
      <div className="top-actions"><button className="target-button" type="button" onClick={() => {setPicker(true); void refreshTargets();}}>{target?.name || "No playback target"} <span>⌄</span></button>
        <button className="icon-button" type="button" aria-label="Settings" onClick={() => setSettingsOpen(true)}>⚙</button></div>
    </header>
    <section className="hero-row"><div><span className="eyebrow">{screen === "home" ? "Plex" : "Google TV"}</span><h1>{screen === "home" ? "Continue Watching" : "Remote Control"}</h1></div>
      {screen === "home" ? <button className="refresh-button" type="button" onClick={refresh}>Refresh</button> : <button className="refresh-button" type="button" onClick={() => setPicker(true)}>Change TV</button>}
    </section>
    <section className="content-area">
      {screen === "remote" ? (target ? <RemotePanel key={target.host} target={target}/> : <div className="message-card"><div><strong>Select a paired television</strong><span>Choose a saved Google TV pairing to use the remote.</span></div><button type="button" onClick={() => {setPicker(true); void refreshTargets();}}>Select TV</button></div>) : <>
        {loading && <div className="message-card"><div className="spinner"/><div><strong>Loading your Plex home…</strong><span>MediaThing is asking the local gateway.</span></div></div>}
        {!loading && error && <div className="message-card error-card"><div><strong>Couldn’t reach Plex</strong><span>{error}</span></div><button type="button" onClick={refresh}>Try again</button></div>}
        {!loading && !error && plex && !plex.configured && <div className="message-card setup-card"><div><strong>Connect Plex to populate this screen</strong><span>{plex.message}</span></div></div>}
        {!loading && !error && plex?.configured && plex.section.items.length === 0 && <div className="message-card"><div><strong>Nothing waiting for you</strong><span>Plex returned an empty Continue Watching row.</span></div></div>}
        {!loading && !error && plex?.configured && plex.section.items.length > 0 && <div className="media-strip">{plex.section.items.map(item => <MediaCard key={item.id} item={item} onSelect={() => {setSelected(item); setOpened(null); setLaunchNotice("");}}/>)}</div>}
      </>}
    </section>
    <footer className="dock">
      <button className={`dock-item ${screen === "home" ? "active" : ""}`} type="button" onClick={() => setScreen("home")}><span>⌂</span>Home</button>
      <button className="dock-item" type="button" disabled><span>▦</span>Apps</button>
      <button className={`dock-item ${screen === "remote" ? "active" : ""}`} type="button" onClick={() => setScreen("remote")}><span>●</span>Remote</button>
      <button className="dock-item" type="button" disabled><span>⋯</span>More</button>
    </footer>
    {settingsOpen && <SettingsPanel sleepMinutes={sleepMinutes} onSleepChange={setSleepMinutes} onClose={() => setSettingsOpen(false)}/>}
    {selected && !picker && <div className="settings-scrim item-scrim"><section className="item-panel" role="dialog" aria-modal="true" aria-label="Plex item actions">
      <div className="settings-heading"><div><span className="eyebrow">Plex · {target?.name || "Choose a television"}</span><h2>{selected.title}</h2></div><button type="button" className="icon-button" aria-label="Close item" disabled={launchBusy} onClick={() => {setSelected(null); setOpened(null);}}>×</button></div>
      <div className="item-body">
        {selected.artworkUrl && <img src={selected.artworkUrl} alt=""/>}
        <div className="item-copy"><strong>{selected.subtitle || selected.context || "Selected item"}</strong>
          {selected.positionMs !== undefined && <small>Saved position: {Math.floor(selected.positionMs / 60000)}m {Math.floor(selected.positionMs / 1000) % 60}s</small>}
          <small>{selected.type === "episode" ? "Open the series on Plex and use its episode/resume controls." : "Open the Plex details page to use its own resume controls."}</small>
          {target ? <><button type="button" className="remote-key remote-ok" disabled={launchBusy || plex?.source.connected !== true || !selected.playable || !["movie", "episode"].includes(selected.type)} onClick={() => void (canConfirm ? playConfirmed() : launch("details"))}>{canConfirm ? "Play / Resume (OK)" : selected.type === "episode" ? "Open series on TV" : "Open movie on TV"}</button>
          <button type="button" className="remote-key" disabled={launchBusy || plex?.source.connected !== true || !selected.playable || !["movie", "episode"].includes(selected.type)} onClick={() => void launch("start")}>{selected.type === "episode" ? "Play episode from beginning" : "Play from beginning"}</button></> : <button type="button" className="remote-key remote-ok" onClick={() => {setPicker(true); void refreshTargets();}}>Choose TV</button>}
          <button type="button" className="refresh-button" disabled={!target || launchBusy} onClick={() => {setSelected(null); setOpened(null); setScreen("remote");}}>TV remote</button>
        </div>
      </div>
      <div className="remote-notice" role="status">{launchBusy ? "Sending to television…" : launchNotice}</div>
    </section></div>}
    {picker && <div className="settings-scrim"><section className="settings-panel target-panel">
      <div className="settings-heading"><div><span className="eyebrow">Playback target</span><h2>Paired TVs</h2></div><button className="icon-button" type="button" aria-label="Close target picker" onClick={() => setPicker(false)}>×</button></div>
      <p className="target-hint">Saved pairings may have old IP addresses. Choose the television's current address.</p>
      {targets.map(t => <button key={t.host} className="target-option" type="button" onClick={() => {setHost(t.host); setOpened(null); setLaunchNotice(""); setPicker(false); if (!selected) setScreen("remote");}}><strong>{t.name}</strong><small>{t.host}{t.host === host ? " · Selected" : ""}</small></button>)}
      {targets.length === 0 && <p className="target-hint">No saved pairings. Pair a TV with the existing CLI first.</p>}
      {targetError && <p role="alert">{targetError}</p>}
      <button className="refresh-button" type="button" onClick={refreshTargets}>Refresh saved TVs</button>
    </section></div>}
  </main>;
}
export default App;
