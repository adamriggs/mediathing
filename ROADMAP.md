# MediaThing Development Roadmap

This is the living program-level roadmap. Sprint history stays separate.

## Working principles

1. Build end-to-end vertical slices before broadening integrations.
2. Keep content sources independent from playback targets.
3. Keep vendor protocols out of React.
4. Prefer capability detection over assuming all televisions behave alike.
5. Design toward handoff: another person should eventually authenticate their
   own services and pair their own TV without developer tools.
6. Target Car Thing's 800×480 display, dial, buttons, and touch.
7. Treat physical display sleep as a real power feature.
8. Record capabilities only after they have worked on real hardware.

---

## Delivery workflow

All future code changes from ChatGPT are delivered as ZIP patches.

Naming:

```text
mediathing-sprint-X.Y-short-description.zip
```

Each ZIP includes:

- `README-PATCH.txt` with exact apply/test commands;
- `MANIFEST.json`;
- only changed/new repository files.

Delivery artifacts are git-ignored. Durable history belongs in
`ROADMAP.md` and `SPRINTS.md`.

Normal loop:

```bash
cd ~/Documents/repos/mediathing
unzip -o ~/Downloads/mediathing-sprint-X.Y-....zip
git status --short

# Run README-PATCH.txt commands.
# Paste terminal output back before the next patch.
```

Rules:

- never include Plex tokens, Wi-Fi credentials, pairing secrets, or cookies;
- local secrets stay in ignored `.env.local`/credential storage;
- Google TV pairing certificates stay in `~/.mediathing/google-tv/`;
- dependency changes are called out explicitly;
- test/build after every patch;
- run `npm run repo:safety` before commits;
- patches stay narrowly scoped and reviewable.

---

# Phase 0 — Foundation
**Status: complete**

Delivered and validated:

- npm workspace;
- React/TypeScript/Vite 800×480 UI;
- Node/TypeScript gateway;
- normalized contracts;
- Plex adapter;
- real Plex Continue Watching;
- artwork proxy;
- mock mode;
- idle-screen preference;
- safe local Plex configuration;
- architecture + workflow documentation.

---

# Phase 1 — Google TV development target

## 1.1 Discovery + pairing
**Status: complete**

Real-device validated:

- `_androidtvremote2._tcp` discovery;
- target IP discovery;
- PIN pairing;
- durable certificate storage outside the repository.

## 1.2 Navigation/device control
**Status: partially complete**

Real-device validated:

- HOME.

Implemented for continued validation:

- Back;
- D-pad;
- OK;
- volume up/down;
- mute.

Not treated as supported:

- Remote v2 PLAY_PAUSE;
- Remote v2 explicit PLAY/PAUSE.

The real Plex Android TV player ignored all tested injected playback keys even
though the Remote v2 channel delivered commands successfully.

## 1.3 Plex playback path
**Status: needs a different strategy**

Real-device findings:

- Plex server sees the Android TV session and its playback state;
- Android TV local HTTP port 32500 is open;
- `/resources` returns an empty container;
- `/player/playback/pause` returns HTTP 404;
- Plex Companion is therefore not usable as a local transport-control channel
  on this player configuration.

Next strategy:

1. use Google TV Remote v2 app links to launch Plex;
2. prototype Plex Android deep links that start/resume a selected library item;
3. preserve Plex `/status/sessions` as now-playing/state observation;
4. solve pause/seek independently rather than blocking item launch.

## 1.4 MediaThing target UI
**Status: next after first commit**

- expose paired targets through gateway;
- target picker;
- on-screen navigation remote;
- current-app state;
- app launching.

---

# Phase 2 — Continue Watching → Google TV

Primary acceptance target:

1. browse real Plex Continue Watching on MediaThing;
2. select the Bedroom TV;
3. select an item;
4. MediaThing launches Plex on the TV and starts/resumes that exact item.

The Android TV Remote v2 library supports application/deep-link launching, and
current Plex Android TV clients have working media deep-link forms. This path
is now the primary experiment.

Playback transport controls can follow after launch/resume works.

---

# Phase 3 — Additional TV adapters

## Samsung
**Priority 2**

The intended gift recipient uses Samsung.

Explore:
- local control where available;
- SmartThings integration where appropriate;
- navigation/volume/power capability matrix;
- app/input launching;
- nondeveloper pairing/onboarding.

## Vizio
**Priority 3**

Prototype:
- SmartCast SSDP discovery;
- pairing;
- authenticated remote commands;
- Wake-on-LAN limitations;
- input/app behavior;
- capability normalization.

## Later
- Roku
- Cast
- LG
- other targets

---

# Phase 4 — Rich MediaThing home

Candidate modules:

- Continue Watching;
- Recently Added;
- Now Playing;
- favorite apps;
- target picker;
- source picker;
- search.

---

# Phase 5 — Nocturne integration

Create `platform-nocturne`.

Map:
- rotary dial;
- dial press;
- preset buttons;
- settings button;
- touch;
- lock;
- physical display sleep/wake;
- playback-driven wake.

Sleep choices:
- Never
- 5 minutes
- 10 minutes
- 20 minutes

---

# Phase 6 — Portable appliance hardware

Evaluate after software requirements are known:

- Pi Zero-class companion;
- compact ESP32-S3 USB/Wi-Fi companion;
- measured Car Thing active/sleep current;
- battery;
- charging;
- dock vs USB-C;
- enclosure depth;
- thermals.

Parts-planning note:

- acquire a few compact ESP32-S3 boards when ordering later IoT enclosure parts;
- one may eventually replace the full-size spectrum-analyzer dev board;
- another can support MediaThing portable-network experiments.

---

# Phase 7 — Handoff / productization

- first-run setup;
- Wi-Fi onboarding;
- Plex authentication;
- server picker;
- TV discovery/pairing;
- target defaults;
- credential reset/factory reset;
- updater/recovery;
- friendly offline/error states;
- no developer computer required.

---

# Current device matrix

| Platform | Role | Priority | Status |
|---|---|---:|---|
| Google TV | development playback target | 1 | discovery/pairing/Home validated |
| Samsung TV | gift-recipient playback target | 2 | planned |
| Vizio SmartCast | additional real target | 3 | planned |
| Plex Media Server | first rich content source | 1 | Continue Watching + sessions working |
| Nocturne Car Thing | final UI/hardware platform | 1 | installed; integration later |

## Revised sequence — wireless MediaThing

BridgeThing phone-tunneled networking, authenticated private LAN API, real Plex
Continue Watching, bounded artwork and Google TV navigation are hardware-verified
by the user. Existing wheel and buttons work, with improved responsiveness.

Next sequence:
1. Native BridgeThing screen dim/wake and brightness recovery (full blackout only
   after recovery is verified); preserve Nocturne and desktop behavior.
2. Always-on gateway on OMV, credentials outside the repository, startup/recovery.
3. Apps screen: capability-aware launch and existing universal remote navigation.
4. Test direct playback commands separately in each streaming app; do not claim
   unsupported transport control or assume access to private watchlists.
5. Investigate provider-specific item deep links and non-interruptive discovery;
   future idea: browse or stage the next title while current TV playback continues.
6. Samsung adapter, then Vizio and other playback targets.

Retain known issues: Plex navigation history accumulation, TV HOME does not wake
standby on the tested setup, and BridgeThing may need the companion opened after
power cycling. Do not send blind Back sequences. Phone dependency remains.
