# Building the circuit board UI

The prototype in `src/prototype/` (Orbit, circuit board drawing, terminal themes; deleted once built, see commit `394d64c`) became the real app. Decided 2026-12-04: one look everywhere, no platform-native skins. The design rules are in `docs/design/guidelines/`.

## What the real app lacks today

| Needed by the design | Today | Change |
|---|---|---|
| Who sent a paste; when it arrived | Pastes carry neither | The mesh knows the sending peer: `onPaste(paste, from)`; the timeline stamps the time |
| Your own pastes in the timeline | Only received pastes are listed | A timeline store keeps sent and received entries |
| Progress per device, sending and receiving | One averaged number when sending; incoming `Progress` has no sender | Per-peer progress callbacks; `Progress.from` |
| Send to one device | Always everyone | `send(paste, { to })` |
| Relayed connections | Not detected | `getStats()` on each connection: the selected pair uses a `relay` candidate |
| Themes, fonts, square corners | Tailwind + `--base-hue` | `src/design/theme.ts` + `base.css`; Tailwind removed at the end |

## Contract between the engine and the UI

`src/timeline/types.ts` (written first, so both sides build against it):

- `TimelineEntry`: `id`, `paste` (`ListedPaste`), `from` (`"me"` or a peer id), `fromName`, `at` (ms), `to` (`"everyone"` or a peer id), `delivery` (own entries: per peer id `{ state: "waiting" | "sending" | "sent" | "failed", bytes, total }`).
- `Arrival`: an incoming transfer in flight: `id`, `from`, `name`, `size`, `received`, `failed`.
- `RoomSessionState` gains `relayed: string[]`.
- `RoomSession.send(paste, onProgress?, options?)` with `options.to` and `options.onPeerProgress(peerId, bytes, state)`.

## Order of work

1. Foundation: theme system, fonts, base CSS, UI parts (icon, list, QR, avatar, meter). One look, black and white by default.
2. Engine (test first): sender ids, per-peer progress, send to one device, relay detection, timeline store.
3. Room screen: header, circuit board, timeline (sheet on compact, column from 840 px), composer, pairing / empty room, start screen with Rejoin.
4. Event screens: host (panel, posts, projector), attendee, projector.
5. Settings: theme picker (Mono default, Phosphor, Amber, Paper, Signature colour), device name.
6. Remove the old components, Tailwind, animate.css; delete the prototype once nothing points at it. Done 2026-12-04: the prototype's decisions live in the real screens and in `docs/design/guidelines/`.
