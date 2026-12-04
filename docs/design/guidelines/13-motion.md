# Motion

**Status:** Phase 1 draft, December 2026.
**Values:** `src/design/tokens.ts` (`SkinTokens.motion`), explained in [12-tokens §7](12-tokens.md#7-motion). This doc says *when and how* to use them. Platform numbers come from the [platform reference](../research/02-platform-reference.md) (cited as PR §n); states from the [state inventory](../research/01-state-inventory.md) (inventory §n); patterns from the [analogues](../research/03-analogues.md).

Token names below are the semantic roles every skin fills: `motion.short`, `motion.medium`, `motion.long`, `motion.easeStandard`, `motion.easeEnter`, `motion.easeExit` and `motion.spring`. In CSS they are `--pd-motion-short`, `--pd-motion-ease-enter`, and so on. A component never writes a raw duration or curve.

---

## 1. Principles

These apply [principle 6](10-principles.md#6-delight-that-carries-information) ("delight that carries information") and [principle 9](10-principles.md#9-fast-on-a-cheap-phone) ("fast on a cheap phone") to motion.

| # | Rule | In practice |
|---|---|---|
| 1 | **Motion explains cause → effect.** Every animation answers "what just happened, and to what?" | A device joining moves its avatar into the row. A paste being sent moves from the composer into the timeline. If you can't say what an animation explains, cut it. |
| 2 | **It starts from the thing that caused it.** | An arrival starts at the sender's avatar (a one-off ring flash), not at the screen edge. A menu grows from its button. A viewer grows from the card that was tapped. |
| 3 | **Idle screens are still.** | Nothing moves when nothing is happening. No breathing buttons, no shimmer, no idle parallax. |
| 4 | **Nothing loops forever.** | An indeterminate animation is allowed only while a *bounded* wait is happening, and it stops when the wait ends *or* when its time limit runs out (§4). After that, text says what's going on ([principle 3](10-principles.md#3-say-whats-true)). Determinate progress isn't a loop: it ends when the transfer does. |
| 5 | **Motion never slows the work.** | Sends start at once; animation runs alongside and never gates a network call, a copy or a focus change. If the work finishes first, the animation jumps to its end. |
| 6 | **The platform's motion, not ours**, in native skins. | Native skins use their platform's curves and springs (PR §4). Signature is the only place for a visible bounce, and even there it is short (spring ratio 0.7, ≈ 5 % overshoot). |
| 7 | **Transform and opacity only.** | Anything else needs a reason written next to it in the component spec (§9). |
| 8 | **Reduced motion keeps the information.** | Movement becomes a fade ≤ 150 ms; progress, state and order stay (PR §4.4). |

---

## 2. How each skin moves

Values are from `tokens.ts`. Spring numbers are stiffness k / damping c, mass 1. "Ratio" is the damping ratio ζ = c / (2√k); "settle" is the time until the spring stays within 0.1 % of its target (§6).

| Skin | short / medium / long | Enter / exit easing | Spring k / c | Ratio, overshoot | Settle | Character |
|---|---|---|---|---|---|---|
| `ios` | 200 / 350 / 500 ms | `cubic-bezier(0, 0, 0.2, 1)` / `(0.4, 0, 1, 1)` | 158 / 21.4 (`.snappy`) | 0.85, 0.6 % | 696 ms | Springs for anything spatial; barely visible overshoot |
| `android` | 150 / 300 / 500 ms | `(0.05, 0.7, 0.1, 1)` / `(0.3, 0, 0.8, 0.15)` | 380 / 31.2 (Expressive default spatial) | 0.80, 1.5 % | 434 ms | Emphasized curves; expressive spring on spatial moves; effects (opacity, colour) never spring |
| `mac` | 150 / 250 / 350 ms | `(0, 0, 0.2, 1)` / `(0.4, 0, 1, 1)` | 158 / 25.1 (`.smooth`) | 1.0, none | 730 ms | Quick, no bounce; many things just appear |
| `windows` | 83 / 167 / 250 ms | `(0, 0, 0, 1)` / `(1, 0, 1, 1)` | 400 / 40 (critical) | 1.0, none | 461 ms | Fastest; fades and short slides (Fluent "fast out, slow in") |
| `signature` | 180 / 320 / 520 ms | `(0.05, 0.7, 0.1, 1)` / `(0.3, 0, 0.8, 0.15)` | 300 / 24.2 | 0.70, 4.7 % | 594 ms | The only skin with a visible bounce; used for the table ([15-visualisation](15-visualisation.md)) |

**Which token for what:**

| Kind of change | Token |
|---|---|
| A state change on one control (pressed, toggled, label swap, chip colour) | `motion.short` + `motion.easeStandard` |
| Something enters (menu, item, banner, sheet on desktop) | `motion.medium` + `motion.easeEnter` |
| Something leaves | `motion.short` + `motion.easeExit` (exits are faster than entrances) |
| Something moves within the screen (reflow of neighbours, FLIP) | `motion.medium` + `motion.easeStandard` |
| Screen-sized change (viewer, pairing → room) | `motion.long` + `motion.easeStandard`, or the spring |
| Spatial motion that should feel physical, or that a gesture can interrupt (sheets, avatars landing, cards in flight) | `motion.spring` |
| Opacity or colour alone | Never a spring. `motion.short` + `motion.easeStandard` |

---

## 3. Three mechanisms

| Mechanism | Use for | Interruptible? | Notes |
|---|---|---|---|
| **CSS transitions** (including Vue `<Transition>` / `<TransitionGroup>` classes) | Fire-and-forget state changes: enter/leave, pressed, chips, menus, banners, list moves | Yes: a transition retargets from its current value when the state flips back. Keyframe `animation`s don't, so prefer transitions for anything that can toggle | `<TransitionGroup>`'s move class already uses transforms (FLIP). Springs go in as `linear()` (§6) |
| **Web Animations API** (`element.animate`) | Gesture-driven motion (sheet drag and release), anything that needs the release velocity, FLIP across components, sequences that must be cancelled | Yes, fully: read the current transform, `cancel()`, start a new animation from there | Wrapped in one small helper module (proposal: `src/design/motion.ts`) so reduced motion and low-end mode are applied in one place |
| **View Transitions API** (same-document, `document.startViewTransition`) | Shared-element changes between two layouts: card → viewer, pairing view → room, skin or scheme switch | **No.** A new transition skips the one running. The page doesn't take pointer input while it runs | Only for changes the user asked for, never for arrivals. Keep it ≤ `motion.long`. Safari 18+ and Chromium support it (PR §4.3); where it's missing, fall back to a crossfade. Firefox support: **(open)**, check in Phase 2 |

**Rule of thumb:** if a finger can hold it, WAAPI. If it changes the whole layout once, View Transitions. Everything else, CSS.

---

## 4. Catalogue

Every animated moment in the app, M1 to M25. Component specs refer to these by ID (for example "motion: M7") instead of repeating them. Copy keys and their texts are from the catalogue in [16-content](16-content.md), which is the source for wording.

Each entry: **Trigger**, **Properties**, **Tokens per skin**, **Mechanism and interruption**, **Reduced motion**.

### M1. Device joins

- **Trigger:** `peer-joined`, or a peer in `welcome` (inventory §2.1). Fires on every device in the room at once (analogues A2).
- **Properties:** the new avatar: `opacity 0 → 1`, `scale 0.6 → 1`. Neighbours in the presence row or sidebar make room with a FLIP `translateX` (or `translateY` in the sidebar). The name label fades in after the avatar lands (delay `motion.short / 2`).
- **Tokens:** avatar on `motion.spring` (ios, android, signature); `motion.medium` + `motion.easeEnter` (mac, windows, which don't bounce). Neighbours: `motion.medium` + `motion.easeStandard`.
- **Mechanism:** `<TransitionGroup>` with the spring as a `linear()` easing. If the device leaves mid-animation, the leave (M2) starts from the current values.
- **Reduced:** avatar fades in over 150 ms; neighbours jump.
- **Announced:** polite, `peer.joined` "{device} joined" (batched, see [17 §4](17-accessibility-performance.md#4-screen-reader-announcements)).

### M2. Device leaves

- **Trigger:** `peer-left`, or every peer at once when the room socket drops (inventory §1.1).
- **Properties:** avatar `opacity → 0`, `scale → 0.8`; then neighbours close the gap (FLIP). If a transfer to or from it was running, its ring stops where it was and turns to the failed state *before* the avatar leaves (M8), so the cause stays visible.
- **Tokens:** `motion.short` + `motion.easeExit`, neighbours `motion.medium` + `motion.easeStandard`.
- **Socket drop:** don't animate seven avatars leaving. The whole row dims to the reconnecting state at once (`motion.short`, opacity only), and the connection banner (M16) explains it.
- **Reduced:** fade out 150 ms.

### M3. Pairing success

- **Trigger:** the first other device joins a room that was showing the pairing view (empty room = pairing view, [11 §3](11-adaptation.md#compact-phones)).
- **Properties:** on the device that showed the QR code, the pairing well (QR + four words) shrinks into the presence row where the new avatar lands, and the timeline area fades in behind it. On the device that scanned, the room fades in with the other avatar already landing (M1). Both screens react at the same moment (analogues A2, O2).
- **Tokens:** `motion.long` (≈ 500 ms) with `motion.spring` for the shrink (ios, android, signature), `motion.long` + `motion.easeStandard` for mac and windows.
- **Mechanism:** View Transition: `view-transition-name: pairing-well` on the well and on the new avatar's slot. Haptic on Android (`vibrate(15)`, [11 §2](11-adaptation.md#2-behaviour-flags) `haptics`).
- **Interruption:** none needed; it runs once. Input during it is queued, not lost.
- **Reduced:** crossfade 150 ms between pairing view and room.
- **Announced:** polite, `pairing.joined` "{device} joined. You can send now."

### M4. Waiting for the first device

- **Trigger:** pairing view is showing and no other device is in the room.
- **Properties:** one soft ring expands from the QR code's edge and fades (`scale 1 → 1.15`, `opacity 0.5 → 0`), like PairDrop's ripples but bounded (analogues X2).
- **Limit:** **2 pulses** (≈ 2.4 s each, under 5 s in total, WCAG 2.2.2) when the pairing view appears, and 2 more when the page becomes visible again or the user touches the screen. Then still. The text `pairing.waiting-title` "Waiting for another device" and `pairing.waiting-body` carry the state the whole time.
- **Tokens:** `motion.long` × 4 per pulse, `motion.easeExit`. Not in mac and windows (desktop: the text is enough) **(open: confirm)**.
- **Reduced:** no pulse.

### M5. Device connecting

- **Trigger:** a peer is in the room but its link isn't open (inventory §2.2, `negotiating`, `retryWait`).
- **Properties:** a dashed ring around the avatar rotates slowly (`rotate`, one turn per 2 s), avatar at 60 % opacity.
- **Limit:** rotates for at most **5 s** per connecting attempt (WCAG 2.2.2), then holds still with the word `peer.connecting` "Connecting…". After 15 s the label changes to `peer.slow` "Still connecting…" with a `peer.help` "Why?" link to the troubleshooting sheet (analogues A12). A link that never opened after 3 attempts shows `peer.cant-connect` "Can't reach {device}" and no animation. These numbers are [presence](components/presence.md)'s; they need retry limits in `mesh.ts` **(open)**.
- **Tokens:** linear, 2 s per turn (a fixed duration: it is a progress cue, not a transition).
- **Reduced:** static dashed ring, no rotation.

### M6. Composer expand and collapse

- **Trigger:** the composer grows (more lines, attachment tray, code mode, full-screen editor on phones) or shrinks after send.
- **Properties:**
  - Line-by-line growth while typing: **no animation**. Native text fields grow instantly; animating it lags behind the caret.
  - Attachment tray appearing: tray `translateY(8px) → 0`, `opacity 0 → 1`; the timeline above shifts with a FLIP `translateY` so it doesn't jump.
  - Full-screen editor on phones: View Transition from the bar to the full editor (`view-transition-name: composer`).
  - Collapse after send: the content leaves as M7; the bar returns to one line without animation.
- **Tokens:** tray `motion.medium` + `motion.easeEnter`; full-screen editor `motion.medium` + `motion.spring` (ios, android, signature) or `motion.easeStandard` (desktop).
- **Why not `height`:** height is layout (§9). The layout changes once; the transform hides the jump.
- **Reduced:** tray fades 150 ms; full-screen editor crossfades 150 ms.

### M7. Send: the paste leaves the composer

- **Trigger:** Send (button, ⌘/Ctrl+Enter, share target, drop on a device).
- **Properties:** the new timeline item is inserted at its final place (bottom of the timeline) and animated *from the composer's content rectangle* with FLIP: `translate` + `scale` from the composer rect to its own rect, `opacity 0.6 → 1`. The composer clears at the same moment. If the timeline is scrolled up, the item still appears, but the list doesn't scroll; the pill (M11) says where it went.
- **Tokens:** `motion.spring` (ios, android, signature); `motion.medium` + `motion.easeStandard` (mac, windows).
- **Mechanism:** WAAPI FLIP, because source and target are in different components. Interruptible: a second send while the first is still moving finishes the first immediately (`finish()`).
- **Never:** wait for the animation before calling `send`. The send starts on the same tick (rule 5).
- **Reduced:** the item fades in at its place over 150 ms.
- **Drop on a device** (desktop): the dragged file's ghost is the browser's; on drop the device tile does one short emphasis (`scale 1 → 1.04 → 1`, `motion.short`), then M7 runs from the drop point instead of the composer.

### M8. In flight: outgoing progress

- **Trigger:** bytes handed to a data channel (`sendFiles` progress; per device once per-peer progress exists, inventory §6).
- **Properties:**
  - **On the paste:** a delivery chip with determinate progress ([11 §2](11-adaptation.md#2-behaviour-flags) `progress`): ios ring/bar, android wavy linear indicator, desktop ProgressRing/ProgressBar. The fill is `transform: scaleX()` on a bar, or `stroke-dashoffset` on a ring (paint, but ≤ 48 px; allowed, §9).
  - **On each recipient's avatar:** a progress ring around it (analogues A7).
  - Android's wave phase moves only while bytes are moving, and for at most the first 5 s of a transfer (WCAG 2.2.2); after that the wave holds its shape while the fill keeps growing. It also stops the moment progress stalls for 1 s, so a stuck transfer looks stuck.
- **Update rate:** progress events are coalesced to one style write per animation frame; between writes the fill transitions linearly over 100 ms so it doesn't step.
- **Tokens:** fill transition 100 ms linear (fixed, it tracks data, not a design choice). Ring appearance `motion.short` + `motion.easeEnter`.
- **Failure:** the ring stops where it is, turns to `danger` with a warning icon, and the chip says why (`transfer.peer-left` "{device} left before it finished. Send again?"). No shake.
- **Reduced:** identical, minus the Android wave (plain linear bar). Progress is never removed.

### M9. Delivery confirmed

- **Trigger:** the receiver acknowledges the paste (needs #32; until then the UI says "Sent", never "Arrived", [principle 3](10-principles.md#3-say-whats-true)).
- **Properties:** on the avatar, the completed ring does one pulse (`scale 1 → 1.06 → 1`) and then fades out (`opacity → 0`). On the paste, the chip's label crossfades from `transfer.sending` "Sending to {devices} · {percent} %" to `transfer.arrived` "Arrived on {device}" (or `transfer.arrived-all` "Arrived on all # devices"), with a check icon drawn once (`stroke-dashoffset`, 16 px icon).
- **Tokens:** pulse `motion.short` + `motion.spring` (ios, android, signature; mac and windows: no pulse, ring just fades); label crossfade `motion.short` + `motion.easeStandard`.
- **Haptic:** Android `vibrate(15)`, opt-out.
- **Reduced:** label crossfade 150 ms, ring disappears without pulse.

### M10. Incoming progress

- **Trigger:** `file-meta` accepted (inventory §2.4).
- **Properties:** a placeholder item appears in the timeline at its final place with the sender, name, size and a determinate bar (`receive.announced` "{device} is sending {name}", `receive.receiving` "Receiving · {received} of {total}"). The sender's avatar shows an inward ring. When the file is complete, the placeholder becomes the real card *in place*: content crossfades, and if the height changes, the items below move with FLIP.
- **Tokens:** placeholder entrance as M11; bar fill as M8; placeholder → card `motion.medium` + `motion.easeStandard`.
- **Failure or abandon:** the bar stops, turns `danger`, and the item says `receive.sender-left` "{name} didn't arrive: {device} disconnected before it finished." It stays until dismissed (fixes inventory §7.10). No auto-remove animation.
- **Reduced:** same, without the FLIP (items jump), crossfade 150 ms.

### M11. Arrival in the timeline

- **Trigger:** a paste passes `readIncomingPaste` (or an event post decrypts).
- **Properties:**
  - **Timeline pinned to the end** (the user hasn't scrolled away): the item enters `translateY(16px) → 0`, `opacity 0 → 1`, and the list scrolls to keep it in view. The sender's avatar flashes its ring once (`opacity 0 → 1 → 0`, `motion.medium`), so the arrival starts from who sent it (rule 2).
  - **Scrolled away:** no movement in the list at all; the scroll position is kept (`overflow-anchor`). The "New: Pixel 8 sent a link ↓" pill enters (`translateY(8px)`, `opacity`) and updates its text for later arrivals instead of stacking.
- **Tokens:** item `motion.medium` + `motion.easeEnter`; scroll `scrollTo({ behavior: "smooth" })` (native smooth scroll, never a JS scroll loop, PR §9); pill `motion.short` + `motion.easeEnter`.
- **Bursts:** see staggering (§7). History loads (event attendee joining, reconnect) never animate items: they appear at once.
- **Reduced:** item fades 150 ms; scroll jumps (`behavior: "auto"`); avatar flash replaced by a static dot for 2 s.

### M12. Card → viewer and back

- **Trigger:** tap a card (or its View action), Back/Esc to return.
- **Properties:** the card's media or text box becomes the viewer's. Per platform (PR §4.3): ios zoom, android container transform, desktop a short fade with `scale 0.96 → 1`. The rest of the timeline dims behind (`scrim` opacity).
- **Tokens:** ios `motion.long` + `motion.spring`; android `motion.long` + `motion.easeStandard` (emphasized); mac/windows `motion.medium` + `motion.easeEnter`; signature `motion.long` + `motion.spring`. Close uses the same pairs, `motion.medium`.
- **Mechanism:** View Transition with `view-transition-name: paste-<id>` set on the card only for the duration of the transition (a name must be unique on the page). Pushes a history entry, so system back closes it ([11 §2](11-adaptation.md#2-behaviour-flags) `back`).
- **Interruption:** a Back/Esc during the open transition calls `skipTransition()` and runs the close.
- **iOS drag to dismiss:** the viewer follows the finger (`translateY` + `scale` down to 0.85, WAAPI) and dismisses with the sheet rules in §5.
- **Reduced:** crossfade 150 ms; no zoom.

### M13. Sheet present and dismiss

- **Trigger:** `overlay` flag opens a sheet (ios, android): paste actions, device details, troubleshooting, settings on phones.
- **Properties:** sheet `translateY(100%) → detent`; scrim `opacity 0 → 1`. iOS's recede of the page behind the sheet is **not** imitated: it needs a scaled copy of the whole page, which is costly and looks off (PR §9).
- **Tokens:** present on `motion.spring` (ios, signature), `motion.medium` + `motion.easeEnter` (android, per M3 bottom sheets); dismiss `motion.short` + `motion.easeExit`, or the spring with the release velocity after a drag. Scrim always `motion.medium` + `motion.easeStandard`, never a spring.
- **Mechanism:** WAAPI, gesture physics in §5.
- **Reduced:** sheet fades in at its detent (150 ms); drag still tracks the finger (direct manipulation is not decorative motion), and release snaps with a 150 ms fade-and-move instead of a spring.

### M14. Dialog present and dismiss (desktop, confirmations)

- **Trigger:** `overlay` on desktop skins; `confirm` everywhere except the iOS action sheet (which is M13).
- **Properties:** `opacity 0 → 1`, `scale 0.96 → 1` (windows: `scale 1.05 → 1`, Fluent's content dialog **(U)**); mac's sheet slides down from the window top (`translateY(-16px) → 0`). Backdrop fades.
- **Tokens:** `motion.medium` + `motion.easeEnter`; exit `motion.short` + `motion.easeExit`.
- **Mechanism:** `<dialog>` with CSS transitions on `[open]`, `@starting-style` for the entry, `transition-behavior: allow-discrete` for exit where supported; otherwise the exit is instant (acceptable on desktop).
- **Reduced:** fade 150 ms.

### M15. Menu

- **Trigger:** `menu` flag: "⋯" / "⋮" button, long-press, right-click.
- **Properties:** grows from its anchor (`transform-origin` at the button): `scale 0.9 → 1` and `opacity` (ios, mac, signature); android `scaleY 0.8 → 1` from the top edge plus opacity (M3 menu); windows `translateY(-8px) → 0` plus opacity (flyout). Items don't stagger.
- **Tokens:** open `motion.short` + `motion.easeEnter` (ios: `motion.spring`); close `motion.short` + `motion.easeExit`, or instant when an item is chosen (the action is the feedback).
- **Mechanism:** CSS transition (the Popover API's `:popover-open` + `@starting-style` where supported).
- **Reduced:** fade 100 ms.

### M16. Banners, snackbars, inline status

| Kind | Trigger | Properties | Tokens | Reduced |
|---|---|---|---|---|
| **Connection banner** (`room.reconnecting` "Connection lost. Trying again in {seconds} s.", `app.offline`) | Room socket `reconnecting`, offline | Slides from under the top bar: `translateY(-100%) → 0` + opacity. Content below doesn't move: the banner overlays the top of the timeline, which gets matching `scroll-padding-top` | `motion.medium` + `motion.easeEnter`; leaves `motion.short` + `motion.easeExit` | Fade 150 ms |
| **Snackbar** (android `status`) | Sent, copied, failed | `translateY(100%) → 0` from above the composer, + opacity. Stays 4 s, or 10 s when it has an action (17 §1). A new one replaces the old: the old leaves first (`motion.short`) | enter `motion.medium` + `motion.easeEnter` | Fade 150 ms |
| **Inline status** (ios, mac, signature; also windows for non-failures) | Copied, sent | The button or chip label crossfades ("Copy" → "Copied ✓", 2 s, back; the one duration for every inline confirmation). Width changes are avoided by reserving the longer label's width | `motion.short` + `motion.easeStandard` | Same, 150 ms |
| **InfoBar** (windows failures), **status line** (mac) | Failures | Fades in place; never slides content | `motion.short` | Same |

Snackbars and banners never move the composer or the timeline (no layout shift).

### M17. Errors and shake

- **Trigger:** invalid room code, a refused action the user just tried.
- **Properties:**
  - **ios, mac, signature:** the field shakes: `translateX` 0 → −8 → 8 → −6 → 6 → −2 → 0 px over ~400 ms (macOS login style). Only for **input the user just submitted**, never for something that happened on its own.
  - **android, windows:** no shake (not their idiom). The supporting text appears below the field (opacity, `motion.short`) and the field outline turns `danger`.
  - Everywhere: the error text is the information, the shake only draws the eye. Text and an icon, never colour alone ([17 §5](17-accessibility-performance.md#5-colour-and-state)).
- **Tokens:** shake `motion.long` with linear keyframes (a shake is not an easing curve); message `motion.short` + `motion.easeEnter`.
- **Reduced:** no shake; message fades 150 ms.
- **Announced:** assertive, e.g. `pairing.code-invalid` "That isn't a room code. Room codes are four words, like maple river tiger cloud."

### M18. Skin, scheme and accent switch

- **Trigger:** the user picks a skin, scheme or accent swatch in Settings.
- **Properties:** a View Transition of the root: old snapshot crossfades to new (`::view-transition-old(root)` / `-new(root)` opacity). No circular reveal, no wipe.
- **Tokens:** `motion.medium` + `motion.easeStandard` (of the *new* skin).
- **System-driven changes** (OS dark mode, `prefers-contrast`, the pointer changing): **instant**. They usually happen while the app isn't being looked at.
- **Accent swatch** while moving through the swatches with arrow keys: instant (selection follows focus, [settings](components/settings.md)); the crossfade runs only when the choice settles. There is no slider: the accent is one of 12 named swatches.
- **Reduced:** instant.

### M19. List insert, removal and reorder

- **Insert:** M11 (timeline) or M1 (presence).
- **Removal by the user** (dismiss a failed item, remove an attachment): item `opacity → 0`, `scale → 0.96`, `motion.short` + `motion.easeExit`; neighbours close the gap with FLIP, `motion.medium` + `motion.easeStandard`.
- **Removal by the app** (the 100-paste cap drops the oldest, inventory §2.5): no animation; it is off-screen at the top. If it is on screen, it fades only.
- **Reorder:** the timeline never reorders (time order). The presence row is ordered by join time, so it doesn't reorder either. If a later spec sorts (for example "recently used device first"), moves use FLIP `translate`, `motion.medium` + `motion.easeStandard`.
- **Mechanism:** `<TransitionGroup>` with `move-class`. Its leaving items must be `position: absolute` during the leave so neighbours can move; Vue handles the FLIP.
- **Reduced:** fades only; neighbours jump.

### M20. Event mode

| Moment | Trigger | Properties | Tokens | Reduced |
|---|---|---|---|---|
| **Latest post on the presenter view** (projected) | Host posts | The one "Latest" line (ⓓ in [events](components/events.md)) crossfades to the new post. The presenter view has no list. Never a bounce or slide on a projector: it reads as cheap at 3 m | `motion.medium` + `motion.easeStandard` (all skins, including signature) | Crossfade 150 ms |
| **Post appears in the attendee feed** (newest first) | `item` broadcast | At the top of the list, scrolled to the top: item enters `translateY(-16px) → 0` + opacity; others move down with FLIP. Scrolled down: no movement; pill `event.attendee.new-posts-pill` "{count} new posts ↑" | as M11 | as M11 |
| **History on join** | `items` after `welcome` | No animation. Items render at once in one batch | — | — |
| **Attendee count** (`event.host.presenter-count` "{count} connected") | `count` | The number changes in place with a crossfade. Updates are throttled to one per second (200 attendees can churn); no rolling digits | `motion.short` + `motion.easeStandard` | Instant |
| **Event ended / expired** | `state` message | Status line crossfades; the composer leaves (M6 reversed) | `motion.medium` | Fade 150 ms |

### M21. Drop overlay

- **Trigger:** files dragged over the window (`dragenter`), [11 §4](11-adaptation.md#4-input).
- **Properties:** full-window overlay `opacity 0 → 1` with a dashed outline; device tiles under the pointer highlight (`motion.short`). No scaling of the page.
- **Tokens:** `motion.short` + `motion.easeEnter`; leave `motion.short` + `motion.easeExit`.
- **Reduced:** same (it's already a fade), 100 ms.

### M22. Room header collapse on scroll

- **Trigger:** the timeline scrolls ([11 §3](11-adaptation.md#compact-phones)).
- **Properties:** the header's large row fades and translates up; the stacked avatar group fades in. Scroll-linked, so it follows the scroll position, not a timer.
- **Mechanism:** CSS scroll-driven animations (`animation-timeline: scroll()`) where supported; elsewhere an `IntersectionObserver` sentinel toggles a class with a `motion.short` transition. Safari support of scroll-driven animations: **(U)**.
- **Reduced:** the class toggle with a 100 ms fade, no translate.

### M23. Viewer paging

- **Trigger:** swipe, arrow keys or the next/previous buttons in the viewer ([previews](components/previews.md#motion)).
- **Properties:** the stage slides horizontally (`translateX`) to the next or previous paste; on touch it follows the finger and settles on release. Disabled while zoomed (M24).
- **Tokens:** `motion.medium` + `motion.easeStandard`; release uses `motion.spring` (sheet rules in §5 for velocity).
- **Reduced:** crossfade 150 ms; the drag still tracks the finger (§8).

### M24. Viewer zoom

- **Trigger:** double-tap or double-click an image, pinch, or the zoom buttons.
- **Properties:** `scale` and `translate` towards the tapped point; double-tap again returns to fit. Pinch follows the fingers directly.
- **Tokens:** `motion.short` + `motion.easeStandard`.
- **Reduced:** the zoom level changes instantly; pinch still tracks.

### M25. Preview enhances

- **Trigger:** a slower rendering step finishes after the plain version is already shown: syntax highlighting from the worker, a decoded thumbnail, a parsed table.
- **Properties:** the enhanced layer fades in over the plain one (opacity only). Layout must not move: the plain version reserves the same size.
- **Tokens:** `motion.short` + `motion.easeStandard`.
- **Reduced:** instant swap.

---

## 5. Gesture-driven sheets

Sheets (M13) and the iOS viewer (M12) follow the finger. The rules below make them feel physical without fighting the browser (PR §9: no JS scroll physics, no edge-swipe back).

**Detents** (ios, signature; android has one expanded state plus hidden on phones):

| Detent | Height | When |
|---|---|---|
| medium | 50 % of the viewport (dynamic `dvh`) | Paste actions, device details |
| large | viewport − top safe area − 10 px | Viewer, settings, troubleshooting |
| hidden | 0 | Dismissed |

**Dragging:**
1. Drag starts on the grabber, the header, or the content *when the content is scrolled to the top*. Otherwise the content scrolls natively (`overscroll-behavior: contain`).
2. While dragging, the sheet's `translateY` equals the finger's movement, 1:1, with no transition. Pointer events with `setPointerCapture`; `touch-action: none` on the grabber and header only.
3. Above the top detent, rubber-band: offset = `(1 − 1 / (x · 0.55 / d + 1)) · d`, where x is the overdrag and d the viewport height (Apple's rubber-band constant).
4. Track velocity from the last 100 ms of pointer samples.

**Release:**

| Condition | Result |
|---|---|
| Downward velocity > **0.5 px/ms** (500 px/s) | Go to the next lower detent (from medium: dismiss) |
| Upward velocity > 0.5 px/ms | Go to the next higher detent |
| Otherwise | Project where the sheet would come to rest, `y + v · 0.998 / (1 − 0.998) / 1000` with v in px/s (UIKit's normal deceleration rate), and go to the nearest detent to that point |
| Dragged below 50 % of the lowest open detent's height | Dismiss, whatever the velocity |

The thresholds are starting points **(open: tune on the iPhone and Android test devices in Phase 2)**.

**The release animation** runs on `motion.spring` with the release velocity as its initial velocity. CSS `linear()` can't take an initial velocity, so the helper generates the keyframes for this one animation in JS (the same function as §6, with `v₀`) and plays them with WAAPI. If the user grabs the sheet again mid-flight, read its current `transform` (`getComputedStyle`), `cancel()` the animation, and continue the drag from there.

**Alternatives to dragging** (WCAG 2.5.7): every sheet has a close button (or responds to Esc and system back), and detents can be changed with the grabber as a button (tap toggles medium/large; it has an accessible name, `app.expand` "Expand" / `app.collapse` "Collapse").

**Android:** predictive back drives the sheet's dismiss progress where the browser exposes it **(U: not exposed to web content as of Chrome 158; system back simply closes)**.

---

## 6. Springs as CSS `linear()`

CSS has no spring. For fire-and-forget motion, sample the spring and write it as a `linear()` easing with a fixed duration (PR §4.2). For anything a gesture can interrupt, use WAAPI (§5).

**Method:**
1. Take k and c from the skin (`motion.spring`), mass 1. ω₀ = √k, ζ = c / (2√k).
2. Position from 0 to 1, starting at rest. For ζ < 1, with ω_d = ω₀√(1 − ζ²):
   `x(t) = 1 − e^(−ζω₀t) · (cos ω_d t + (ζω₀ / ω_d) · sin ω_d t)`.
   For ζ = 1: `x(t) = 1 − e^(−ω₀t) · (1 + ω₀t)`.
3. **Duration** = the time after which |1 − x(t)| stays below 0.001 (a third of a pixel on a 300 px move).
4. Sample x(t) densely (400 steps), then keep only the points needed so straight lines between them stay within 0.005 of the curve (Ramer–Douglas–Peucker). That gives ~16 points.
5. Write `linear(x₀, x₁ p₁%, …, 1)` where pᵢ is the sample time as a percentage of the duration.

**Example: iOS (`.snappy`, k 158, c 21.4).** ζ = 0.851, so it overshoots by 0.6 % and settles in **696 ms** (its *perceived* duration is about 350 ms; the rest is the imperceptible tail).

```css
--pd-motion-spring-duration: 696ms;
--pd-motion-spring: linear(0, 0.006 1.3%, 0.025 2.8%, 0.095 5.8%, 0.19 8.8%, 0.51 18%,
  0.609 21.3%, 0.694 24.5%, 0.761 27.5%, 0.822 30.8%, 0.87 34%, 0.911 37.5%,
  0.943 41.3%, 0.969 45.5%, 0.999 55.8%, 1.006 68%, 1);
```

The same method for the other skins:

| Skin | Duration | `linear()` |
|---|---|---|
| `android` | 434 ms | `linear(0, 0.005 1.3%, 0.024 2.8%, 0.098 6%, 0.201 9.3%, 0.532 18.8%, 0.631 22%, 0.717 25.3%, 0.785 28.3%, 0.845 31.5%, 0.894 34.8%, 0.931 38%, 0.963 41.8%, 0.987 45.8%, 1.012 55.3%, 1.015 65%, 1)` |
| `mac` | 730 ms | `linear(0, 0.006 1.3%, 0.023 2.5%, 0.085 5.3%, 0.16 7.8%, 0.462 17%, 0.555 20.3%, 0.635 23.5%, 0.704 26.8%, 0.765 30.3%, 0.819 34%, 0.861 37.8%, 0.9 42.3%, 0.929 47%, 0.971 58.8%, 0.991 74%, 1)` |
| `windows` | 461 ms | `linear(0, 0.019 2.3%, 0.079 5%, 0.161 7.8%, 0.464 17%, 0.557 20.3%, 0.637 23.5%, 0.706 26.8%, 0.767 30.3%, 0.817 33.8%, 0.86 37.5%, 0.899 42%, 0.929 46.8%, 0.971 58.5%, 0.991 73.8%, 1)` |
| `signature` | 594 ms | `linear(0, 0.008 1.3%, 0.029 2.5%, 0.062 3.8%, 0.113 5.3%, 0.216 7.8%, 0.593 16%, 0.702 18.8%, 0.787 21.3%, 0.858 23.8%, 0.92 26.5%, 0.968 29.3%, 1.004 32.3%, 1.036 37%, 1.047 42.8%, 1.003 70.5%, 1)` |

**Where it lives (Phase 2):** add `springEasing(spring)` to `tokens.ts`, which returns `{ easing, duration }` using the method above, and have `cssVariables()` emit `--pd-motion-spring` and `--pd-motion-spring-duration` next to the stiffness and damping it emits today. A unit test checks that the generated curve stays within 0.005 of the analytic one and ends at exactly 1. The values in this doc were generated that way; the code wins if they ever differ ([12 §1](12-tokens.md#1-tiers)).

**Notes:**
- The duration is the *settle* time, so spring-driven entrances look done at about half of it. Don't chain another animation on `transitionend` of a spring; start it at ~50 %.
- mac and windows springs are critically damped (no overshoot). On those paths a cubic-bezier is nearly identical (PR §4.2); the `linear()` is still used so every skin goes through one code path.
- Older engines without `linear()`: fall back to `motion.easeEnter` (the CSS `@supports (transition-timing-function: linear(0, 1))` check).

---

## 7. Staggering

Staggering means delaying each item in a group slightly so they arrive in sequence.

| Rule | Value |
|---|---|
| When | Only for a group that **the user caused at once** and that is on screen: several files picked and sent (M7), several devices joining in the same second (M1) |
| Step | 30 ms per item (`motion.short / 6`, rounded) |
| Most items staggered | 5. Items 6 and later appear with item 5 |
| Total added delay | ≤ 150 ms. The group must finish within `motion.medium + 150 ms` |
| Never | History loads, reconnect refills, event `items` batches, menu items, anything off-screen, anything in reduced motion or low-end mode |

**Bursts of arrivals:** if more than 3 pastes arrive within 1 s, the first animates (M11) and the rest appear without motion; the pill and the announcement are batched ([17 §4](17-accessibility-performance.md#4-screen-reader-announcements)).

---

## 8. Reduced motion

Applied when `prefers-reduced-motion: reduce` matches. A Settings switch that forces it on, regardless of the OS, is **(open)**: [settings](components/settings.md) has none today, so the app follows the OS only.

| Full motion | Reduced |
|---|---|
| Slides, zooms, scale, FLIP moves, shared-element transitions | Fade (opacity only) ≤ 150 ms at the destination; neighbours jump |
| Springs (any overshoot) | `motion.easeStandard`, ≤ 150 ms |
| Shake | None; the error message carries it |
| Indeterminate rings and pulses (M4, M5) | Static |
| Progress fill (M8, M10) | **Kept**, including the 100 ms linear smoothing |
| Android wavy progress | Plain linear bar |
| Smooth scroll to new items | Jump |
| Staggering | None |
| Drag tracking (sheets, viewer pan) | **Kept**: direct manipulation follows the finger; only the release animation is shortened |
| View Transitions | Crossfade 150 ms, or none |

**How:** the motion helper reads `matchMedia("(prefers-reduced-motion: reduce)")` (and listens for changes) and swaps keyframes, not just durations: a reduced animation is a *different* animation (opacity only), not a fast version of the same one. CSS does the same under `@media (prefers-reduced-motion: reduce)`, where `--pd-motion-*` durations become `min(token, 150ms)` and transform-based classes are overridden with opacity-only ones.

**Related settings:** `prefers-reduced-transparency` (Chromium only; Safari has no support, PR §5) turns bar blur off; see [17 §3](17-accessibility-performance.md#3-text-size-transparency-contrast-and-motion).

---

## 9. Performance rules

Target: 60 fps on a budget Android phone ([principle 9](10-principles.md#9-fast-on-a-cheap-phone), framing §6). How it's measured is in [17 §7](17-accessibility-performance.md#7-how-it-is-measured).

| # | Rule |
|---|---|
| P1 | **Animate `transform` and `opacity` only.** These run on the compositor. Any other property in a component's motion section needs a written reason. Allowed exceptions: `stroke-dashoffset` on rings and check icons ≤ 48 px; `background-color`/`color` for state changes ≤ `motion.short`; `clip-path` only after a trace shows it holds 60 fps on the reference device. |
| P2 | **No layout animation.** Never animate `height`, `width`, `top`, `left`, `margin`, `padding`, `grid-template-*` or `font-size`. Change the layout once and animate the difference with a FLIP transform (M6, M10, M19). |
| P3 | **`will-change` only while animating.** Set `will-change: transform` right before an animation and remove it on `finish`. Never in a stylesheet rule that matches list items. At most ~10 promoted layers at once. WAAPI and CSS transforms promote by themselves while running; `will-change` is for the first frame of gestures only (sheet grab). |
| P4 | **Blur only on bars and floating controls** (top bar, composer bar, tab bar, sheet grabber area), never on content, cards, the viewer or scrims (PR §5, §9). `backdrop-filter: blur(≤ 20px) saturate(≤ 180%)`. Bars must stay readable with the blur off: their background is ≥ 85 % opaque. |
| P5 | **Low-end mode** turns off: backdrop blur (solid `surfaceRaised` instead), animated shadows, View Transitions (crossfade instead), staggering, M4 pulses, the Signature table's card travel ([15 §3.6](15-visualisation.md#36-reduced-motion-and-low-end-devices)). It switches on when `navigator.hardwareConcurrency ≤ 4` and (where available) `navigator.deviceMemory ≤ 4`, **or** when the frame monitor sees more than 20 % of frames over 20 ms during app transitions in this session. It never changes *what* is shown, only how it moves. |
| P6 | **No JS animation loops.** No `requestAnimationFrame` loop that runs while nothing is changing. Progress writes are coalesced to ≤ 1 per frame and stop when progress stops. |
| P7 | **No animation during scroll** except scroll-linked M22. Arrivals while the user is scrolling don't move the list (M11). |
| P8 | **Animation never blocks input.** View Transitions are ≤ `motion.long` and only for user-requested changes. A tap during M7 or M12 is handled at once. |
| P9 | **Pause when hidden.** On `visibilitychange` to hidden, cancel decorative animations and let progress catch up on return without replaying missed motion (jump to the current state). |
| P10 | **Images in motion are decoded first.** A card → viewer transition waits for `img.decode()` of the larger image for at most 100 ms, then runs with the thumbnail scaled. |

---

## 10. Open questions

1. **(open)** Should Paste Deck have its own "Reduce motion" switch in Settings, or only follow the OS?
2. **(open)** Desktop skins: keep the M4 waiting pulse, or text only?
3. **(open)** Connecting-ring limits (5 s of rotation, "Still connecting…" at 15 s, unreachable after 3 attempts) depend on retry limits in `src/room/mesh.ts`, which retries forever today (inventory §7.6).
4. **(open)** Sheet velocity and projection thresholds, to be tuned on the test devices.
5. **(open)** View Transitions and scroll-driven animation support in Firefox and Safari: check in Phase 2 and record the fallbacks used.
6. **(U)** Windows content-dialog entrance scale (1.05 → 1) is from memory of WinUI; confirm against Fluent 2 web.
