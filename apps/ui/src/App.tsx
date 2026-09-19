import { useEffect, useMemo, useState } from "react";
import type {
  ContinueWatchingResponse,
  MediaItem
} from "@mediathing/contracts";
import { getContinueWatching } from "./api";
import {
  type SleepMinutes,
  useIdleScreen
} from "./useIdleScreen";

function MediaCard({ item }: { item: MediaItem }) {
  return (
    <button className="media-card" type="button" title={item.subtitle}>
      <div className="media-art">
        {item.artworkUrl ? (
          <img src={item.artworkUrl} alt="" />
        ) : (
          <div className="art-placeholder">
            <span>{item.title.slice(0, 1).toUpperCase()}</span>
          </div>
        )}
        {item.progress !== undefined && (
          <div className="progress-track">
            <div
              className="progress-value"
              style={{ width: `${Math.max(2, item.progress * 100)}%` }}
            />
          </div>
        )}
      </div>
      <div className="media-copy">
        <strong>{item.title}</strong>
        {item.subtitle && <span>{item.subtitle}</span>}
      </div>
    </button>
  );
}

function SettingsPanel({
  sleepMinutes,
  onSleepChange,
  onClose
}: {
  sleepMinutes: SleepMinutes;
  onSleepChange: (value: SleepMinutes) => void;
  onClose: () => void;
}) {
  return (
    <div className="settings-scrim">
      <section className="settings-panel">
        <div className="settings-heading">
          <div>
            <span className="eyebrow">MediaThing</span>
            <h2>Settings</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose}>
            ×
          </button>
        </div>

        <label className="settings-field">
          <span>Screen sleep</span>
          <select
            value={sleepMinutes}
            onChange={(event) =>
              onSleepChange(Number(event.target.value) as SleepMinutes)
            }
          >
            <option value={0}>Never</option>
            <option value={5}>After 5 minutes</option>
            <option value={10}>After 10 minutes</option>
            <option value={20}>After 20 minutes</option>
          </select>
          <small>
            Desktop mode blacks out this UI. Nocturne will later use real
            backlight sleep/wake.
          </small>
        </label>

        <div className="settings-coming">
          <span>Coming next</span>
          <p>Google TV discovery, pairing, and playback target selection.</p>
        </div>
      </section>
    </div>
  );
}

function App() {
  const [plex, setPlex] = useState<ContinueWatchingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    sleepMinutes,
    sleeping,
    setSleepMinutes,
    wake
  } = useIdleScreen();

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      setPlex(await getContinueWatching(16));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load Plex");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const status = useMemo(() => {
    if (loading) return "Connecting";
    if (error) return "Needs attention";
    if (!plex?.configured) return "Plex setup";
    return `${plex.section.items.length} to continue`;
  }, [loading, error, plex]);

  if (sleeping) {
    return (
      <button
        className="sleep-screen"
        type="button"
        aria-label="Wake MediaThing"
        onClick={wake}
        onPointerDown={wake}
      >
        <span className="sleep-dot" />
      </button>
    );
  }

  return (
    <main className="device-shell">
      <header className="topbar">
        <div>
          <span className="brand">MediaThing</span>
          <span className="status">{status}</span>
        </div>

        <div className="top-actions">
          <button className="target-button" type="button" disabled>
            No playback target <span>⌄</span>
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Settings"
            onClick={() => setSettingsOpen(true)}
          >
            ⚙
          </button>
        </div>
      </header>

      <section className="hero-row">
        <div>
          <span className="eyebrow">Plex</span>
          <h1>Continue Watching</h1>
        </div>
        <button className="refresh-button" type="button" onClick={refresh}>
          Refresh
        </button>
      </section>

      <section className="content-area">
        {loading && (
          <div className="message-card">
            <div className="spinner" />
            <div>
              <strong>Loading your Plex home…</strong>
              <span>MediaThing is asking the local gateway.</span>
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="message-card error-card">
            <div>
              <strong>Couldn’t reach Plex</strong>
              <span>{error}</span>
            </div>
            <button type="button" onClick={refresh}>Try again</button>
          </div>
        )}

        {!loading && !error && plex && !plex.configured && (
          <div className="message-card setup-card">
            <div>
              <strong>Connect Plex to populate this screen</strong>
              <span>{plex.message}</span>
            </div>
          </div>
        )}

        {!loading &&
          !error &&
          plex?.configured &&
          plex.section.items.length === 0 && (
            <div className="message-card">
              <div>
                <strong>Nothing waiting for you</strong>
                <span>Plex returned an empty Continue Watching row.</span>
              </div>
            </div>
          )}

        {!loading &&
          !error &&
          plex?.configured &&
          plex.section.items.length > 0 && (
            <div className="media-strip">
              {plex.section.items.map((item) => (
                <MediaCard key={item.id} item={item} />
              ))}
            </div>
          )}
      </section>

      <footer className="dock">
        <button className="dock-item active" type="button"><span>⌂</span>Home</button>
        <button className="dock-item" type="button" disabled><span>▦</span>Apps</button>
        <button className="dock-item" type="button" disabled><span>●</span>Remote</button>
        <button className="dock-item" type="button" disabled><span>⋯</span>More</button>
      </footer>

      {settingsOpen && (
        <SettingsPanel
          sleepMinutes={sleepMinutes}
          onSleepChange={setSleepMinutes}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}

export default App;
