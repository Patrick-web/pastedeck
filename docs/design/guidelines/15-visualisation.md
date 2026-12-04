# Visualising the room: the circuit board

**Status:** Phase 1, revised 2026-12-04. Decided: the circuit board is the one drawing, on every platform.
**Reference implementation:** `src/prototype/concepts/orbit/circuit/` (`RoomStage.vue`, `roomModel.ts`, `EventStage.vue`, `eventLayout.ts`). When this doc and the prototype disagree, this doc wins and the difference is called out.
**Read with:** [principles](10-principles.md), [tokens](12-tokens.md), [motion](13-motion.md) (§3 has every step timing), and the component specs for [presence](components/presence.md), [transfer](components/transfer.md), [pairing](components/pairing.md) and [events](components/events.md), which own states and copy.

The room is drawn as a printed circuit board: **you are the chip in the middle, the other devices are packages around it, and pastes travel along traces**. The event is a second board: **the host chip feeds a locker chip, and the audience is a grid of LEDs**. Both are drawn like a terminal: square, straight lines at 0°/45°/90°, progress in lit steps, black and white by default.

---

## 1. What has to be visible

| Thing | The user must be able to tell | Data | Honesty rule |
|---|---|---|---|
| **The room** | Which room; how another device gets in | Four-word code; room QR | Code shown in full; never "nearby" |
| **Devices** | Who's here, which one is me, what kind each is | Peers, device name and kind | Names are what the device says |
| **Connection per device** | Can I reach it, and how | Link open; direct vs relayed from `getStats()` (#36) | A via (RELAY) only when a relay candidate is selected; nothing claimed before stats are read |
| **Transfers** | Where my thing is; what's coming in, from whom | Per-device outgoing progress; incoming progress | A step lights only for bytes that are through. SENT = handed over; ARRIVED needs an ack (#32) |
| **Recipient** | Everyone, or one device | `room.recipient` | One selected thing, shown in inverse |
| **Events** | Host: is it working, how full, what's kept. Attendee: what's new, until when | `count`, `state`, `expiresAt`, posts | Events are stored (encrypted); drawn as a locker, never as direct |

---

## 2. The board: shared parts

| Part | Drawing | Tokens |
|---|---|---|
| **Grid** | 1 px dots every 16 px over the whole board (not in the event strip) | `border-subtle` |
| **Chip** | A square with a 2 px outline, a 6 px solid **pin-1 mark** in the top-left corner, and **legs**: short bars on each side (5 per side for the room chip, 4 top and bottom for event chips) | outline `text`; legs `border-strong`; fill `bg` |
| **Package** | A smaller rectangle, 1.5 px outline, 4 small legs on top and bottom | fill `surface`; outline `border-strong`; legs `border` |
| **Silkscreen** | Reference designators in tiny uppercase: U1 (you or the host), U2 · LOCKER, D1–D8, J1 · EMPTY | label face 9 px, 0.06em, `text-muted` |
| **Trace** | An SVG polyline at 0°, 45° and 90° only, `butt` caps, `miter` joins, cut into steps with a small gap (`min(3 px, step × 0.25)`) | idle: 2 px `border`; recipient: 2 px `text`; lit: 4 px `accent` |
| **Step** | One segment of a trace. On or off, never partly lit. `lit = floor(progress × n)`; all n only at 100 % | lit `accent`; failed `danger`; settled `success` |
| **State word** | Uppercase under a package name or above the event trace | label face, 10 px, 0.04em, tabular numbers |
| **Selected** | Inverse video | `surface-inverse` / `on-inverse` |

**Never on the board:** curves, circles, arcs, shadows, glows, gradients, blur, rounded corners, anything moving while idle.

---

## 3. The room board

### 3.1 Anatomy

```
   D1                                   D2
  ┌─────────────┐                     ┌─────────────┐
  │ ▯ MACBOOK   │                     │ ▯ PIXEL 8   │
  │ SENDING 40% │                     │ RELAYED     │
  └─────────────┘                     └─────────────┘
         ┃ lit steps                         ┆ dashed past the via
         ┃                              [▣] RELAY
          ╲                                  │
           ╲━━━ ━━━ ─── ───┐  U1  ┌──────────┘
                         ┌──────────┐
   D3                    │▪  YOU    │   ▪ = pin-1 mark
  ┌─────────────┐        │  → ALL   │   legs on all four sides
  │ ▯ IPAD      │┄┄┄┄┄┄┄┄└──────────┘
  │ CONNECTING  │  ratsnest (dotted)
  └─────────────┘
```

| Part | Spec |
|---|---|
| **You (U1)** | Centred square. Half-size `clamp(42, 9 % of min(w, h), 54)` px (38 in the dense board). "YOU" (15 px, weight 800, 0.1em; 13 px dense) over "→ ALL" or "→ {NAME}" (10 px, uppercase, cut to 9 characters, 6 dense, with "…"). Legs 8 px (6 dense), 4 px wide, five per side at `−e, −e/2, 0, e/2, e` where `e = half − 10`. **Selected (Everyone) = inverse.** |
| **Devices (D1–D8)** | Packages, one per other device, in join order, at most 8 (the room limit). Width `clamp(74, (w − 2·pad − 32) / 3, 140)` px (112 max dense), height 50 (44 dense). Content: device-kind icon (12 px; 11 dense) + uppercase name cut to `floor((width − 30) / 7)` characters, and the state word below. Reference designator above the top-left corner |
| **Padding** | 20 px (8 dense) |
| **Dense board** | Used on compact layouts (`dense = !expanded`): smaller chip, packages and type; the via word is hidden |

### 3.2 Where devices sit

Eight slots round the chip, as (column, row) with −1/0/1. The slot list depends on how many devices there are:

| Devices | Slots, in join order |
|---|---|
| 1 | (1, 0) |
| 2 | (−1, 0), (1, 0) |
| 3 | (0, −1), (−1, 1), (1, 1) |
| 4 | (−1, 0), (1, 0), (0, −1), (0, 1) |
| 5 | (0, −1), (1, 0), (1, 1), (−1, 1), (−1, 0) |
| 6 | (−1, −1), (1, −1), (1, 0), (1, 1), (−1, 1), (−1, 0) |
| 7 | (−1, −1), (0, −1), (1, −1), (1, 0), (1, 1), (−1, 1), (−1, 0) |
| 8 | (−1, −1), (0, −1), (1, −1), (1, 0), (1, 1), (0, 1), (−1, 1), (−1, 0) |

- Centre of a package: `x = w/2 + column × X`, `y = h/2 + row × Y`, with `X = w/2 − pad − packageWidth/2` and `Y = h/2 − pad − packageHeight/2 − 12`.
- **Tall boards** (`h > 1.15 × w`, phones in portrait) swap column and row, so devices stack above and below the chip.
- Positions say who joined first, never distance or signal strength. A device that leaves keeps its slot until its package is removed (§3.5), so the others don't jump twice.

### 3.3 Traces

Each trace runs from a pin on the chip to the package, octilinear:

| Package position | Route |
|---|---|
| Same row as the chip | Straight from the side pin to the package's near side |
| Same column | Straight from the top or bottom pin to the package's top or bottom |
| Corner, wide board | Out of the side pin at `±(half − 10)`, horizontal, then 45°, then vertical into the package's top or bottom edge. The diagonal is `min(|dx|, |dy|) − 10` long |
| Corner, tall board | Out of the top or bottom pin, vertical, then 45°, then horizontal into the package's side |

Steps per trace: `clamp(3, round(length / 16), 24)` (`/ 13` dense).

| Link | Trace |
|---|---|
| **Direct** | Solid steps |
| **Relayed** | A **via** at the trace's midpoint: a 22 px square pad with a lock icon, 2 px outline, plus the word **RELAY** beside it (hidden on the dense board). Past the via the trace is drawn dashed (`3 2`), as if on the board's other layer. The package's idle word is **RELAYED** |
| **Connecting** | A **ratsnest**: a 1 px dotted line (`1 4`), no steps. The package border is dashed; word **CONNECTING** |
| **Can't connect** | No trace. Package border `danger`; word **CAN'T CONNECT** |
| **Recipient** (one device picked) | Its trace is drawn in `text`; the others dim to 35 % while idle |

**The via is a button** (44 px hit area). Tapping it opens a popover (overlay surface, strong border) with the one explanation the board allows: **"No direct route on this network; still end-to-end encrypted."** and **OK**. Clicking anywhere else closes it. *Prototype gap:* the prototype's text is longer ("a relay passes it on"); use the sentence above.

### 3.4 Transfers on a trace

A paste on its way is a **marker** sitting at the end of the last lit step. Steps light by bytes, never by time.

| State | Package word | Trace | Marker |
|---|---|---|---|
| Waiting (device not ready) | WAITING | idle, 0 steps | dashed outline square, kind icon |
| Sending | SENDING 40% | steps light from the chip outwards, `accent` | solid `accent` square, kind icon, `on-accent` |
| Receiving | RECEIVING 40% | steps light from the device inwards | hollow square: `bg` fill, 2 px `accent` outline |
| Sent (handed over, no ack yet) | SENT | all steps lit, `accent` | solid outline square with a check |
| Arrived | ARRIVED (`success`) | all steps turn `success`, then settle back to idle ([13 §3](13-motion.md#3-stepped-motion-on-the-board)) | `success` square with a check, then gone |
| Failed | FAILED (`danger`) | lit steps stay where they stopped, in `danger` | `danger` square with an alert icon |
| Device left mid-transfer | LEFT EARLY (`danger`) | as failed | as failed |
| Several pastes queued to one device | — | the newest active one | a small inverse count badge on the marker ("3") |

- **Marker size** 20 px (18 dense). Clicking it scrolls the timeline to that paste and outlines its card for 1.6 s; it's `aria-hidden` and out of the tab order because the timeline already has the paste.
- **A paste that arrives in one go** (no progress events) lights its trace once, device → chip, step by step, then goes still; the chip blinks once and the sender's package flashes inverse once.
- Words with a tone are bold: `accent` tone keeps the ink, `ok` uses `success`, `warn` uses `danger`.

### 3.5 Device states

| State | Package |
|---|---|
| Idle, direct | Default: name only, no word |
| Idle, relayed | RELAYED |
| Connecting | Dashed border, CONNECTING, ratsnest |
| Can't connect | `danger` border, CAN'T CONNECT, no trace |
| Recipient | Inverse (`surface-inverse` fill and border) |
| Not the recipient, idle | 50 % opacity |
| Busy (sending, receiving, failed) | Full opacity even when not the recipient |
| Joined just now | Outline blinks once |
| Left | Dotted border, LEFT (or LEFT EARLY if a transfer to it failed). After 2.1 s it fades in 3 steps; removed at 2.6 s. Not focusable, `aria-hidden` |
| Hover (pointer) | Border turns `text` |

### 3.6 Recipient

- The chip and the packages form one radiogroup "Send to". Everyone is the default.
- Tapping a package picks it; tapping the picked package goes back to Everyone; tapping the chip picks Everyone.
- The chip's second line always says who: "→ ALL" or "→ PIXEL 8".
- At the sheet's full stop on compact, the same radiogroup lives in the rail ([11 §3](11-adaptation.md#3-layouts)): square tiles, Everyone first, the picked one inverse.

### 3.7 Empty room and offline

**Empty room** (no other device yet): no traces. The chip shrinks to a label, "▪ YOU · {name}" (2 px outline, pin-1 mark), above a **socket**: a 1 px dashed `border-strong` frame with the silkscreen "J1 · EMPTY", holding the pairing card ([pairing](components/pairing.md)): QR, "Add another device", "Scan, or type:", the four words, "Waiting…", Share link, Copy words. Nothing pulses.

**Offline** (room socket lost): the whole drawing dims to 45 % at once (no devices animate out), and the header banner says "Offline · retry in 4 s" with **Try now**. The status line says "Reconnecting…".

### 3.8 Header

Above the board: the eyebrow **ROOM**, the four words as the title, and a status line built from counts: "3 devices · 1 relayed · 1 connecting", adding "room full" at 8; "Just you so far" when alone. A QR button opens the Add-device dialog.

*Prototype gap:* the prototype still has a "?" button with a legend popover (Direct, Relayed, Sending, Sent). **Remove it**: no legends.

---

## 4. The event board

### 4.1 Anatomy

```
 U1                              U2 · LOCKER
┌┴┴┴┴┐   PART 3/12              ┌┴┴┴┴┐
│▪ YOU │━━━ ━━━ ━━━ ─── ─── ───│▪ 🔒 │╗
└┬┬┬┬┘                          └┬┬┬┬┘╝ [12]   ← kept posts
     Encrypted · kept until it’s deleted   ┆
     Files pass through live, not kept     ┆ bus (dashed)
                                           ╱
        ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ □ □ □ □ □ □ □ □ □ □
        □ □ □ □ □ □ □ □ □ □ □ □ □ □ □ □ □ □ □ □    ← one LED per seat
```

| Part | Spec |
|---|---|
| **Host chip (U1)** | Inverse fill. Word "YOU" on the host's own screens, "HOST" for attendees and on the projector. Pin-1 mark (hidden in the strip) |
| **Locker (U2 · LOCKER)** | A secure chip: 2 px border plus a 2 px outline at 3 px offset (double wall). Lock icon at 34 % of its size. A **kept count** badge on its bottom-right corner (tabular, 1.5 px outline) counts posts kept; live-only files aren't counted |
| **Trace** | One straight horizontal line from host to locker, cut into steps (§4.2). The step word sits centred above it |
| **Label** | Under the trace, centred: **"Encrypted · kept until it’s deleted"** (bold, required). When files are live-only and not in the strip: "Files pass through live, not kept" |
| **Bus** | A 2 px dashed (`4 3`) line from the locker to the LED grid. Lights solid `accent` for 900 ms when a post lands |
| **LED grid** | One square LED per seat (capacity = the plan's `maxAttendees`), in a fixed order, no names. LED size 62 % of its cell. Lit = connected, from the first cell on: `fill` and outline `accent`. Unlit: 1 px `border` outline, no fill |
| **Silkscreen** | U1 and U2 · LOCKER (not in the strip) |

### 4.2 Steps on the event trace

| What's posting | Steps | Word |
|---|---|---|
| A stored file (R2) | **One step per 8 MB part**: `ceil(bytes / 8 MB)`, capped at 48 | PART 3/12 |
| Text or a link | 1 step | POSTING 40% |
| A live-only file | Even steps by length (`length / 16`, `/ 10` in the strip) | POSTING 40% |
| Several posts at once | The newest one's steps | "… +2" |
| Refused | Lit steps turn `danger` for 3.2 s | REFUSED |
| Idle | Even steps, unlit | — |

### 4.3 Layouts (`layoutBoard()`)

| Variant | Where | Arrangement |
|---|---|---|
| **strip** | Attendee header on compact | Row: chips and trace on the left, label under them, LED grid on the right with a straight bus. Padding 6, type 9.5 px, chip `clamp(20, height − padding − label − 8, 44)`, LED cell ≤ 14. No grid dots, no silkscreen, no pin-1 |
| **compact** | Host on compact; attendee side region; deleted and save-link screens | Column: host at 16 % of the width, locker at 84 %, label between them under the trace, LED grid below, centred. Chip 40 px, padding 10, type 11 px |
| **full** | Host on expanded | As compact; chip `clamp(44, 15 % of the short side, 76)`, padding 16, LED cell ≤ 16 |
| **projector** | Presenter view | As compact, scaled: chip `clamp(48, 18 %, 150)`, padding 4 % of the short side, type `clamp(12, 3 % of height, 30)` px, strokes 3 px idle and 7 px lit, chip borders 4 px |

Any board with a width-to-height ratio ≥ 2.6 uses the row arrangement. In the column arrangement the bus drops straight down from the locker and, if the grid is narrower, bends in at 45° to the grid's right edge. The LED cell is the largest square that fits every seat in the space left.

### 4.4 Event states

| State | Board |
|---|---|
| Live | As above; LEDs follow the connected count, at most one change a second |
| Posting / refused | §4.2 |
| Post landed | Settle: lit steps turn `success`, the locker turns inverse, the bus lights, lit LEDs flicker off once ([13 §3](13-motion.md#3-stepped-motion-on-the-board)) |
| New post (attendee) | A 10 px square drops from the locker to the bottom of the board, in 8 steps |
| Ended | Trace and bus dotted (`2 4`); lit LEDs and the host chip in `text-secondary` |
| Deleted / expired | Everything off: no lit LEDs, locker dashed with no count, drawing and host at 45 %. Label "Deleted · nothing kept" |

---

## 5. Accessibility

The drawing is a picture of a list. The list is what assistive technology gets.

- **Room:** the SVG layers (grid, legs, traces, silkscreen) are `aria-hidden="true"`. Over them, the chip and packages are real `<button role="radio">` elements in a `role="radiogroup"` labelled "Send to", with `aria-checked`. Use a roving tabindex: Tab enters the group at the checked item; arrow keys move and select.
- **Accessible names** carry everything the picture shows:
  - Chip: "Everyone: send to all 3 devices. This is you, Teal Mac."
  - Package: "{name}, {kind}, {link}{, activity}", e.g. "Pixel 8, phone, relayed, still encrypted end to end, sending 40%"; "iPad, tablet, connecting"; "MacBook, laptop, direct". Kinds: phone, tablet, laptop, desktop computer.
  - Via: "{name} is relayed. What does that mean?", `aria-expanded`; its popover is `role="dialog"` "Relayed connection".
- Packages that have left are `aria-hidden` and `tabindex="-1"`. Markers are `aria-hidden` (the timeline has the paste).
- **Event:** the whole board is `role="img"` with a summary that updates with the state: "Your posts go to a locker, encrypted, kept until the event is deleted. 12 posts kept. 37 people connected. Posting slides.pdf, 40%." Attendee and projector: "The host’s posts go…". Deleted: "The event was deleted. Nothing is kept."
- **Counts** (connected, kept) change at most once a second, and are never announced as they change.
- **Targets:** packages are at least 74 × 44 px, the chip at least 76 px, the via's hit area 44 px, rail tiles 44 px, whatever the pointer.
- **Not colour alone:** every state has a word; failures also change the border or step colour *and* the word; relayed has the via *and* the word; selected is inverse *and* `aria-checked`.
- **Large text:** state words are part of the package. At large OS text sizes the package grows to fit two lines; if the board can't fit 8 packages, names cut sooner; the rail and the timeline still carry everything.
- Drop-to-send on a package always has a non-drag path: pick the package, then Send (WCAG 2.5.7).

---

## 6. What the board must never do

| Never | Why |
|---|---|
| Move while idle: pulsing chips, breathing LEDs, crawling dashes | [13 §1](13-motion.md#1-principles) rules 3–4 |
| Show progress that isn't bytes, or round up to done | [Principle 3](10-principles.md#3-say-whats-true) |
| Draw a relayed link as direct, or an event as direct | Principle 3 |
| Suggest distance, position or signal strength | We know none of them |
| Hide the timeline or replace it | The timeline is the record and holds Copy/Open/Save |
| Use curves, circles, shadows, glows, gradients or rounded corners | [Principle 5](10-principles.md#5-a-terminal-not-a-toy) |
| Explain itself with a legend or caption | [Principle 6](10-principles.md#6-labels-not-explanations) |
| Require dragging | Every drop target has a tap and keyboard path |
| Make the user wait for an animation | Seats are tappable during any effect |
| Show attendee names | Attendees are anonymous; LEDs are seats, not people |

---

## 7. Decided

On 2026-12-04 the user locked the circuit board ("Orbit" concept, circuit drawing) as the one look. Dropped: the native presence row and avatar rings, the Signature "table", Lanes, and the other Orbit drawings tried in the prototype (classic orbit, metro, blueprint, hex, dot matrix, wireframe 3D, signal bars).

## 8. Open questions

1. **(open)** Clicking a package: pick it as recipient only (today), or also filter the timeline to it?
2. **(open)** Package names at 7–8 devices on a 360 px phone: check the 74 px minimum width with real names.
3. **(open)** At what OS text size the board should hand over to the rail on compact.
4. Depends on engineering: per-peer progress and send (framing §9 Q3), acknowledgements (#32), `getStats()` direct/relayed (#36), stable device identity, retry limits in `mesh.ts`.
