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
