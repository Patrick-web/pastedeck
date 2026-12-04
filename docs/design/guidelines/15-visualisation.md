# Visualising the room

**Status:** Phase 1 draft, December 2026.
**Read with:** [principles](10-principles.md) (especially 1, 3 and 6), [adaptation](11-adaptation.md), [motion](13-motion.md) (moments cited as M1…M22), and the component specs for [presence](components/presence.md), [transfer](components/transfer.md), [pairing](components/pairing.md) and [events](components/events.md), which own the exact states and copy. Research is cited as (inventory §n), (PR §n) and (analogues §n / A#).

This doc decides **how the room, the people in it, transfers, privacy and events are shown**. It gives two versions:

- **Restrained native** (§2): for the `ios`, `android`, `mac` and `windows` skins. Familiar parts: a presence row, avatar rings, delivery chips.
- **Signature** (§3): the "table", for the `signature` skin. It shows the *same states* with a stronger picture. Two alternatives follow in §4, with a recommendation in §5.

Both versions read the same data and show the same states. Signature changes the picture, never the workflow ([principle 5](10-principles.md#5-one-product-several-skins)).

---

## 1. What has to be visible

| Thing | What the user must be able to tell | Data (today, or the issue that adds it) | Honesty rule |
|---|---|---|---|
| **The room** | Which room I'm in; how another device gets in | Four-word code (`shared/roomCode.ts`); QR (needs a room QR, inventory §6) | The code is shown in full; never "nearby devices" (analogues X1) |
| **People** | Who's here, which one is me, what kind of device each is | `room.state.peers`, device name from the user agent (`src/room/device.ts`), avatar (`src/room/avatar.ts`) | Device names are what the device says it is. Stable identity across reconnects is a prerequisite (inventory §7.4) |
| **Connection per device** | Can I reach it now, and how | Link open or not (`mesh.state.connected`); direct vs relayed needs `getStats()` (#36, inventory §2.2) | "Direct" only when the selected candidate pair has no `relay` candidate. Until stats are read, say "Connected", nothing more |
| **Transfers** | Where my thing is; what's coming to me; from whom | Outgoing progress (`sendFiles`), per device once per-peer sending exists (framing §9 Q3); incoming `Progress` (`src/transfer/receive.ts`) | "Sent" = handed over. "Arrived" needs an acknowledgement (#32). No progress shown without real bytes behind it |
| **Privacy** | That pastes go straight to the other devices, encrypted (or through a relay that can't read them), and nothing is kept | Rooms: WebRTC data channels (DTLS); events: encrypted in the host's browser, stored until expiry (framing §1) | Say exactly what's true for rooms *and* for events. Events **are** stored (encrypted); never draw them as direct |
| **Events** | The host: is it working, how many are here, when does it end. Attendees: what's new, until when | `count`, `state`, `expiresAt` (inventory §2.7, §2.8) | Attendees are anonymous; show counts, never names |

---

## 2. Restrained native version

### 2.1 Presence row (compact) and device list (expanded)

```
Compact, room header                         Collapsed on scroll
┌──────────────────────────────────────┐     ┌──────────────────────────────────────┐
│ maple river tiger cloud          ⋯   │     │ maple river tiger…   (P)(M)(i) +1  ⋯ │
│ (P)      (M)      (i)  (+)           │     └──────────────────────────────────────┘
│ Pixel 8  MacBook  iPad  Add          │
│ Direct   Relayed  Conn…              │
└──────────────────────────────────────┘

Expanded, sidebar
┌───────────────────────┐
│ maple river tiger     │
│ cloud            [QR] │
│                       │
│ This device           │
│ (Y) Amber iPhone      │
│     iPhone · You      │
│                       │
│ In this room          │
│ (P) Pixel 8           │
│     Android · Direct  │
│ (M) MacBook           │
│     Mac · Relayed  ⓘ  │
│ (i) iPad              │
│     iPad · Connecting │
│                       │
│ [+ Add a device]      │
└───────────────────────┘
```

- **You are never in the compact row** (you can't send to yourself, [presence](components/presence.md#behaviour)); in the sidebar you're the top row, labelled `peer.this-device` "You" (analogues A3, "You are known as").
- Order: others by join time (in the sidebar, you first). Order never encodes distance or signal strength (we don't know either).
- **(+) Add** opens the pairing sheet (QR + four words) at any time, not only in an empty room.
- Compact shows the state word under each name while it's interesting (connecting, relayed, sending), then hides it once the link has been direct and idle for 5 s; the ring and icon still show it. Medium and expanded always show it.
- Collapsed: stacked avatars with a "+n" count (M22). Rings stay visible on the stacked avatars.
- In expanded, each device row is a **drop target** (send to that device only, [11 §3](11-adaptation.md#expanded-tablets-desktop)).

### 2.2 Avatar anatomy and rings

```
     ╭───╮       ring: connection or transfer state
    ( P  )◰      ◰ device-kind badge (phone, tablet, laptop, desktop)
     ╰───╯
    Pixel 8      name (device name; `peer.this-device` "You" for this device in the sidebar)
    Direct       state word (§2.1 rules)
```

The **ring** carries state, always backed by an icon or word ([17 §5](17-accessibility-performance.md#5-colour-and-state)):

| State | Ring | Badge / word | Motion |
|---|---|---|---|
| Connecting (first attempts) | Dashed, `textSecondary` | `peer.connecting` "Connecting…" | Slow rotation, max 5 s per attempt (M5) |
| Still connecting / unreachable | Dashed, static | Warning icon; `peer.slow` "Still connecting…" / `peer.cant-connect` "Can't reach {device}" | None |
| Connected, type not known yet | Thin solid, `border` | `peer.connected` "Connected" | None |
| Direct | Thin solid, `border` | `peer.direct` "Direct" | None |
| Relayed | Thin solid, `border`, plus a small relay glyph (two short arcs through a dot) on the ring | `peer.relayed` "Relayed", tap ⓘ for the explanation (§2.4) | None |
| Sending to it | Determinate arc in `accent`, clockwise from 12 o'clock | `transfer.sending` "Sending to {devices} · {percent} %" | Fill (M8) |
| Receiving from it | Determinate arc in `accent`, counter-clockwise, with a small inward arrow badge | `receive.receiving-from` "Sending you a file" | Fill (M10) |
| Arrived | Completes, one pulse, fades | — (the paste's chip says it) | M9 |
| Failed | Arc stops, turns `danger`, warning badge | Word from the failure (`transfer.peer-left`…) | None |
| Sent something just now | One ring flash in the avatar's hue | — | M11 |

Rules:
- **Direction is shape, not only colour:** outgoing arcs run clockwise with no badge; incoming arcs run counter-clockwise with an arrow badge.
- **The avatar's hue identifies; the ring states.** The ring is never drawn in the avatar's hue, so a red avatar never reads as an error.
- One ring at a time. If a device is both sending and receiving, the ring shows the **outgoing** transfer and the badge shows the incoming one; the device details sheet lists both.

### 2.3 Delivery chips on pastes

Each paste *you* sent carries one chip under it (analogues A8: WhatsApp's "delivered to everyone" model, in words instead of ticks, O3):

| Situation | Chip | Tap |
|---|---|---|
| Sending to one device | `transfer.sending` "Sending to {devices} · {percent} %" (e.g. "Sending to MacBook · 40 %") + progress | Cancel (when cancel exists, inventory §6) |
| Sending to everyone | `transfer.sending` (e.g. "Sending to 3 devices · 40 %") | Opens delivery details |
| Handed over, no acknowledgement yet | `transfer.sent` "Sent to {devices}" (neutral) | Details |
| All acknowledged | `transfer.arrived-all` "Arrived on all # devices" ✓ / `transfer.arrived` "Arrived on {device}" ✓ | Details |
| Some acknowledged | `transfer.arrived-some` "Arrived on {arrived} of {count} devices", plus the waiting device's reason | Details |
| Failed for some | `transfer.failed` "Didn't arrive on {device}. Send again?" (warning icon) | Send again (`transfer.retry`) for that device only (inventory §6) |
| Waiting because not connected yet ([transfer](components/transfer.md): nothing is skipped; the paste waits for the device) | `transfer.device.connecting` "Connecting to {device}…" | Cancel, or let it go when it connects |

**Delivery details** (sheet on phones, popover on desktop): one row per device in the room when it was sent: avatar, name, state word, time. This is the only place with per-device detail; the chip summarises.

Received pastes carry a **sender line** instead: `timeline.from` "{device} · {time}" (framing §7.4).

### 2.4 Direct and relayed, said honestly

[Principle 3](10-principles.md#3-say-whats-true) and A15.

| What the code knows | What we show | Copy |
|---|---|---|
| Link open, `getStats()` not read yet | Connected | `peer.connected` "Connected" |
| Selected pair: both candidates `host`, `srflx` or `prflx` | Direct | `peer.direct` "Direct" · details: `peer.direct-detail` "Connected directly. Pastes go straight to {device}, encrypted." |
| Either candidate is `relay` | Relayed, neutral tone, never warning colours | `peer.relayed` "Relayed" · details: `peer.relayed-detail` "Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end." |
| Room handed out no TURN servers and a link won't open | Unreachable, with the reason | `peer.cant-connect` with the reason `peer.no-relay` "Your networks don't allow a direct connection, and no relay is available right now." (inventory §7.5) |

- Re-read stats after an ICE restart or a link reopening, and update the word without animation.
- "Relayed" is **not a failure**. It gets a neutral glyph and word, no warning icon, no `danger`/`warning` colour.
- Never use "peer", "TURN", "WebRTC" or "ICE" in the UI ([voice](10-principles.md#voice)).

### 2.5 Privacy made visible

Privacy is shown where a person would wonder about it, once, in plain words. No padlock wallpaper.

| Where | What | Copy |
|---|---|---|
| Pairing view and Add sheet, under the four words | Who can join | `pairing.who-can-join` "Only devices with these four words can join." |
| Room menu → About this room | What's kept | `room.nothing-kept` (decision-5 wording in [16-content](16-content.md#room): pastes go straight to the other devices, encrypted, or through a relay that can't read them; nothing is stored) |
| Device details | How this link travels | `peer.direct-detail` / `peer.relayed-detail` (§2.4) |
| First relayed link in a session | The one-time explanation, inline in the device's row (not a dialog) | `peer.relayed-detail` |
| Event, host and attendee | Stored, encrypted, until when | `event.attendee.privacy` "Encrypted on the host's device. The server stores it but can't read it." plus the expiry line |
| Event file download | Where decryption happens | `event.attendee.decrypting` "Decrypting on this device…" |

Never show a cloud, a server stack or an upload arrow for room transfers. For events, show the storage honestly (§2.6).

### 2.6 Event mode, native

```
Host presenter view (projected)               Attendee feed (phone)
┌────────────────────────────────────────┐    ┌─────────────────────────────┐
│                                        │    │ Event · Live · 42 connected ⋯│
│   ┌──────────┐   pastedeck.example/e/… │    │ Kept until 7 days after end │
│   │  ▄▄ ▄ ▄  │                         │    ├─────────────────────────────┤
│   │  ▄ ▄▄ ▄  │   Scan to get the       │    │ 1 new post ↑                │
│   │  ▄▄▄ ▄▄  │   slides and links      │    │ ┌─────────────────────────┐ │
│   └──────────┘                         │    │ │ ↗ github.com/…   Open  │ │
│                 42 connected           │    │ │ 2 min ago               │ │
│ ────────────────────────────────────── │    │ └─────────────────────────┘ │
│  Latest: slides.pdf · 4.2 MB           │    │ ┌─────────────────────────┐ │
└────────────────────────────────────────┘    │ │ ▤ slides.pdf  Download │ │
                                              │ └─────────────────────────┘ │
                                              └─────────────────────────────┘
```

- **Presenter view:** QR, short link and the count, large; the latest post as one line at the bottom (`event.host.presenter-latest`, crossfade, M20). Never the host link (framing W7).
- **Count:** `event.host.presenter-count` "{count} connected", updated at most once a second, crossfade (M20). A static `success` dot next to "Live" says the event is running; it doesn't pulse.
- **Attendee header:** `event.attendee.title` "Event", then `event.attendee.live` "Live · {count} connected" and, while live, `event.attendee.expiry-live` (no deletion date yet: the timer starts when the event ends, [events](components/events.md)). After the end: `event.attendee.ended` and `event.attendee.expiry-ended`, a date, not a ticking countdown. Within the last hour, `event.attendee.expiry-soon` "Deleted in {minutes} min. Download what you need now." updates once a minute.
- The storage is visible: an event post's details say `event.attendee.privacy` (§2.5).

---

## 3. Signature: the table

### 3.1 The idea

**The room seen from above, as a table.** Devices sit around its edge as **seats**. Your composer is your **hand**. Sending **deals a card** from your hand across the table to a seat, or to the **centre**, which means everyone. A transfer is the card travelling along a **line** that fills as the bytes go. A direct link is a straight line; a relayed one bends through a small labelled **relay point**. Cards that arrive **land in front of the seat**. A device that leaves **fades from its seat**. An **empty table is the pairing view**: the QR code and four words lie in the centre.

Why it works for Paste Deck:
- It answers the three questions of [principle 1](10-principles.md#1-the-other-screen-is-the-point) in one picture: who's at the table, where my card is, what landed in front of me.
- Every part maps to a native part: **seat = avatar**, **line = ring**, **card in front of a seat = delivery chip**, **centre = "everyone"**. One component contract, a different picture ([principle 5](10-principles.md#5-one-product-several-skins)).
- The gap between "sent" and "arrived" is visible without words: the card waits at the edge of the seat until the device confirms, then lands (§3.4).

**What the table isn't:** a map. Seat positions are join order, not where devices are in the real world. Nothing on the table suggests distance or proximity (analogues X1).

### 3.2 Anatomy

**Compact (phones).** The table lives in the room header, above the timeline. Your seat is drawn at the table's bottom edge as the hand's stand-in, so cards travel *inside the table* and never across the timeline.

```
┌──────────────────────────────────────┐
│ maple river tiger cloud          ⋯   │  room name
│ ╭──────────────────────────────────╮ │
│ │ (P)            ▭              (M)│ │  seats on the rim; ▭ = centre pile
│ │ Pixel 8      ╱   ╲         MacBook│ │  lines from your seat
│ │            ╱       ╲             │ │
│ │ ▭▭       ╱    ◇Relay ╲        ▭  │ │  ▭ piles in front of seats
│ │        (You)━━━━━━━━━━━━━╯       │ │  your seat = hand's stand-in
│ ╰──────────────────────────────────╯ │  table ≈ 176 px tall
├──────────────────────────────────────┤
│ Timeline (scrolls)                   │
│  From Pixel 8 · 2 min ago            │
│  ┌──────────────────────────────┐    │
│  │ https://…                Open│    │
│  └──────────────────────────────┘    │
├──────────────────────────────────────┤
│ [+] [ your hand: paste or type… ][⇧] │  composer = the hand
└──────────────────────────────────────┘
```

On scroll, the table collapses to a 56 px **rail**: seats in a row with rings, exactly the native collapsed presence row (§2.1, M22). Lines become rings, piles become chips. The timeline is never covered.

**Expanded (tablets, desktop).** The table takes the sidebar slot, widened to 360 px (Signature only), and is taller. The composer stays under the timeline ([11 §3](11-adaptation.md#expanded-tablets-desktop)); your seat on the table is still the hand's stand-in.

```
┌─────────────────────────────────┬────────────────────────────────────┐
│ maple river tiger cloud     ⋯   │ Timeline                           │
│ ╭─────────────────────────────╮ │                                    │
│ │      (M)          (i)       │ │  From MacBook · just now           │
│ │    MacBook       iPad       │ │  ┌──────────────────────────────┐  │
│ │      ▭  ╲        ┊ ▭        │ │  │ const x = …             Copy │  │
│ │ (P)      ╲       ┊       (W)│ │  └──────────────────────────────┘  │
│ │ Pixel 8   ╲  ▭▭  ┊     Win PC│ │                                    │
│ │ ▭▭         ╲    ┊        ▭  │ │  You · Arrived on all 4 devices ✓  │
│ │             ╲   ┊            │ │  ┌──────────────────────────────┐  │
│ │              (You)           │ │  │ ▤ notes.md                  │  │
│ ╰─────────────────────────────╯ │  └──────────────────────────────┘  │
│ Only devices with these four    ├────────────────────────────────────┤
│ words can join.  [Add a device] │ [+] [ paste or type…        ] [⇧]  │
└─────────────────────────────────┴────────────────────────────────────┘
  ┊ = iPad still connecting (dashed seat, no line yet)
```

- Seats are real buttons over the drawing (§3.9). On desktop, **a seat is a drop target**: drop a file on a seat to send to that device; drop on the centre to send to everyone ([11 §3](11-adaptation.md#expanded-tablets-desktop)).
- The table surface uses Signature's `surface` tinted by the hue, with the soft hue-tinted shadow from [12 §5](12-tokens.md#5-space-shape-size). Lines use `textSecondary` at rest and `accent` while filling.

### 3.3 Seats, from 2 to 8 devices

You are always at 6 o'clock. The others sit on an arc centred on 12 o'clock, evenly spaced, in join order clockwise:

| Other devices | Arc span | Clock positions |
|---|---|---|
| 1 | — | 12 |
| 2 | 60° | 11, 1 |
| 3 | 120° | 10, 12, 2 |
| 4 | 180° | 9, 11, 1, 3 |
| 5 | 240° | 8, 10, 12, 2, 4 |
| 6 | 240° | every 48° from 8 to 4 |
| 7 (room full) | 240° | every 40° from 8 to 4 |

Span = min(240°, 60° × (n − 1)). The table is an ellipse; seats sit on its rim.

```
2 devices (you + 1)        4 devices (you + 3)          8 devices (you + 7, full)
╭───────────────╮         ╭──────────────────╮          ╭───────────────────────╮
│      (A)      │         │ (A)   (B)   (C)  │          │  (C)  (D)  (E)  (F)   │
│       │       │         │   ╲    │    ╱    │          │(B)                 (G)│
│       │       │         │     ╲  │  ╱      │          │                       │
│     (You)     │         │      (You)       │          │(A)                    │
╰───────────────╯         ╰──────────────────╯          │        (You)          │
                                                        ╰───────────────────────╯
```

| Seat size | Compact | Expanded |
|---|---|---|
| Avatar | 40 px (44 px hit target) | 48 px |
| Name under the seat | 1–4 others: name, truncated to 10 characters. 5–7: initial and device badge only; name on tap and in the accessible name | Always, truncated to 14 characters |
| State word | Only while not idle (connecting, relayed, sending) | Always |

When a seat empties, the others glide to their new positions along the rim (FLIP `translate`, `motion.spring`, M2). When the room is full, `peer.full` "Room full: {max} devices, the most a room can hold." appears under the table; no extra seat is drawn.

### 3.4 Dealing, travelling, landing

**Sending to one device.** Send (or drop on a seat) → a card the size of a playing card's corner (24 × 32 px compact, 32 × 44 px expanded), showing the paste's type icon, leaves your seat. A line is drawn from your seat to the target seat.

| Phase | What happens on the table | What it means |
|---|---|---|
| Dealt | The card leaves your seat (`motion.spring`, `motion.short`) and sits at the start of the line | The send started (M7 runs in the timeline at the same time) |
| Travelling | **The card's position on the line equals the fraction of bytes sent.** The line behind it fills with `accent` | Real progress (M8). Text pastes are one message, so the card crosses in one spring (`motion.medium`) |
| Sent, not yet confirmed | The card stops at the end of the line, just outside the seat, and stays still | Handed over; waiting for the device to confirm (principle 3). No spinner, no loop |
| Arrived | The card drops into the pile in front of the seat (`motion.spring`); the line fades (`motion.medium`) | Acknowledged (#32), "Arrived on MacBook" (M9) |
| Failed | The unfilled part of the line disappears; the card slides back to your seat and turns over to show a warning icon; the seat gets a warning badge | The timeline item says why and offers Send again |

**Sending to everyone.** The card goes to the **centre** first (`motion.medium`), then one line per connected seat fans out from the centre. Each line fills with *that device's* progress, and a copy of the card travels along each. Seats still connecting get a dashed stub instead of a line, and the chip says `transfer.device.connecting` (§2.3). The centre keeps a pile of what was sent to everyone.

**Receiving.** A card appears at the sender's seat and travels along a line towards your seat, with the same rule (position = fraction received, M10). When it's complete and passes `readIncomingPaste`, it drops into your seat and the paste appears in the timeline (M11). The sender's seat flashes once when it starts (rule 2 of [13 §1](13-motion.md#1-principles)).

**Direct and relayed lines.**

```
Direct                          Relayed
(You)━━━━━━━━━━━━━━━━━(M)       (You)━━━━━━━╮
                                            ◇ Relay ⚿
                                (M)━━━━━━━━━╯
```

- **Direct:** a straight line.
- **Relayed:** the line bends through a **relay point**, a 12 px diamond pushed out from the midpoint towards the table's rim, labelled `peer.relayed` "Relayed" with a lock glyph. The card follows the bend. Tapping the point (or the seat) shows `peer.relayed-detail`
- **Not known yet:** a straight line in `border` colour with no label. If stats then say relayed, the line bends once (`motion.medium` + `motion.easeStandard`) and the label fades in.
- **Connecting:** no line, dashed seat outline (M5). **Unreachable:** warning badge on the seat; tapping it opens the troubleshooting sheet.

**Leaving.** The seat fades (`motion.medium`, M2), its pile fades with it, and any card still on its line turns into the failed state first, so the user sees what was lost before the seat goes.

### 3.5 Many cards

The table shows **what's happening now and a short memory**, not the history; the timeline is the history.

| Rule | Value |
|---|---|
| Lines at once | One per seat per direction. A second paste to the same seat while one is travelling joins the same card ("2 files"), and the line shows their combined progress |
| Cards travelling at once | Up to 4 move. Beyond 4 active lines, cards stay at the start of their lines and only the lines fill (less motion, same information) |
| Pile in front of a seat | At most 3 card backs, fanned, plus a count ("+12"). It counts what was exchanged with that device in this session |
| Centre pile | Same: 3 cards and a count |
| Pile tap | Scrolls the timeline to the latest paste exchanged with that device **(open: or filters the timeline to that device?)** |
| Ageing | Piles don't animate or fade over time (idle screens are still) |

### 3.6 Reduced motion and low-end devices

| Situation | What changes | What stays |
|---|---|---|
| **Reduced motion** | Cards don't travel: they fade out at the start and fade in at the destination (≤ 150 ms). Seats fade instead of gliding. No springs. No bend animation | Lines still fill with real progress. The card still sits at the seat's edge between "sent" and "arrived" |
| **Low-end mode** ([13 §9](13-motion.md#9-performance-rules) P5) | No card travel; no shadows; lines are plain SVG strokes with no blur or glow; the table is drawn once and only lines and seat states repaint | Everything shown in reduced motion |
| **Large text** (root text scale ≥ 150 %) or a viewport under 340 px | The table is replaced by the native presence row (§2.1), skinned with Signature tokens. Names and states can't fit around an ellipse at that size | All states, through the native parts |
| **Hidden tab** | Nothing animates; on return, every card is shown where it is now, with no replay | — |

### 3.7 The empty table is the pairing view

```
╭──────────────────────────────────╮
│                                  │
│         ┌────────────┐           │
│         │ ▄▄ ▄  ▄ ▄▄ │           │   QR in the centre
│         │ ▄ ▄▄▄ ▄  ▄ │           │
│         │ ▄▄  ▄ ▄▄ ▄ │           │
│         └────────────┘           │
│     maple  river  tiger  cloud   │   four words, display font
│                                  │
│   Waiting for another device.    │
│   Scan this code or type the     │
│   four words.                    │
│              (You)               │
╰──────────────────────────────────╯
```

- The table fills the timeline's space (empty room = pairing view, [11 §3](11-adaptation.md#compact-phones)). It's the one time the table is large on a phone.
- Waiting: two soft rings from the QR's edge, then still (M4).
- **When the first device joins** (M3): the QR and words shrink into the centre and fade, the new seat springs onto the rim at 12 o'clock, the table shrinks to header size, and the timeline appears below. Both devices play their half at once.
- The hand (composer) is visible and drafting works, but Send is disabled with `send.reason.alone` until someone joins ([composer](components/composer.md)).

### 3.8 Event mode: the stage

Events aren't direct: posts are encrypted on the host's device, stored on our server until expiry, and fetched by attendees. The picture must show that store, or it would lie ([principle 3](10-principles.md#3-say-whats-true)).

```
Host presenter view (projected)
╭────────────────────────────────────────────────────╮
│  ┌──────────┐                                       │
│  │ QR       │   pastedeck.example/e/…   42 here     │
│  └──────────┘                                       │
│ ══════════════════ stage ══════════════════════════ │
│                 (Host)                              │
│                   │                                 │
│             ┌─────▼─────┐                           │
│             │ ▭ locker ⚿│  Encrypted · deleted Fri  │
│             └───────────┘                           │
│  · · · · · · · · · · · · · · · · · · · · · · · ·    │  audience: one dot per
│  · · · · · · · · · · · · · · · · · · · · ·          │  attendee, no names
╰────────────────────────────────────────────────────╯
```

- **Stage:** the host's seat at the top. Posting deals a card from the host into the **locker**: a small box labelled `event.host.locker` "Encrypted · kept until it's deleted". The card's travel follows the upload progress.
- **Audience:** one dot per live attendee in rows below, up to the plan's 200 (`shared/plans.ts`). Dots fade in and out as people join and leave, throttled to one update a second. No names, no lines to individual attendees (we don't know per-attendee delivery and it would be noise).
- No per-attendee animation when a post goes out. The locker card simply settles; the count and the feed show the rest.
- **Attendee view:** a slim stage strip at the top (host seat, locker, count) over the newest-first feed. A new post drops from the locker into the top of the feed (M20).
- On a projector, Signature's bounce is off (M20).

### 3.9 Accessibility of the table

The drawing is a picture of a list. The list is what assistive technology gets.

- The table's SVG is `aria-hidden="true"`. Over it, seats are a real `role="list"` of buttons in join order, with your seat first.
- Each seat's accessible name has everything the picture shows: "Pixel 8, Android phone, relayed, receiving report.pdf, 40 percent". The pile adds "12 pastes exchanged".
- The centre is a button: "Send to everyone" when the composer has content; otherwise "Sent to everyone: 3 pastes".
- Drop-to-send on a seat always has a non-drag alternative: the composer's recipient picker (WCAG 2.5.7, [17 §1](17-accessibility-performance.md#1-rules)).
- Announcements are the same as the native version ([17 §4](17-accessibility-performance.md#4-screen-reader-announcements)); the table adds none.
- Everything shown by colour on the table is also shown by shape or text: lines fill *and* the card moves; relayed lines bend *and* are labelled; failures show an icon.

### 3.10 What the table must never do

| Never | Why |
|---|---|
| Loop endlessly: idle seats breathing, lines shimmering, cards orbiting | [13 §1](13-motion.md#1-principles) rule 4; battery; it says nothing |
| Hide or replace the timeline | The timeline is the record and where Copy/Open/Save live ([principle 1](10-principles.md#1-the-other-screen-is-the-point)). The table collapses to a rail on scroll |
| Slow down a send | The send starts when the user presses Send. If bytes finish before the card would, the card jumps ([13 §1](13-motion.md#1-principles) rule 5) |
| Show progress that isn't real | The card's position is bytes, not time |
| Draw a relayed or event transfer as direct | Principle 3 |
| Suggest physical position, distance or signal strength | We know none of them (analogues X1) |
| Require dragging | Every drop target has a tap or keyboard path |
| Make the user wait for an animation to act | Seats, piles and the centre are tappable during any animation |

---

## 4. Alternative Signature concepts

### 4.1 Orbit

You're in the centre; the other devices sit on a ring around you like planets at fixed positions. Sending fires a small comet along a straight spoke; relayed spokes kink through a small relay moon.

| Pros | Cons |
|---|---|
| Radial layout spaces 2–8 devices evenly with no special cases | "You in the centre" leaves no natural place for "everyone" (a ring around you reads as a halo, not a target) |
| Every spoke is the same length, so progress is easy to compare | Square footprint: on a phone it needs ~320 × 320 px, which pushes the timeline down or forces a tiny orbit |
| Strong, recognisable picture | The space metaphor invites decoration: starfields, slow rotation, glows. All banned by rule 4 |
| | The pairing view has no obvious home (the centre is taken by you) |

### 4.2 Lanes

Each device is a horizontal lane, like a sorting rack. A paste slides along its lane from left (you) to right (the device); the lane is the progress bar. A relayed lane has a small checkpoint halfway, labelled "Relay".

| Pros | Cons |
|---|---|
| A lane *is* a progress bar: the cheapest and clearest transfer picture | Looks like a dashboard, not a room; little to remember it by |
| Works at any text size and any width; no fallback needed | "Everyone" means all lanes at once, which gets busy at 7 devices |
| Linear, list-shaped: the drawing and the accessible list are the same thing | The relay checkpoint is less obvious than a bend |
| Lowest cost on low-end devices | The pairing view needs a separate design |

---

## 5. Recommendation

**Build the table.** It's the only concept where every part maps onto a native part (seat = avatar, line = ring, pile = chip, centre = "everyone"), so the Signature skin reuses the same component contract and states as the native skins ([principle 5](10-principles.md#5-one-product-several-skins)). The centre gives both the pairing view and "everyone" a natural place, and "card at the seat's edge until confirmed" makes the sent/arrived difference visible without words.

Keep **lanes** in reserve: if Phase 2 prototypes show the ellipse is too cramped on small phones at 6–7 devices, lanes are the better compact fallback than the native row.

Prototype order in Phase 2: empty table → first join (M3) → one-to-one send, direct and relayed → send to everyone with one device connecting → 7 devices with 4 transfers → reduced motion → large text fallback.

---

## 6. Open questions

1. **(open)** Should tapping a pile scroll to that device's latest paste, or filter the timeline to that device?
2. **(open)** Is a 360 px sidebar acceptable for Signature on desktop, given the native sidebar is 280 px?
3. Decided ([composer](components/composer.md)): the hand allows drafting while the table is empty, but Send is disabled with `send.reason.alone`.
4. Decided ([events](components/events.md)): attendees see the count while the event is live. Whether it stays after the end is open in [16-content](16-content.md#open-questions).
5. **(open)** Seat names at 5–7 devices: initials only on compact is a guess; check legibility in the prototype.
6. **(open)** Large-text threshold (150 %) for falling back to the native row is a guess; measure at iOS and Android accessibility sizes.
7. Depends on engineering: per-peer progress and send (framing §9 Q3), acknowledgements (#32), `getStats()` direct/relayed (#36), stable device identity (inventory §7.4), retry limits in `mesh.ts` (inventory §7.6).
