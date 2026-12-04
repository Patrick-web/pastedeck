# Motion

**Status:** Phase 1, revised 2026-12-04 for the circuit-board look.
**Values:** [12-tokens §9](12-tokens.md#9-motion). This doc says when and how to use them. The working reference is the prototype: `circuit/RoomStage.vue`, `circuit/EventStage.vue`, `CountFade.vue`, `throttle.ts`, `OrbitRoom.vue` (sheet).

A component never writes a raw duration or curve except the board's step timings listed in §3, which are part of the drawing's spec.

---

## 1. Principles

| # | Rule | In practice |
|---|---|---|
| 1 | **Motion shows a change.** Every animation answers "what just changed, and where?" | A trace lights step by step as bytes go through; a package blinks when something arrives from it. If you can't say what it shows, cut it |
| 2 | **Stepped, not smooth.** Progress and the drawing move in discrete, countable steps | Lit segments, 20-cell meters, `steps()` timing. No smooth bars, no spinners, no easing on the drawing |
| 3 | **Nothing moves while idle.** | No breathing, shimmer, pulsing dots, rotating rings or blinking cursors. An idle board is a still picture |
| 4 | **Nothing loops.** | Every animation runs once (a blink is at most 2 steps) and ends. A wait is shown by a word, not a loop |
| 5 | **Motion never slows the work.** | Sends start at once; the drawing follows the bytes and never gates a network call, a copy or a focus change |
| 6 | **No springs, no bounce, no shake.** | Overlays slide or fade with the eases in [12 §9](12-tokens.md#9-motion) and stop dead |
| 7 | **Cheap properties only.** | `transform`, `opacity`, and SVG `stroke`/`fill` colour on the board (§7) |
| 8 | **Reduced motion keeps the information.** | Every state still shows; only travel, blinks and sweeps go (§6) |

## 2. Which token

| Kind of change | Token |
|---|---|
| A label, number or colour on one control | `short` + `easeStandard` (crossfade) |
| Something enters: menu, toast, dialog, list item | `medium` + `easeEnter` |
| Something leaves | `short` + `easeExit` |
| Sheet moves between stops; the board tucks into the rail | `long` + `easeEnter` (sheet), `long` + `easeStandard` (board) |
| One step on the board | `step` (70 ms), `steps(1, end)` |
| A count that changes | crossfade `short`, at most once a second |

## 3. Stepped motion on the board

Detailed geometry is in [15](15-visualisation.md); this is the timing.

| Effect | What happens | Timing |
|---|---|---|
| **Trace progress** | A trace is cut into n steps (room: `clamp(3, round(length / 16 px), 24)`, 13 px in the dense board; event: one step per 8 MB part for stored files). A step lights (accent, 4 px) only when its share of the bytes is through: `lit = floor(progress × n)`, all n only at 100 % | No transition on the step itself: it is on or off |
| **Marker** | A 20 px square (18 dense) sits at the end of the last lit step and jumps to the next step's end | `transform` over `step`, `steps(1, end)` |
| **Arrived (settle)** | Lit steps turn success, hold, then go back to idle; the marker shows a check, then disappears | 900 ms, `steps(1, end)`: success until 60 %, then idle |
| **Arrived in one go** (a small paste with no progress) | Each step lights once in turn, device → chip, then everything is idle | 240 ms per step, delay `index × 40 ms`, `steps(1, end)`, once |
| **Chip blink** (something arrived) | The chip's outline (3 px, offset 4 px) shows and hides once | 360 ms, `steps(2, jump-none)`, once |
| **Package blink** (a device joined) | Same outline blink on the new package | 360 ms, `steps(2, jump-none)`, once |
| **Package flash** (a paste came from it) | The package turns inverse and back once | 480 ms, `steps(2, jump-none)`, once |
| **Left** | The package goes dotted with LEFT or LEFT EARLY, then fades out in 3 steps and is removed | dotted at once; fade 300 ms `steps(3, end)` after 2.1 s; removed at 2.6 s |
| **Locker fills** (event post landed) | Lit trace turns success; the locker turns inverse; the bus lights; lit LEDs flicker off once in short runs | settle 700 ms; locker and bus 900 ms; LED flicker 160 ms `steps(1, end)`, delay `(index mod 24) × 14 ms` |
| **Post drops** (attendee) | A 10 px square falls from the locker to the bottom of the board | 800 ms, `steps(8, end)`, once |
| **LED on/off** (people join or leave) | Cells fill or empty | `fill` over `medium`, `steps(2, end)`; driven by the throttled count |
| **Refused** (event) | Lit steps turn danger and REFUSED shows above the trace | held 3.2 s, then idle |

Timers that end these effects live in the component (`after(ms, fn)` in the prototype) and are cleared on unmount.

## 4. Catalogue

Every animated moment. Component specs cite these IDs. The IDs keep their old meanings; the content is new.

| ID | Moment | Full motion | Reduced |
|---|---|---|---|
| **M1** | Device joins | New package appears in its slot; neighbours jump to their new slots (no travel); package blink (§3). The trace appears as a dotted ratsnest while CONNECTING | Package appears; no blink |
| **M2** | Device leaves | Left (§3). If a transfer was running, its lit steps turn danger and the word is LEFT EARLY before it fades. A room socket drop doesn't animate devices leaving: the whole board dims to 45 % at once and the offline banner shows (M16) | Dotted, then removed at 2.6 s without the stepped fade |
| **M3** | Pairing success | The empty-room view (chip + socket with the pairing card) is replaced by the board with the new package; package blink | Replaced without blink |
| **M4** | Waiting for the first device | **Still.** "Waiting…" is a word, nothing pulses | Same |
| **M5** | Device connecting | Dotted ratsnest line, dashed package border, CONNECTING. No rotation, no pulse. After the retry limit: CAN'T CONNECT, no trace | Same |
| **M6** | Composer grows | Line-by-line growth: none. Attachment tray: enters `translateY(8px) → 0` + opacity, `medium` + `easeEnter` | Fade `short` |
| **M7** | Send | The new card appears in the timeline at its place (`medium` + `easeEnter`, `translateY(16px) → 0`); on compact, a full sheet drops to mid. The trace starts lighting from the chip | Card appears; no travel |
| **M8** | Outgoing progress | Trace progress and marker (§3); card meter fills in 20 steps; SENDING 40% updates with the steps | Same steps; marker jumps without transition |
| **M9** | Delivery confirmed | Settle (§3); the card's word crossfades SENT → ARRIVED (`short`) | Settle without the success hold (straight to idle); word swaps |
| **M10** | Incoming progress | Trace lights from the device end inwards; marker is hollow (outlined, base fill); RECEIVING 40%; the incoming card's 20-cell meter fills | Same, no marker transition |
| **M11** | Arrival in the timeline | Card enters at its place (`medium` + `easeEnter`); chip blink and package flash (§3); a paste with no progress gets the one-go sweep. If the list is scrolled away, nothing in it moves; the "↑ n new" pill enters (`short`) | Card appears; no blink, flash or sweep |
| **M12** | Card → viewer | Viewer fades in over the scrim (`medium`); no zoom from the card | Instant |
| **M13** | Sheet present and dismiss | §5 | §5 |
| **M14** | Dialog | Fades in, `translateY(8px) → 0`, `medium` + `easeEnter`; exit `short` + `easeExit`. Focus starts on Cancel for destructive dialogs | Fade `short` |
| **M15** | Menu | Fades in at its anchor, `short` + `easeEnter`; closes instantly when an item is chosen | Instant |
| **M16** | Banners and toasts | Offline banner: in place under the header, no slide. Toast (inverse): `translateY(100%) → 0` + opacity above the composer, `medium` + `easeEnter`; leaves `short`. Never moves the composer or the list | Fade `short` |
| **M17** | Errors | No shake. The error line appears under the field (opacity, `short`) and the field border turns danger | Same |
| **M18** | Theme or scheme switch | Instant. No crossfade of the page | Same |
| **M19** | List insert and removal | Insert: as M11. Removal by the user: item fades (`short` + `easeExit`), neighbours move up (`medium`, FLIP `translateY`). Removal by the cap: no animation | Fades only; neighbours jump |
| **M20** | Event mode | Locker fills, drop, LED on/off, refused (§3). The status and projector counts crossfade at most once a second (`CountFade`: `short`, tabular numbers, no rolling digits). Projector "Latest" line crossfades (`medium`). Attendee feed: a new post enters at the top (`medium` + `easeEnter`, 180 ms delay so it follows the drop); history on join appears at once | Counts and Latest swap instantly; no drop, flicker or delay |
| **M21** | Drop overlay | Full-window overlay fades in (`short`) with a 2 px dashed strong outline; a package under the pointer turns inverse | Same |
| **M22** | Header on scroll | None. The header doesn't collapse; on compact the sheet does the job | — |
| **M23** | Viewer paging | Next item replaces the current one; on touch the stage follows the finger and snaps (`medium` + `easeStandard`) | Instant swap; drag still tracks |
| **M24** | Viewer zoom | `scale` + `translate` to the tapped point, `short` + `easeStandard` | Instant |
| **M25** | Preview enhances | The enhanced layer (highlighting, decoded thumbnail) replaces the plain one in place, `short` opacity; layout never moves | Instant |

**Bursts:** if more than 3 pastes arrive within 1 s, the first gets M11's blinks; the rest appear without motion, and announcements are batched ([17 §4](17-accessibility-performance.md#4-screen-reader-announcements)). History loads never animate.

## 5. The timeline sheet

The compact room's timeline sheet ([11 §3](11-adaptation.md#3-layouts)) is the one place where something follows the finger.

| | Rule |
|---|---|
| Stops | peek 68 px; mid = `clamp(190px, 36 % of area, 380px)`, and at most area − 340 px; full = area − 64 px (rail) |
| Settle | `transform: translateY()` over `long` + `easeEnter` |
| Drag | Starts on the handle (`touch-action: none` there only); pointer capture; the sheet's offset equals the finger's movement with no transition. Past either end, movement is divided by 3 (rubber band) |
| Release | Project the rest point as `offset + velocity × 180 ms` (velocity from the last pointer samples, px/ms) and settle at the nearest stop |
| Tap | A tap (moved < 6 px) toggles mid ↔ full |
| Keyboard | The handle is a `role="button"` with `aria-expanded`: Enter/Space toggle mid ↔ full; Up/Down step through peek, mid, full |
| Board | At mid, the board fills the space above the sheet. At full, the board layer moves up 24 px and scales to 0.92 while the rail fades in (`long` + `easeStandard`, rail `medium`). At peek, the board is centred in the taller space |
| After Send | A full sheet drops to mid so the trace is visible |
| Reduced motion | Drag still tracks the finger (direct manipulation); settling is instant |

Dialogs, menus and other sheets (Add device, the event panel on compact) don't drag: they open and close with M13/M14 and close on Esc, back or the scrim.

## 6. Reduced motion

Applied when `prefers-reduced-motion: reduce` matches (and listened to at runtime).

| Full motion | Reduced |
|---|---|
| Marker travel along the trace | Marker jumps; no `transform` transition |
| One-go sweep, chip blink, package blink and flash | None |
| Stepped fade of a package that left | Removed at 2.6 s without fading |
| LED flicker, post drop | None |
| Settle (success hold) | Shortened to 300 ms on the event board; instant on the room board |
| Lit steps, state words, meters | **Kept**: they are information, not motion |
| Sheet drag | **Kept**; settling is instant |
| Enters, crossfades | Instant or a fade ≤ 150 ms |

The prototype applies this both with a `reduced` class (from `matchMedia`) and with `@media (prefers-reduced-motion: reduce)` blocks; do the same.

## 7. Performance

Target: 60 fps on a budget Android phone ([principle 10](10-principles.md#10-fast-on-a-cheap-phone)).

| # | Rule |
|---|---|
| P1 | Animate `transform` and `opacity`. On the board, also SVG `stroke`, `stroke-width` and `fill` changes, which are stepped (a few repaints, not 60 a second) |
| P2 | No layout animation (`height`, `width`, `top`, `margin`, `font-size`). Change the layout once; FLIP if neighbours must move |
| P3 | Progress writes are coalesced to one per frame, and the board only re-renders when the **lit step count** changes, not on every progress event |
| P4 | No `requestAnimationFrame` loops while nothing changes. Timers end every effect |
| P5 | The board is one SVG for lines and a layer of absolutely positioned buttons for seats; positions are `transform: translate()`, never `left`/`top` |
| P6 | Pause when hidden: on `visibilitychange` to hidden, cancel effects; on return, jump to the current state |
| P7 | Counts update at most once a second (`SecondThrottle`: the first change shows at once, later ones wait for the rest of the second and show the latest value) |

## 8. Open questions

1. **(open)** A Paste Deck "Reduce motion" setting, or follow the OS only.
2. **(open)** Sheet projection factor (180 ms) and rubber-band divisor (3), tuned on the test phones.
3. **(open)** Connecting → CAN'T CONNECT limits depend on retry limits in `src/room/mesh.ts`, which retries forever today (inventory §7.6).
