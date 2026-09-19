# MediaThing

MediaThing is an experimental, portable media-control surface built around the
Spotify Car Thing running Nocturne.

The product direction is broader than a Plex remote:

- browse rich content sources such as Plex without first opening the TV app;
- select a playback target independently from the content source;
- control Google TV, Samsung, Vizio, and other targets through adapters;
- run the main UI as an 800×480 React/Vite application suitable for Chromium
  on Nocturne;
- keep protocol discovery, credentials, pairing, and orchestration in a local
  gateway rather than in the browser;
- later support real display sleep/wake through the Nocturne platform adapter.

## Sprint 0.1

This bootstrap sprint proves the first complete vertical slice:

**React UI → MediaThing Gateway → Plex → Continue Watching**

The Plex token remains in the gateway. It is never sent to the browser.

## Requirements

- Node.js 20+
- npm
- a Plex Media Server reachable from the development computer
- a Plex authentication token for the first development stage

## Install

MediaThing requires development dependencies for TypeScript, Vite, tests, and
the local development server.

```bash
npm install --include=dev
cp apps/gateway/.env.example apps/gateway/.env.local
```

The explicit `--include=dev` is intentional. It keeps installation reliable on
development machines where `NODE_ENV=production` or npm's `omit=dev` setting is
already configured globally.

Edit `apps/gateway/.env.local`:

```dotenv
PLEX_URL=http://YOUR-PLEX-SERVER:32400
PLEX_TOKEN=YOUR_TOKEN
PLEX_MOCK=false
```

Then:

```bash
npm run dev
```

Open:

- UI: http://localhost:5173
- gateway health: http://localhost:8787/api/health

The UI is intentionally constrained to the Car Thing's 800×480 design target.

## Mock mode

If Plex configuration is not ready yet:

```dotenv
PLEX_MOCK=true
```

The gateway will return local sample Continue Watching data so the UI can be
developed independently.

## Current screen-sleep behavior

Sprint 0.1 includes a UI-level idle sleep preference:

- Never
- 5 minutes
- 10 minutes
- 20 minutes

In desktop development it blacks out only the application and wakes on click,
touch, keypress, or pointer movement.

The later `platform-nocturne` adapter will map the same preference to
Nocturne's actual `device.display.sleep` / `device.display.wake` messages so
the physical backlight can turn off without persisting a zero brightness.

See `ROADMAP.md` and `ARCHITECTURE.md`.
