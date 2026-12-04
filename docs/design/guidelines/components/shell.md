# Shell

**Workflows:** all; mainly W1, W2, W4, W9. **Issues:** #37 (rejoin, background, offline), #39 (paste and drop anywhere), #35 (stable identity, so devices survive a reconnect). The refused-connection states need a Worker change that has no issue yet (see [States](#states), **(open)**).

## Job

Holds everything else: sets the theme before the first frame, lays the room out for the container width, owns navigation and back, catches pastes and drops anywhere in the window, and says in a few words whether the room itself is reachable.

## Anatomy

**Compact** (container < 840 px), in a room with other devices. Prototype: `OrbitRoom.vue`.

```
┌───────────────────────────────┐ ← env(safe-area-inset-top)
│ ROOM                      [⌗] │ ① eyebrow  ③ add a device (QR)
│ maple river tiger cloud       │ ② room words
│ 3 devices · 1 relayed         │ ④ status line
├───────────────────────────────┤
│ ⑤ Offline · retry in 4 s  Try now │ only when the room socket isn't fine
├───────────────────────────────┤
│                               │
│ ⑥ Board (15 §3)               │   the circuit board: you, devices, traces
│                               │
├═══════════════════════════════┤ ← strong rule: sheet top
│ ▔▔  Timeline 12  You sent a…  │ ⑦ timeline sheet (peek / mid / full)
│ cards…                        │
├───────────────────────────────┤
│ ⑧ Composer (composer.md)      │
└───────────────────────────────┘ ← env(safe-area-inset-bottom)
  ⑨ Drop/paste overlay: covers the window while dragging
  ⑩ Live regions: one polite, one assertive (invisible)
  ⑪ Toast: inverse video, above the composer
```

At the sheet's **full** stop the board tucks into a 64 px **rail** of square device tiles (presence.md) so presence stays visible.

**Compact, alone** (no other device): the board shows only your chip and the pairing card in a dashed socket (pairing.md). The sheet stays at peek, or is absent while the list is empty.

**Expanded** (≥ 840 px):

```
┌────────────────────────────────┃──────────────────────┐
│ ROOM                       [⌗] ┃ Timeline 12          │
│ maple river tiger cloud        ┃──────────────────────│
│ 3 devices · 1 relayed          ┃ cards, oldest first, │
│ ⑤ banner (if any)              ┃ pinned to the end    │
│                                ┃                      │
│ ⑥ Board                        ┃                      │
│                                ┃──────────────────────│
│                                ┃ ⑧ Composer           │
└────────────────────────────────┃──────────────────────┘
                                 ↑ strong rule between regions
```

