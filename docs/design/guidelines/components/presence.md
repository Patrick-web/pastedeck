# Presence

**Workflows:** W2, W6; also W1, W3, W9. **Issues:** #35 (stable device identity), #36 (direct vs relayed, can't connect), #33 (send to one device), #32 (per-device delivery, drawn on the trace by transfer.md). Device kind and renaming need small signalling additions (see [Content and data](#content-and-data)).

## Job

Shows who is in the room, whether each device can be reached and how, who you are, and lets you send to everyone (the default) or to one device. On the board, presence and recipient picking are the same control: the chip and the packages form one radiogroup.

## Anatomy

Presence is drawn by the room board ([15 §3](../15-visualisation.md#3-the-room-board)); this spec owns what each part means and how it behaves.

**Board** (both layouts; compact uses the dense variant):

```
 D1                          D2
┌──────────────┐            ┌──────────────┐
│ ▯ TEAL MAC   │────────────│ ▯ PIXEL 8    │   ② package: icon + NAME (uppercase, label face)
│ SENDING 40%  │      ┌─────┤ RELAYED      │   ③ state word (only when it says something)
└──────────────┘      │     └──────────────┘
          ═══════ ┌───┴───┐                     ④ trace (0/45/90°), lit in steps
                  │■ YOU  │  U1                 ① your chip: pin-1 square, "YOU", "→ ALL" / "→ TEAL MAC"
                  │ → ALL │                     
                  └───────┘
```

| # | Part | Meaning |
|---|---|---|
| ① | Your chip (U1) | You. Also the **Everyone** radio: inverse video when Everyone is the recipient; outlined otherwise. Line 2 says the recipient: `send.recipient-everyone` "→ ALL" or `send.recipient-one` "→ {DEVICE}" (shortened to 6 chars dense / 9 regular with "…") |
| ② | Package (D1–D8) | One other device. Reference designator D{n} in join order above it (silkscreen, `text-muted`). Square, 1.5 px `border-strong`, `surface` fill, kind icon + name shortened to fit |
| ③ | State word | Uppercase, `--pd-font-label`, tabular numbers: CONNECTING, CAN'T CONNECT, RELAYED, plus transfer words from transfer.md (WAITING, SENDING 40%, SENT, ARRIVED, FAILED, RECEIVING 40%) and LEFT / LEFT EARLY |
| ④ | Trace | Connection: solid = direct, dashed after the via = relayed, dotted ratsnest = connecting, none = can't connect |
| ⑤ | Via (RELAY) | Square pad with a lock on a relayed trace; tap opens a one-sentence popover (below) |

**Rail** (compact, timeline sheet at full stop): 64 px strip of square 44 px tiles across the top: Everyone (people icon), then one tile per device with its square avatar (kind icon or initial on the device's hue swatch, drawn locally). Selected tile = inverse video. Same radiogroup semantics as the board.

**Prototype gap:** the rail uses `PAvatar` (round avatar with a progress ring). Replace with square tiles: selection is inverse video, transfer state is a 4-segment stepped bar under the tile, connecting is a dashed tile border, can't connect a `danger` border.

**Device details** (sheet on compact, popover on expanded; from a device's menu): a dense [PList](list.md) of name, kind, link (Direct / Relayed / Connecting), joined at, and a row button "Send only to {device}".

## Content and data

| Value | Source |
|---|---|
| Device id | Stable per device, `localStorage` `pd.deviceId`, sent on join, unique per room (#35). Today a new id per socket |
| Avatar hue | `hash(deviceId) % 360`, quantised to 12 swatches; drawn locally (`src/room/avatar.ts`) |
| Initial | First grapheme of the name (`Intl.Segmenter`) |
| Device kind | `phone`, `tablet`, `laptop`, `desktop` from the UA (`src/room/device.ts`). **Needs a `kind` field in `join` and `PeerInfo`** (`shared/signaling.ts`), validated **(open)**, part of #35 |
| Default name | `{colour word} {kind word}` ("Teal Mac", "Amber iPhone"), colour words = `settings.hue.*`. Stored in `pd.deviceName` |
| Custom name | Settings or Rename (settings.md); 1–40 characters. **Needs a `rename` message** **(open)**, part of #35 |
| Name clashes | Later joiners get " 2", " 3", locally only |
| Link state | `room.state.peers`, `mesh.state.connected` (`src/room/session.ts`) |
| Direct / relayed | `getStats()` selected pair: `relay` on either side = relayed (#36) |
| Can't connect | Mesh retry state (#36): after 3 failed attempts (~30 s) **(open: number)**; reason `no-relay` when `welcome` had no TURN servers, else `blocked` |
| Recipient | `"everyone"` or a device id (#33) |
| Board order | Join order, at most 8; seat positions from the slot table in 15 §3 (`RoomStage.vue` `SLOTS`) |
| Room capacity | 8 (`worker/roomLogic.ts:5`) |

Check against: 8 devices at 320 px (dense board, names shortened); a 40-character name; emoji, Arabic (`dir="auto"`), combining marks; two iPhones; the bidi fixture as a name (controls stripped).

## States

### Per device

| State | Trigger | Package | Trace | State word | Copy (SR name gets the long form) |
|---|---|---|---|---|---|
| Connecting | Peer listed, link not open | Dashed border | Dotted ratsnest, 1 px | CONNECTING | `peer.connecting` |
| Connecting, slow | One attempt running 15 s | Dashed | Ratsnest | CONNECTING; the device menu gains Why? | `peer.help` "Why?" |
| Direct | Open, stats say host/srflx (#36) | Solid | Solid 2 px, `border` | none | `peer.direct` "Direct" (details only) |
| Relayed | Open through TURN (#36) | Solid | Solid to the via, dashed after it; via with lock | RELAYED | `peer.relayed` |
| Open, type unknown | Stats not read yet | Solid | Solid | none (never claim Direct without proof) | `peer.connected` "Connected" (details only) |
| Retrying | Link failed, mesh retrying | Dashed | Ratsnest | CONNECTING | `peer.retrying` (details) "Try {attempt} of 3" |
| Can't connect | 3 attempts failed (#36) | `danger` border | None | CAN'T CONNECT in `danger` | `peer.cant-connect` "Can't connect"; reasons in details: `peer.no-relay` "No relay available", `peer.blocked` "Network blocks it"; `app.try-again` "Try again" |
| Last seen (our socket down) | Shell `reconnecting` | Whole board at 0.45 opacity, not selectable | — | — | `peer.last-seen` (SR) "Waiting for the room" |
| Reconnecting (theirs) | Same id back within a 15 s grace (#35) **(open: server or client grace)** | Dashed, keeps its seat | Ratsnest | CONNECTING | — |
| Left | `peer-left`, no return in the grace | Dotted border, ghosted for ~2.6 s, then removed (fade in 3 steps) | Dimmed | LEFT, or LEFT EARLY in `danger` if a send to it failed | `peer.left` (SR) "{device} left" |
| Joined | `peer-joined` | Blinks inverse once (2 steps) | Drawn | — | `peer.joined` (SR) "{device} joined" |
| Transfer to/from it | In flight | Unchanged | Lit in steps (transfer.md) | Transfer words | `transfer.*` |

### Recipient

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Everyone (default) | Room opened | Your chip inverse, "→ ALL"; all packages normal | Pick a device | `send.recipient-everyone` "→ ALL" |
| Everyone, some unreachable | Devices connecting or can't connect | Same; those packages show their words; composer notes who'll miss it (composer.md) | — | — |
| One device picked | Tap its package or rail tile | That package inverse; others at 0.5 opacity (traces of idle ones at 0.35); chip outlined with "→ {DEVICE}" | Tap it again, tap your chip, or Esc → Everyone | `send.recipient-one` "→ {DEVICE}" |
| Picked device left | It leaves | Chip keeps "→ {DEVICE}"; Send disabled (composer.md); never widened to everyone silently | Tap your chip (Everyone) or another device | `send.recipient-gone` "{device} left" + `send.recipient-use-everyone` "Send to everyone" |
| Only one other device | 2 devices | Picking still works | — | — |

### Room-level

| State | Trigger | What the user sees | Copy |
|---|---|---|---|
| Alone | No other device | Your chip and the pairing card in its socket (pairing.md) | — |
| Count | Always | In the header status line (shell.md) | `room.status` "{n} devices · …" |
| Room full | 8 devices | "room full" in the status line; Add a device hidden | `peer.full` "Room full · {max} devices" |
| Offline | Shell offline | Board at 0.45 opacity | — |
| Your identity | Always | Your chip; your name in the details sheet and Settings | `peer.this-device` "You"; `peer.rename` "Rename" |

### Relay popover and Why?

- **Via tap** opens a popover (`surface-overlay`, 1.5 px `border-strong`, square, max 240 px) next to the via with one sentence and OK: `peer.relayed-detail` "No direct route on this network; still end-to-end encrypted." A click anywhere else closes it.
- **Why?** (can't connect) opens a sheet/dialog with a dense PList of symptom → fix, one line each: `peer.fix-no-relay` "Same Wi-Fi, or mobile data on the phone"; `peer.fix-blocked` "Try another network or a hotspot"; `peer.fix-vpn` "Turn the VPN off for a moment".

## Behaviour

1. **Order:** join order, stable (a device back within the grace keeps its seat). You are always the chip in the middle, never a package.
2. **Pick:** tap a package or tile → only that device. The same one again, your chip, or Esc → Everyone. The choice sticks for the session and always shows on your chip.
3. **Menu:** long-press, right-click or Shift+F10 on a package opens: Send only to {device}, Details, Why? (when it can't connect), Try again (when it can't connect). On your chip: Rename.
4. **Drop on a package (pointer):** sends to that device once; doesn't change the sticky recipient. Unreachable packages refuse the drop.
5. **Can't connect:** excluded from Everyone sends; Try again restarts the mesh's attempts for that device only.
6. **Rename:** opens a small dialog with one field; Enter saves, Esc cancels, empty restores the generated name.
7. **Joins and leaves** are announced politely; several within 2 s merge (`peer.joined-many` "{devices} joined"). No toasts: the board shows it.
8. **Tapping a moving marker** on a trace scrolls the timeline to that paste and outlines its card for 1.6 s (timeline.md).
9. No sounds or haptics for joins.

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Board | Dense: chip 76 px, packages 74–112 × 44 px, 13 px trace steps, no via word | Regular: chip 84–108 px, packages up to 140 × 50 px, 16 px steps, "RELAY" next to the via |
| Tall boards | Height > 1.15 × width: slots rotate (columns become rows) | — |
| Rail | At the timeline's full stop | Never |
| Details, Why? | Sheet | Popover / dialog |

| Aspect | Touch | Pointer |
|---|---|---|
| Targets | Packages, chip and tiles are ≥ 44 px always; the via has a 44 px hit area around its 22 px pad | Same; hover darkens a package border to `text` |
| Menu | Long-press (≈ 500 ms, cancelled by movement) | Right-click, Shift+F10 |
| Haptic on pick | Android `vibrate(10)` **(open)** | — |

## Motion

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Device joins (M1) | Package blinks inverse once (2 steps); trace drawn at once | `steps(2)`, 360 ms | Appears, no blink |
| Device leaves (M2) | Dotted border; after ~2.1 s fades out in 3 steps | `steps(3)`, 300 ms | Removed after the same delay, no fade |
| Our socket drops (M2) | Whole board dims at once | Instant | Same |
| Connecting (M5) | Nothing moves: dashed border + ratsnest + word | — | Same |
| Pick a device | Inverse swap; others dim | `--pd-motion-short` opacity | Instant |
| Arrival lands (M11) | Your chip blinks once (outline, 2 steps) | `steps(2)` | None |

## Accessibility

- The board's SVG is `aria-hidden`. Over it, the chip and packages are real buttons in a `role="radiogroup"` `aria-label="Send to"`, each `role="radio"` with `aria-checked`. Arrow keys move, Space/Enter picks. The rail is the same radiogroup.
- Chip name: "Everyone: send to all {n} devices. This is you, {name}."
- Package name: "{device}, {kind}, {link}{, state}", e.g. "Pixel 8, phone, relayed, still encrypted end to end, sending 40%". Gone packages are `aria-hidden` and `tabindex="-1"`.
- Via: a button "{device} is relayed. What does that mean?" with `aria-expanded`; the popover is `role="dialog"`.
- Moving markers are `aria-hidden` (the package name carries the state).
- Only join, leave and can't connect are announced (polite). Percentages are never announced.
- Shape and text always back up colour: dashed = connecting, dotted = left, `danger` border + word = can't connect.
- Names render with `dir="auto"`, bidi controls stripped.

## Acceptance checks

- `data-test="presence-everyone"` (the chip) has `aria-checked="true"` when a room opens.
- Clicking `data-test="peer"` for Teal Mac sets the recipient; the chip reads "→ TEAL MAC"; clicking it again or Esc returns to Everyone.
- Recipient stays the same after a send.
- When the picked device leaves, Send is disabled with `send.recipient-gone`; nothing goes to everyone without a tap.
- An open but unmeasured link shows no state word and no via.
- Fake stats with a `relay` candidate show RELAYED and a via; tapping the via shows exactly `peer.relayed-detail` and OK.
- After 3 failed attempts the package shows CAN'T CONNECT and has no trace; with `iceServers: null` the details give `peer.no-relay`.
- During shell `reconnecting`, packages stay mounted with `data-state="last-seen"`.
- A device that leaves shows LEFT, then its package is gone within 3 s.
- Two devices named "Mac" show "MAC" and "MAC 2".
- Every package and the chip have a hit area ≥ 44 × 44 px at every board size.
- No element in the board has `border-radius` > 0.
- Two joins within 2 s produce one merged announcement.
- Reduced motion: no blink and no fade animations on join, leave or arrival.
