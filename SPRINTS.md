# MediaThing Sprint Log

Program direction lives in `ROADMAP.md`. This file records implementation
milestones.

## 0.1 — Bootstrap + Continue Watching

Delivered:

- npm workspace repository;
- React/Vite 800×480 UI;
- Node/TypeScript gateway;
- shared normalized contracts;
- Plex Continue Watching adapter;
- artwork proxy;
- mock mode;
- idle-screen simulation;
- architecture and roadmap documentation.

## 0.1.1 — Build tooling fix

Delivered:

- TypeScript/Vite config correction;
- explicit dev dependency installation guidance.

## 0.1.2 — Plex local configuration

Delivered:

- ignored `.env.local`;
- Plex connectivity check;
- real Continue Watching verified.

## 0.2 — Google TV discovery + pairing

Real-device validated:

- mDNS discovery;
- PIN pairing;
- certificate storage outside repo.

## 0.2.1 — Remote acknowledgement + repository preflight

Delivered:

- strict TypeScript fixes;
- handling for benign echoed Remote v2 key acknowledgements;
- hardened git ignores;
- repository safety check.

Real-device validation:

- HOME works.

## 0.2.2 — Playback-key investigation

Tested against Plex for Android TV:

- MEDIA_PLAY_PAUSE: delivered, no playback effect;
- MEDIA_PAUSE: delivered, no playback effect;
- DPAD_CENTER/OK: delivered, no playback effect.

Conclusion:
Google TV Remote v2 is useful for device/navigation control, but injected keys
are not a working Plex transport-control mechanism on this target.

Dependency finding:

- `@kud/androidtv-remote@0.1.2` pins vulnerable `protobufjs@7.6.4`;
- attempted npm workspace override did not replace it;
- advisory documented in SECURITY.md rather than forcing a breaking downgrade.

## 0.2.3 — First-commit cleanup

Plex Companion investigation:

- active Plex session exposes the Android TV's local address and client id;
- local TCP 32500 is open;
- `/resources` returns no Companion player resource;
- `/player/playback/pause` returns 404.

Conclusion:

Do not claim Plex Companion transport support on this development target.

Repository cleanup:

- remove experimental media-key aliases from supported Google TV commands;
- remove ineffective protobuf override;
- document accepted audit advisory;
- update roadmap around proven capabilities;
- prepare clean first commit.

Next:

- first Git commit;
- Google TV target picker/navigation UI;
- Plex Android app/deep-link launch experiment.

## 0.3 — Persistent Google TV navigation (candidate)

Real-device diagnostic before this patch:

- Plex Continue Watching works after server migration using the existing token.
- TV discovery succeeds on the repeater network; DHCP address changed and TV was paired again.
- Single-command connections were inconsistent; an intermittent CLI hang occurred.
- A persistent connection with a two-second post-ready wait and explicit SHORT key
  presses successfully navigated the Google TV launcher (RIGHT twice, LEFT, DOWN,
  UP, HOME). Foreground application was reported.
- OK previously revealed the controls in Plex; RIGHT previously advanced its playhead.

Candidate implementation:

- Gateway-owned persistent sessions with serialized key dispatch, bounded startup,
  idle disconnect, current-app observation, and no automatic replay of uncertain commands.
- Saved IPv4 target picker, including saved pairings not currently discoverable.
- 800x480 navigation panel (D-pad, OK, Home, Back, volume and mute).
- Existing Plex home, settings, and simulated idle screen retained.
- No dependency changes or credential migration; no new playback protocol claims.

Acceptance pending: full workspace tests/build, real-TV UI navigation, disconnect/reconnect,
volume control, and launcher/Plex context. The command response indicates dispatch,
not a verified on-screen effect. Automatic IP reassociation, in-app pairing, app links,
physical device integration and playback transport remain future work.

## 0.4 — Plex item launch (candidate)

0.3 acceptance: 7 tests, production build, gateway typecheck, repository safety and actual TV navigation passed. Commit 0c18330.

Real-TV link experiments: direct movie playback worked but started at zero; viewOffset and autoPlay were ignored. The libraries/unmatched details link opened the correct movie page.

Candidate: use the existing persistent session for both item actions; resolve the server identity in the gateway, validate item ID and action, and keep credentials out of the UI. Details is the primary action; start is explicitly from beginning. No resume or seek guarantee. Episode links and UI dispatch require real-device validation.

## 0.4.1 — Correct Plex television navigation (candidate)

0.4 build, typecheck, repository safety and all 10 unit tests passed locally.
Movies worked. Episode IDs sent to the movie details route produced incomplete
metadata and audio-only playback from that page. A real-TV diagnostic using
`unmatched/tv/<encoded series metadata path>` with the parent series ID
opened the correct full series details and playback via the remote worked.

This patch resolves the type and parent through the authenticated Plex metadata
endpoint, uses the TV-specific route for episodes, and labels the action Open
series on TV. Movie links are unchanged; direct start still targets the selected
episode, not its parent. Direct episode start remains unverified. Missing
metadata fails explicitly instead of falling back to the incorrect movie route.
Plex's internal Back history still accumulates; no speculative reset or blind
Back sequence is introduced. Direct resume offsets remain unsupported by tests.

## 0.4.2 — Two-step playback confirmation (candidate)

0.4.1 real-TV UI acceptance: series details loaded correctly, normal playback
worked and the user confirmed that OK resumes at the saved position. The
new primary action first sends the existing details link. Once dispatched,
it becomes Play / Resume (OK); the user verifies the visible playback focus
on the TV before pressing it. No timer-based OK, no assertion of page-ready
state, no unsupported seek API. The second action sends one ordinary OK and
opens the remote panel. Confirmation is scoped to the selected item and TV,
cleared on selection/target changes, errors and close. Direct start remains
separate. Plex Back history is unchanged.

