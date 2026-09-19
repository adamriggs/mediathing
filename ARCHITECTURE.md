# MediaThing Architecture

## Product model

MediaThing separates **content sources** from **playback targets**.

A content source answers:

- What can I watch/listen to?
- What is in Continue Watching?
- What metadata/artwork belongs to an item?

A playback target answers:

- What television/player is available?
- What can it control?
- Can it launch applications?
- Can it accept selected media?

That permits combinations such as:

- Plex → Living Room Google TV
- Shared Plex → Samsung TV
- Plex → Vizio TV

## Runtime

```text
┌──────────────────────────────────────────┐
│ React + TypeScript + Vite UI             │
│ 800×480                                  │
│ Home / Continue Watching / Remote / Apps │
└────────────────────┬─────────────────────┘
                     │ HTTP + WebSocket
┌────────────────────▼─────────────────────┐
│ MediaThing Gateway                      │
│ auth / discovery / state / coordination │
└──────────┬─────────────────────┬─────────┘
           │                     │
   Content adapters       Playback adapters
           │                     │
         Plex            Google TV / Samsung
                         Vizio / future devices
```

The browser never talks directly to Plex or television protocols.

## Repository layout

```text
apps/
  ui/
  gateway/

packages/
  contracts/
  core/
  source-plex/
  device-google-tv/      planned
  device-samsung/        planned
  device-vizio/          planned
  platform-nocturne/     planned
```

## Why the gateway exists

The gateway owns:

- credentials;
- SSDP/mDNS discovery;
- TV pairing;
- persistent sockets;
- retries/reconnects;
- playback orchestration;
- artwork proxying;
- future credential storage.

## Playback coordinator

A future coordinator will accept something equivalent to:

```text
play(mediaItem, target)
```

and choose the adapter-specific strategy.

## Display sleep

Sprint 0.1 simulates sleep in the UI. `platform-nocturne` will later translate
the same preference to Nocturne's physical display sleep/wake messages.

## Hardware networking

The software architecture intentionally does not depend on the final portable
networking hardware. Development can run on the laptop while we compare a Pi
companion, ESP32-S3 USB/Wi-Fi bridge, or another Nocturne-supported option.