| # | Part | Notes |
|---|---|---|
| ① | Eyebrow | `room.eyebrow` "Room". `--pd-font-label`, caption size, uppercase, `text-secondary` |
| ② | Room words | `room.code-label`. Four words with spaces, `--pd-font-label`, title size, one line with ellipsis; full words in `title` |
| ③ | Add a device | Square icon button (QR icon), opens the pairing card as a dialog (expanded) or sheet (compact). Hidden when alone (the board already shows the card) |
| ④ | Status line | `room.status` built from parts joined by " · ": "{n} devices", "{n} relayed", "{n} connecting", "room full". Alone: `room.status-alone` "Just you so far". Reconnecting: `room.reconnecting` "Reconnecting…". Tabular numbers |
| ⑤ | Connection banner | Full-width well (`surface-sunken`, 1 px `border`) under the header. One line: icon, state words, at most one action. Never a toast |
| ⑥ | Board | Owned by [15 §3](../15-visualisation.md#3-the-room-board) |
| ⑦ | Timeline | Owned by [timeline](timeline.md). Compact: bottom sheet. Expanded: right column |
| ⑧ | Composer | Owned by [composer](composer.md) |
| ⑨ | Drop/paste overlay | Shell-level; hands content to the composer |
| ⑩ | Live regions | The shell owns them; components call `announce(text, "polite" \| "assertive")` |
| ⑪ | Toast | `surface-inverse` / `on-inverse`, 1 px `border-strong`, square, no shadow. One at a time, for a moment (a failure with Send again), never a lasting state |

**Hierarchy** ([12-tokens](../12-tokens.md)): header, board and timeline column all sit on `bg`. Regions are separated by 1 px `border-strong` rules, never by fills. Cards are `surface` with 1 px `border`. Sheets, menus, popovers and dialogs are `surface-overlay` with 1 px `border-strong` and no shadow.

**Prototype gap:** the room header still has a "?" button that opens a legend ("Direct / Relayed / Sending / Sent"). Remove it: no legends. The relay explanation lives behind the via (15 §3).

## Content and data

| Value | Source |
|---|---|
| Room code | `location.hash` → `roomFromHash` (`src/room/location.ts`); shown with spaces instead of dashes |
| Room status | `RoomStatus` (`src/room/connection.ts:11`): `connecting`, `connected`, `reconnecting`, `full`, `closed` |
| Attempt number, next delay | In `connection.ts:59,78-80` but not exposed (inventory §7.2). Expose `attempt` and `nextTryAt`, plus `retryNow()` |
| Device counts for the status line | `room.state.peers`, link states from presence.md |
| Why the socket closed | The client can't tell today (inventory §1.4). Needs the Worker change below **(open)** |
| Online/offline, visible/hidden | `navigator.onLine`, `online`/`offline`, `visibilitychange`, `pageshow` (#37) |
| Theme, scheme, hue | `data-theme`, `data-scheme`, `--pd-hue` on `<html>` from the inline start script ([11 §1](../11-adaptation.md#1-one-look), [12-tokens](../12-tokens.md)) |
| Layout class | Container width of the app root (`ResizeObserver`), not the viewport: compact < 840, expanded ≥ 840 |
| Can the user post here | `canPost` in `App.vue` (rooms: always; events: live host only) |
| In-flight transfers | Transfer state (transfer.md), to warn before leaving |

Check against: `maple-river-tiger-cloud`; `mechanic hospital universe category` at 320 px (ellipsis, no wrap); 8 devices; Arabic and emoji device names; the `many/` fixture (40 files) dropped at once; a 100,000,001-byte file dropped.

## States

### Room connection banner

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Fine | `connected` | No banner | — | — |
| Connecting (first time) | Socket opening (inventory §2.1) | No banner for the first 1.5 s. Then the banner with the word only (no spinner) | Leave from the menu | `room.connecting` "Connecting…" |
| Connecting, slow | No `welcome` after 8 s | Banner adds an action | Try now; Leave | `room.connecting-slow` "Still connecting" + `room.try-now` "Try now" |
| Reconnecting | Socket closed for a network reason | Banner with a countdown. Devices stay on the board, dimmed ("last seen", presence.md). Status line says `room.reconnecting` | Try now; Leave | `room.reconnecting-banner` "Offline · retry in {seconds} s" + "Try now". After attempt 4: `room.reconnecting-long` "Offline · try {attempt} · retry in {seconds} s" |
| Transfers stopped | Socket dropped while files moved (inventory §1.1, §7.3) | Banner as above; the cards and traces say FAILED (transfer.md) | Try now | — (the cards carry it) |
| Reconnected | `welcome` after `reconnecting` | Banner shows the word for 2 s, then leaves | — | `room.reconnected` "Back" |
| Too many connections (429) | Per-IP limit, 30 a minute | Banner; one retry after 60 s | Try now (enabled after 60 s); Leave | `room.refused-busy` "Too many connections · retry in {seconds} s" |
| Not allowed here (403) | Origin check (`worker/http.ts:110`) | Banner, final | Link to {host}; Leave | `room.refused-origin` "Rooms open only at {host}" |
| Room full | `room-full`, 8 devices | Banner, final; main area shows Create a room | Create; Leave | `room.full` "Room full · {max} devices" + `pairing.create` "Create a room" |
| Offline | `offline` or `navigator.onLine === false` | Banner; retries pause (no countdown) | — | `app.offline` "Offline" |
| Back online | `online` | Connects at once (no backoff) | — | `room.connecting` → `room.reconnected` |
| Back from the background | `visibilitychange` → visible and the socket isn't open (#37) | Connects at once | Try now | `room.resumed` "Reconnecting…" |
| Stuck after resume (iOS) | Socket still `CONNECTING` 8 s after resume (WebKit bug 308073) | Banner with Reload; the room stays in the link | Reload | `room.resume-stuck` "Stuck reconnecting" + `app.reload` "Reload" |
| Left | `closed` (Leave) | Start screen (pairing.md) | — | `room.left` (screen reader only) "Left the room" |
| Bad message ignored | `unknown-peer`, `not-joined`, `already-joined`, `bad-message` | Nothing. `rate-limited` and `too-big` are reported by what caused them | — | — |

Banner priority, one at a time: final (403, full) > offline > rate-limited > reconnecting > connecting.

**(open) Telling 429 and 403 apart.** A browser can't read the status of a refused WebSocket upgrade (inventory §5). Proposal: the Worker accepts the upgrade and closes at once with `4429` (retry-after in the reason) or `4403`. Needs a new issue.

### Shell-level states

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| First paint | Page load | The right theme and scheme from the first frame. With a room code: the room shell with Connecting, never the start screen | — | — |
| Hidden tab, arrivals waiting | Arrival while `document.hidden` | Title count; badge where supported. Cleared when visible | — | `app.title-new` "{count} new · Paste Deck". The room code is never in the title |
| Dragging content over the window | `dragenter` with files or text, and `canPost` | Drop overlay ⑨ | Drop on Everyone or on a device | `send.drop.everyone` "Everyone"; `send.drop.device` "{device}" |
| Dragging, can't post | Start screen, attendee, room not connected | Overlay with the reason; drop refused | Cancel | `app.drop-no-room` "Join a room first"; `app.drop-not-connected` "Not connected". Attendee: no overlay |
| Dropped / pasted anywhere | `drop`, or `paste` with no editable element focused (#39) | Content goes to the composer with the current recipient | — | — |
| Paste/drop while an overlay is open | Viewer, settings, scanner | Ignored by the shell | — | — |
| Leaving with transfers in flight | Leave, back, or closing the tab while files move | Confirm dialog; `beforeunload` for tab close. One confirmation per Leave: files moving, else an unsent draft (composer.md), else a non-empty list (timeline.md) | Stay; Leave | `app.leave-mid-transfer` "Stop {count} transfers and leave?" + `app.stay` "Stay" / `app.leave-anyway` "Leave" |
| Shortcuts help | `?` with no field focused | Dialog listing the shortcuts | Close | `app.shortcuts` "Keyboard shortcuts" |
| Layout change | Container crosses 840 px, or the pointer type changes | Switches at once; scroll position, focus, sheet stop kept | — | — |
| Reduced motion | `prefers-reduced-motion: reduce` | Sheet and toast fade instead of slide (13-motion) | — | — |

## Behaviour

**Navigation and back**

1. The room is a history entry: `#code` (`App.vue:131`). Leaving pushes the start screen.
2. Every overlay (sheet opened by a button, dialog, viewer, settings, scanner, enlarged words, shortcuts) calls `history.pushState({ overlay: name }, "")` without changing the URL. Back, Android back, Esc and Alt+← / ⌘[ go through `history.back()`; `popstate` closes the top overlay. One back closes one layer.
3. Closing an overlay with its own button also calls `history.back()`.
4. The timeline sheet's stops are not history entries (it's part of the room, not an overlay).
5. A reload with an overlay entry on top opens the room without the overlay.
6. Back from the room with no overlay goes to the start screen, through the leave confirmation if needed.
7. No JavaScript edge-swipe and no custom back animation.

**Global keyboard shortcuts** (any device with a keyboard). ⌘ on Apple, Ctrl elsewhere.

| Keys | Does | When |
|---|---|---|
| ⌘/Ctrl+V | Paste into the composer (via the `paste` event) | No editable field focused |
| ⌘/Ctrl+Enter | Send (composer.md) | Composer has content |
| ⌘/Ctrl+K | Focus the composer | Always |
| Esc | Close the top layer; if none, set the recipient back to Everyone (presence.md) | Always |
| ⌘/Ctrl+, | Settings | Always |
| ⌘/Ctrl+Shift+S | Share or copy the room link | In a room |
| ? | Shortcuts help | No editable field focused |

Avoid browser and OS chords (⌘Q, ⌘W, ⌘L, ⌘1–9, Ctrl+Tab). Shortcut hints appear only in tooltips and the help dialog. **(open)** Recipient keys (Alt+1…8 collide with Option characters on macOS).

**Paste and drop anywhere**

1. One document-level `paste` listener and one window-level drag set. Components don't add their own.
2. The overlay appears on the first `dragenter` carrying `Files` or `text/plain`; leaves on `drop`, `dragleave` out of the window (enter/leave counter) or Esc.
3. Expanded: the board's seats are the drop targets (the device under the pointer goes inverse). Compact: the overlay shows a row of square device tiles across the top plus Everyone.
4. On drop or paste the shell calls the composer with `{ items, recipient }`. Size checks, detection and sending are the composer's job.

**Timeline sheet (compact)**

1. Three stops: **peek** (68 px: grabber, "Timeline", count, latest line), **mid** (36 % of the area, between 190 and 380 px, leaving at least 340 px for the board), **full** (area height minus the 64 px rail).
2. The handle is a button (`role="button"`, `aria-expanded`): tap or Enter/Space toggles mid ↔ full; ↑/↓ move one stop. Dragging follows the finger 1:1; past the ends it moves at one third speed; on release it projects the flick (velocity × 180 ms) and settles on the nearest stop.
3. While alone, or with an empty list, the sheet stays at peek (or is absent). After a send from full, it drops to mid.
4. At full, the board is replaced by the rail (presence.md). Mid: the board is laid out in the space above the sheet. Peek: the board centres in the remaining space.

**Connection banner**

1. The countdown text updates once a second (tabular numbers) but is announced only when the state changes.
2. Try now cancels the timer, connects at once, resets the backoff to 1 s.
3. While the banner shows anything but Fine, the composer's Send reflects it (composer.md).

**First paint**

1. `index.html` gets `viewport-fit=cover`, `interactive-widget=resizes-content` and `<meta name="text-scale" content="scale">`.
2. An inline script before the CSS reads `pd.theme`, `pd.scheme`, `pd.hue` (settings.md), resolves the scheme (Phosphor and Amber force dark, Paper forces light), sets `data-theme`, `data-scheme` and `--pd-hue` on `<html>`, and sets `theme-color` and the `body` background to the theme's `bg`.
3. The manifest's `background_color` and `theme_color` are Mono dark `#000000` / light `#ffffff` variants (no splash flash).
4. Google Sans Flex and Space Grotesk are bundled (`@fontsource-variable/*`), Latin subset, `font-display: swap`; never fetched from another site.
5. With a room code in the link, the room shell renders immediately with Connecting.

**Safe areas and keyboard**

1. Header: `padding-top: env(safe-area-inset-top)`. Composer: `padding-bottom: max(env(safe-area-inset-bottom), 8px)`. Left and right insets in landscape.
2. Full height is `100dvh`; the composer stays above the on-screen keyboard (composer.md).
3. Never draw fake status bars.

**Installed desktop window** (`display_override: ["window-controls-overlay", "standalone"]`): when the overlay is visible, the title-bar strip shows the room words and the status line inside `env(titlebar-area-*)` (`app-region: drag`, controls `no-drag`); the banner stays in the content.

## Platform differences

Layout and input only; the look is the same everywhere ([11-adaptation](../11-adaptation.md)).

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Timeline | Bottom sheet over the board, three stops | Right column, strong rule on its left |
| Add a device | Sheet | Dialog |
| Drop targets | Tile row in the overlay | Seats on the board |

| Aspect | Touch (`pointer: coarse`) | Pointer (`pointer: fine`) |
|---|---|---|
| Targets | `--pd-size-target` 44 px | 32 px (board seats, sheet handle, rail tiles stay 44) |
| Hover | None | Seats and rows get a `border-strong` → `text` border on hover; never the only way to an action |
| Back | System back gesture + history | Esc, Alt+← / ⌘[ |

## Motion

Moments are in [13-motion](../13-motion.md).

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Banner enters / leaves (M16) | `translateY(-100%) → 0` + opacity; overlays the top of the main area, never pushes it | enter `--pd-motion-medium` `ease-enter`; leave `--pd-motion-short` `ease-exit` | Fade 150 ms |
| Banner state change | Text swaps | Instant | Instant |
| Sheet between stops (M13) | `transform` only; drag 1:1, release eased | `--pd-motion-long` `ease-enter` | Fade-and-move ≤ 150 ms; drag still tracks |
| Board tucks into the rail | Board `translateY(-24px) scale(0.92)` + fade; rail fades in | `--pd-motion-long` `ease-standard` | Fade 150 ms |
| Toast (M16) | `translateY(8px) → 0` + opacity | `--pd-motion-medium` `ease-enter` | Fade 150 ms |
| Drop overlay (M21) | Opacity; target seat goes inverse | `--pd-motion-short` | Same, 100 ms |
| Theme or scheme change (M18) | Instant swap of variables | — | — |
| Socket drop (M2) | Board dims at once (opacity 0.45), no per-device animation | `--pd-motion-short` | Same |

## Accessibility

- Landmarks: `<section aria-label="Room">` for header + board; `<section aria-label="Timeline">` for the sheet or column; the composer is a `<form aria-label="Send">`.
- Banner: `role="status"` for connecting, reconnecting, offline, resumed; `role="alert"` for final states and stuck-after-resume. The countdown is inside an `aria-live="off"` span.
- Live regions: one polite and one assertive, always mounted.
- The status line is real text; colour never carries state alone.
- Focus: an overlay takes focus and returns it to its opener on close. After Leave, focus goes to the start screen's first action.
- Drop is never the only way: the composer's attach button and the recipient on the board cover it.
- Shortcuts: `aria-keyshortcuts` on the controls they trigger.
- Text follows the OS size; the banner wraps rather than truncates.

## Acceptance checks

- `data-test="app-shell"` carries `data-layout="compact|expanded"` and switches when its container crosses 840 px (not the viewport).
- With `?theme=phosphor` the first frame already has `data-theme="phosphor"` and `data-scheme="dark"`.
- No element in the shell has a non-zero `border-radius`, a `box-shadow` or a gradient background (computed-style test over the room).
- Settings overlay + browser back closes it and stays in the room; back again goes to the start screen.
- With a room code in the link, the start screen is never rendered.
- `data-test="room-banner"` is absent while connected and for the first 1.5 s of connecting.
- Reconnecting shows "Offline · retry in {n} s"; `data-test="room-try-now"` connects at once (fake timers).
- `offline` stops the retry timer; `online` connects at once.
- `room-full` shows `data-test="room-full-new"` and no retry.
- `data-test="room-status"` reads "3 devices · 1 relayed" for 2 other devices with one relayed; "Just you so far" when alone.
- No `data-test="room-key"` (legend) exists.
- Timeline handle: Enter toggles mid/full; ↑/↓ step through peek/mid/full; at full `data-test="rail"` is present.
- A `paste` event with a file while nothing is focused reaches the composer with the current recipient; with a field focused the shell ignores it.
- Dropping on a seat hands the composer that device's id.
- `document.title` never contains the room code.
- Leaving with an in-flight transfer asks first; without one it doesn't.
- Every overlay adds exactly one history entry and removes it on close.
- Reduced motion: no `transform` changes during banner, sheet or toast transitions.
