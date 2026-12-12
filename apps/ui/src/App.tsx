import { useEffect, useMemo, useRef, useState } from "react";
import type { ContinueWatchingResponse, MediaItem } from "@mediathing/contracts";
import { getContinueWatching } from "./api";
import { isBridgeThing } from "./gatewayTransport";
import { WirelessArtwork } from "./WirelessArtwork";
import { type SleepMinutes, useIdleScreen } from "./useIdleScreen";
import { getTargets, launchPlexItem, confirmPlexPlayback, launchTvApp, sendTvKey, RemotePanel, type TvTarget } from "./RemotePanel";
import "./remote.css";
import { AppsPanel } from "./AppsPanel";
import { NowPlayingPanel, type NowPlayingKey } from "./NowPlayingPanel";
import { applicationCatalog, type AppId } from "../../../packages/device-google-tv/src/appLinks";
import { installHardwareInput } from "./hardwareInput";

function MediaCard({ item, onSelect }: { item: MediaItem; onSelect: () => void }) {
  return (
    <button className="media-card" data-media-id={item.id} type="button" title={item.subtitle} onClick={onSelect}>
      <div className="media-art">
        {item.artworkUrl ? (isBridgeThing ? <WirelessArtwork path={item.artworkUrl} placeholder={item.title.slice(0, 1).toUpperCase()} /> : <img src={item.artworkUrl} alt="" loading="lazy" decoding="async" />) :
          <div className="art-placeholder"><span>{item.title.slice(0, 1).toUpperCase()}</span></div>}
        {item.progress !== undefined && <div className="progress-track"><div className="progress-value" style={{width: `${Math.max(2, item.progress * 100)}%`}} /></div>}
      </div>
      <div className="media-copy"><strong>{item.title}</strong>{item.subtitle && <span>{item.subtitle}</span>}</div>
    </button>
  );
}
function SettingsPanel({ sleepMinutes, nativeDisplay, onSleepChange, onSleepNow, onClose }: {sleepMinutes: SleepMinutes; nativeDisplay: boolean; onSleepChange: (value: SleepMinutes) => void; onSleepNow: () => void; onClose: () => void}) {
  return <div className="settings-scrim"><section className="settings-panel">
    <div className="settings-heading"><div><span className="eyebrow">MediaThing</span><h2>Settings</h2></div><button className="icon-button" type="button" data-hw="close" aria-label="Close settings" onClick={onClose}>×</button></div>
    <label className="settings-field"><span>Screen sleep</span><select value={sleepMinutes} onChange={event => onSleepChange(Number(event.target.value) as SleepMinutes)}>
      <option value={0}>Never</option><option value={5}>After 5 minutes</option><option value={10}>After 10 minutes</option><option value={20}>After 20 minutes</option>
    </select><small>{nativeDisplay ? (isBridgeThing ? "BridgeThing dims the physical backlight to 3% during this trial. Touch or press any control to wake." : "Nocturne turns off the physical backlight. Touch or press any control to wake.") : "Software sleep: this screen blacks out without changing hardware brightness."}</small></label>
    <div className="settings-coming"><button type="button" className="remote-key" onClick={onSleepNow}>Sleep now</button><p>Hold the settings button to sleep immediately.</p></div>
  </section></div>;
}
function App() {
  const [plex, setPlex] = useState<ContinueWatchingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshPending = useRef(false);
  const commandPending = useRef(false);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [screen, setScreen] = useState<"home" | "apps" | "remote" | "now-playing">("home");
  const [targets, setTargets] = useState<TvTarget[]>([]);
  const [targetError, setTargetError] = useState("");
  const [host, setHost] = useState("");
  const [picker, setPicker] = useState(false);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [launchBusy, setLaunchBusy] = useState(false);
  const [launchNotice, setLaunchNotice] = useState("");
  const [appNotice, setAppNotice] = useState("");
  const [remoteNotice, setRemoteNotice] = useState("");
  const [nowNotice, setNowNotice] = useState("");
  const [opened, setOpened] = useState<{host: string; itemId: string} | null>(null);
  const canConfirm = !!selected && opened?.host === host && opened?.itemId === selected.id;
  const target = targets.find(t => t.host === host);
  const {sleepMinutes, sleeping, nativeDisplay, wakeError, setSleepMinutes, wake, sleep} = useIdleScreen();
  async function refresh() {
    if (refreshPending.current) return;
    refreshPending.current = true;
    setLoading(true); setError("");
    try { setPlex(await getContinueWatching(16)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load Plex"); }
    finally { refreshPending.current = false; setLoading(false); }
  }
  async function refreshTargets() {
    setTargetError("");
    try { setTargets(await getTargets()); }
    catch (e) { setTargetError(e instanceof Error ? e.message : "Unable to load paired TVs"); }
  }
  useEffect(() => { void refreshTargets(); }, []);
  // Keep the existing keyed cards mounted while a refresh is in flight.
  // Only poll while Home is visible, not during playback actions or sleep.
  const homeVisible = screen === "home" && !settingsOpen && !picker && !selected && !sleeping;
  useEffect(() => {
    if (!homeVisible) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [homeVisible]);
  function dismissItem() { setSelected(null); setOpened(null); setLaunchNotice(""); }
  function showScreen(next: "home" | "apps" | "remote" | "now-playing") {
    if (commandPending.current) return;
    setPicker(false); setSettingsOpen(false); dismissItem(); setAppNotice(""); setRemoteNotice(""); setNowNotice(""); setScreen(next);
    if (next === "home" && screen === "home" && !settingsOpen && !picker && !selected) void refresh();
  }
  function showPicker() {
    if (commandPending.current) return;
    setSettingsOpen(false); setPicker(true); setOpened(null); setLaunchNotice("");
    void refreshTargets();
  }
  function showSettings() {
    if (commandPending.current) return;
    setPicker(false); dismissItem(); setSettingsOpen(true);
  }
  useEffect(() => installHardwareInput(), []);
  async function launch(action: "details" | "start") {
    if (!selected || !target || commandPending.current) return;
    commandPending.current = true;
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
    finally { commandPending.current = false; setLaunchBusy(false); }
  }
  async function playConfirmed() {
    if (!target || !canConfirm || commandPending.current) return;
    commandPending.current = true;
    setLaunchBusy(true); setLaunchNotice("");
    // Consume the confirmation before dispatch. Never automatically repeat an OK.
    setOpened(null);
    try {
      await confirmPlexPlayback(target);
      setSelected(null);
      setScreen("remote");
    } catch (e) {
      setLaunchNotice(`${e instanceof Error ? e.message : "Unable to send OK"}. Check the TV before retrying; use the TV remote if needed.`);
    } finally { commandPending.current = false; setLaunchBusy(false); }
  }
  async function openApp(id: AppId) {
    if (!target || commandPending.current) return;
    commandPending.current = true;
    setLaunchBusy(true); setAppNotice(""); setRemoteNotice("");
    const name = applicationCatalog.find(app => app.id === id)?.name ?? id;
    try {
      await launchTvApp(target, id);
      setRemoteNotice(`${name} launch sent. Check the TV.`);
      setScreen("remote");
    } catch (e) {
      setAppNotice(`${e instanceof Error ? e.message : "Application launch failed"}. Check the TV before retrying.`);
    } finally { commandPending.current = false; setLaunchBusy(false); }
  }
  async function sendNowPlayingKey(key: NowPlayingKey) {
    if (!target || commandPending.current) return;
    commandPending.current = true;
    setLaunchBusy(true); setNowNotice("");
    try { await sendTvKey(target, key); setNowNotice(`${key} sent`); }
    catch (e) { setNowNotice(`${e instanceof Error ? e.message : "Unable to send TV key"}. Check the TV before retrying.`); }
    finally { commandPending.current = false; setLaunchBusy(false); }
  }
  const status = useMemo(() => {
    if (loading && !plex) return "Connecting";
    if (error) return plex ? "Refresh failed" : "Needs attention";
    if (loading) return "Refreshing";
    if (!plex?.configured) return "Plex setup";
    return `${plex.section.items.length} to continue`;
  }, [loading, error, plex]);
  if (sleeping) return <button className="sleep-screen" type="button" aria-label="Wake MediaThing" onClick={wake}><span className="sleep-dot" />{wakeError && <span role="status">{wakeError}</span>}</button>;
  return <main className="device-shell">
    <header className="topbar"><div><span className="brand">MediaThing</span><span className="status">{screen === "home" ? status : screen === "apps" ? "Streaming apps" : screen === "now-playing" ? "Playback" : "TV controls"}</span></div>
      <div className="top-actions"><button data-hw="target" disabled={launchBusy} className="target-button" type="button" onClick={showPicker}>{target?.name || "No playback target"} <span>⌄</span></button>
        <button className="icon-button" type="button" data-hw="settings" disabled={launchBusy} aria-label="Settings" onClick={showSettings}>⚙</button></div>
    </header>
    <section className="hero-row"><div><span className="eyebrow">{screen === "home" ? "Plex" : "Google TV"}</span><h1>{screen === "home" ? "Continue Watching" : screen === "apps" ? "Apps" : screen === "now-playing" ? "Now Playing" : "Remote Control"}</h1></div>
      {screen === "home" ? <button className="refresh-button" type="button" onClick={refresh}>Refresh</button> : <button className="refresh-button" disabled={launchBusy} type="button" onClick={showPicker}>Change TV</button>}
    </section>
    <section className="content-area">
      {screen === "now-playing" ? <NowPlayingPanel key={host} target={target} active={!settingsOpen && !picker && !selected} busy={launchBusy} notice={nowNotice} onKey={key => void sendNowPlayingKey(key)} onPick={showPicker}/> : screen === "apps" ? <AppsPanel key={host} target={target} busy={launchBusy} notice={appNotice} onLaunch={id => void openApp(id)} onPick={showPicker}/> : screen === "remote" ? (target ? <RemotePanel key={target.host} target={target} initialNotice={remoteNotice}/> : <div className="message-card"><div><strong>Select a paired television</strong><span>Choose a saved Google TV pairing to use the remote.</span></div><button type="button" onClick={showPicker}>Select TV</button></div>) : <>
        {loading && !plex && <div className="message-card"><div className="spinner"/><div><strong>Loading your Plex home…</strong><span>MediaThing is asking the local gateway.</span></div></div>}
        {!loading && error && !plex && <div className="message-card error-card"><div><strong>Couldn’t reach Plex</strong><span>{error}</span></div><button type="button" onClick={refresh}>Try again</button></div>}
        {plex && !plex.configured && <div className="message-card setup-card"><div><strong>Connect Plex to populate this screen</strong><span>{plex.message}</span></div></div>}
        {plex?.configured && plex.section.items.length === 0 && <div className="message-card"><div><strong>Nothing waiting for you</strong><span>Plex returned an empty Continue Watching row.</span></div></div>}
        {plex?.configured && plex.section.items.length > 0 && <div className="media-strip">{plex.section.items.map(item => <MediaCard key={item.id} item={item} onSelect={() => {setSelected(item); setOpened(null); setLaunchNotice("");}}/>)}</div>}
      </>}
    </section>
    <footer className="dock">
      <button data-hw="home" disabled={launchBusy} className={`dock-item ${screen === "home" ? "active" : ""}`} type="button" onClick={() => showScreen("home")}><span>⌂</span>Home</button>
      <button data-hw="apps" disabled={launchBusy} className={`dock-item ${screen === "apps" ? "active" : ""}`} type="button" onClick={() => showScreen("apps")}><span>▦</span>Apps</button>
      <button data-hw="remote" disabled={launchBusy} className={`dock-item ${screen === "remote" ? "active" : ""}`} type="button" onClick={() => showScreen("remote")}><span>●</span>Remote</button>
      <button data-hw="now-playing" disabled={launchBusy} className={`dock-item ${screen === "now-playing" ? "active" : ""}`} type="button" onClick={() => showScreen("now-playing")}><span>▶</span>Now Playing</button>
    </footer>
    {settingsOpen && <SettingsPanel sleepMinutes={sleepMinutes} nativeDisplay={nativeDisplay} onSleepChange={setSleepMinutes} onSleepNow={sleep} onClose={() => setSettingsOpen(false)}/>}
    {selected && !picker && !settingsOpen && <div className="settings-scrim item-scrim"><section className="item-panel" role="dialog" aria-modal="true" aria-label="Plex item actions">
      <div className="settings-heading"><div><span className="eyebrow">Plex · {target?.name || "Choose a television"}</span><h2>{selected.title}</h2></div><button type="button" className="icon-button" data-hw="close" aria-label="Close item" disabled={launchBusy} onClick={() => {setSelected(null); setOpened(null);}}>×</button></div>
      <div className="item-body">
        {selected.artworkUrl && (isBridgeThing ? <WirelessArtwork path={selected.artworkUrl} /> : <img src={selected.artworkUrl} alt=""/>)}
        <div className="item-copy"><strong>{selected.subtitle || selected.context || "Selected item"}</strong>
          {selected.positionMs !== undefined && <small>Saved position: {Math.floor(selected.positionMs / 60000)}m {Math.floor(selected.positionMs / 1000) % 60}s</small>}
          <small>{selected.type === "episode" ? "Open the series on Plex and use its episode/resume controls." : "Open the Plex details page to use its own resume controls."}</small>
          {target ? <><button type="button" data-hw="primary" className="remote-key remote-ok" disabled={launchBusy || plex?.source.connected !== true || !selected.playable || !["movie", "episode"].includes(selected.type)} onClick={() => void (canConfirm ? playConfirmed() : launch("details"))}>{canConfirm ? "Play / Resume (OK)" : selected.type === "episode" ? "Open series on TV" : "Open movie on TV"}</button>
          <button type="button" className="remote-key" disabled={launchBusy || plex?.source.connected !== true || !selected.playable || !["movie", "episode"].includes(selected.type)} onClick={() => void launch("start")}>{selected.type === "episode" ? "Play episode from beginning" : "Play from beginning"}</button></> : <button type="button" data-hw="primary" className="remote-key remote-ok" onClick={showPicker}>Choose TV</button>}
          <button type="button" className="refresh-button" disabled={!target || launchBusy} onClick={() => {setSelected(null); setOpened(null); setScreen("remote");}}>TV remote</button>
        </div>
      </div>
      <div className="remote-notice" role="status">{launchBusy ? "Sending to television…" : launchNotice}</div>
    </section></div>}
    {picker && <div className="settings-scrim"><section className="settings-panel target-panel">
      <div className="settings-heading"><div><span className="eyebrow">Playback target</span><h2>Paired TVs</h2></div><button className="icon-button" type="button" data-hw="close" aria-label="Close target picker" onClick={() => setPicker(false)}>×</button></div>
      <p className="target-hint">Saved pairings may have old IP addresses. Choose the television's current address.</p>
      {targets.map(t => <button key={t.host} className="target-option" type="button" aria-current={t.host === host ? "true" : undefined} onClick={() => {setHost(t.host); setOpened(null); setLaunchNotice(""); setPicker(false); setAppNotice(""); setRemoteNotice(""); setNowNotice(""); if (!selected && screen !== "apps" && screen !== "now-playing") setScreen("remote");}}><strong>{t.name}</strong><small>{t.host}{t.host === host ? " · Selected" : ""}</small></button>)}
      {targets.length === 0 && <p className="target-hint">No saved pairings. Pair a TV with the existing CLI first.</p>}
      {targetError && <p role="alert">{targetError}</p>}
      <button className="refresh-button" type="button" onClick={refreshTargets}>Refresh saved TVs</button>
    </section></div>}
  </main>;
}
export default App;