## 0.5 — First physical Car Thing test

0.4.2 acceptance: all 13 tests, UI build, gateway typecheck and repository
safety passed. User verified the two-step playback workflow; Plex navigation
history still accumulates. Merged to main at 9ed7f7f.

Nocturne 4.1.4 on Car Thing: USB SSH reverse forwarding to the MacBook's
loopback Vite server and local Chromium CDP navigation enabled MediaThing
without replacing Nocturne or modifying kiosk startup. User confirmed the
same functionality as desktop, except the wheel obstructed touches near the
right edge (notably Back and Change TV).

## 0.5.1 — Wheel-safe touch layout (candidate)

Reserve the rightmost 12% of the UI width (96px at 800px) for physical wheel
clearance, including overlays and the dock. Enlarge header and close controls
to 44px. Apply consistently to the desktop preview and Car Thing. CSS only;
no protocol, gateway, dependency or device configuration changes. Final
clearance and touch usability require confirmation on the physical device.

## 0.5.2 — Physical wheel and buttons (candidate)

0.5.1 physical acceptance: controls can now be touched comfortably; user
finds margin generous but prefers to defer further layout tuning.
Nocturne 4.1.4 CDP input probe verified horizontal wheel detents of ±120,
Enter for dial press, Escape for Back, Digit1–4 for presets, KeyM for Settings.
The input adapter reuses existing UI button handlers: wheel focuses media or
modal buttons, dial selects focused items; in Remote it sends Left/Right and
OK. Back dismisses the topmost modal or sends TV Back in Remote. Presets 1–3
open Home, Remote, target picker; preset 4 reserved; M opens Settings.
Modal actions do not leak to the TV, repeated keydown is suppressed, and
in-flight remote commands are not queued/replayed. First input wakes simulated
sleep; a short wheel wake guard prevents stray detents. Physical backlight
control, long presses, full hardware deployment and Plex history remain open.
Standalone adapter strict typecheck and Chromium DOM fixture passed; full
workspace build and actual physical controls require acceptance.

## 0.5.3 — Hardware interaction and live Continue Watching (candidate)

0.5.2 hardware feedback: controls work, but fast wheel movement and Home
can lag, global shortcuts were blocked by dialogs, and the first OK could
only establish focus. Continue Watching did not reflect playback changes.

The candidate restores focus on modal entry and when a temporarily disabled
primary action becomes available. Presets and Settings switch the visible
screen/dialog through shared handlers; item dispatch blocks switching until
it settles. A synchronous command guard prevents duplicate item dispatch.
Idle activity is now a timestamp, not a React state update for every detent.
Artwork loading is lazy with async decoding. Home refreshes immediately on
entry and every 30 seconds while unobscured/awake, with no overlapping
refreshes and the old keyed cards retained during requests or failures.
Plex controls its own server-side progress update timing. Existing wheel
clearance, Back semantics and deliberate TV-command drop policy are retained.
Standalone adapter strict typecheck, Chromium DOM fixture and TS syntax checks
passed. Full workspace build and physical acceptance remain pending.

## 0.5.4 — Native display sleep (candidate)

0.5.3 hardware interaction accepted as sufficient by the user. Physical Car
Thing is running MediaThing through the existing USB SSH reverse tunnel;
Nocturne's original kiosk installation remains unchanged. Native display RPC
probe returned sleeping false → true → false, with auto brightness retained.
Actual backlight darkness and wake-on-input remain to be verified physically.

Use the Nocturne display get/sleep/wake RPCs only at the verified Car Thing
origin (127.0.0.1:15173), otherwise use software sleep. Retain 0/5/10/20-minute
idle settings; add Sleep now and a 900 ms settings-button hold. Consume the
wake action before resuming controls. Serialize native transitions, retry wake
once on failure, and retain the overlay when wake cannot be confirmed. Recover
an already-sleeping native display on page reload when the service is reachable.
No direct sysfs writes, persistent brightness changes, firmware edits, or new
dependencies. Full workspace build and actual backlight acceptance pending.

## 0.6.0 — Single-process deployment candidate

0.5.4 physical sleep/wake reported working on Car Thing; five-minute idle
sleep has not yet been explicitly observed. Preserve the wheel clearance and
physical controls. Full workspace checks should be run before committing.

Serve the built Vite UI and the existing API from one loopback-only gateway
process when MEDIATHING_SERVE_UI=1. No development server or HMR required.
Use port 5173 for the current USB tunnel so the device keeps the same origin
and native display integration. Only built index and flat known assets are
served; unknown API routes, arbitrary paths and escaping symlinks are refused.
No new dependencies, credential migration, firmware edits, or LAN exposure.
Actual standalone companion hardware and automatic startup remain future work.

## 0.7.0-dev.3 — BridgeThing native backlight candidate

User accepted the dev.2 wireless artwork and TV controls, with improved wheel
responsiveness. All tested physical controls worked; double pressing the rightmost
button returns to the BridgeThing launcher. Current gateway is still on MacBook.

BridgeThing hardware state and brightness commands operate locally. Preserve
previous mode/level in local recovery storage before dimming, read back the
requested state, restore on wake or subsequent MediaThing startup, retain recovery
on failure. First hardware trial uses 3% instead of persistent zero to keep a
recovery path visible. No changes to gateway runtime or dependencies. Full physical
blackout, wake behavior, power loss recovery and OMV deployment remain unverified.
