# Shell

**Workflows:** all; mainly W1, W2, W4, W9. **Issues:** #37 (rejoin, background, offline), #39 (paste and drop anywhere), #35 (stable identity, so peers survive a reconnect). The refused-connection states need a Worker change that has no issue yet (see [States](#states), **(open)**).

## Job

Holds everything else: picks the skin before the first frame, lays the room out for the screen size, owns navigation and back, catches pastes and drops anywhere in the window, and tells the user plainly whether the room itself is reachable and what the app is doing about it.

## Anatomy

**Compact** (< 600 px), in a room:

```
┌───────────────────────────────┐ ← env(safe-area-inset-top)
│ ① Room header                 │
│   maple river tiger cloud  ⋯  │   ② room name (4 words)   ③ room menu
│   (●Everyone) (A) (T) (+)     │   ④ presence row (presence.md)
├───────────────────────────────┤
│ ⑤ Connection banner           │   only when the room socket isn't fine
├───────────────────────────────┤
│                               │
│ ⑥ Main area                   │   timeline (timeline.md), or the
│                               │   pairing view when alone (pairing.md)
│                               │
├───────────────────────────────┤
│ ⑦ Composer bar (composer.md)  │
└───────────────────────────────┘ ← env(safe-area-inset-bottom)
  ⑧ Drop/paste overlay: covers the whole window while dragging
  ⑨ Live regions: one polite, one assertive (invisible)
```

**Compact, header collapsed** (after scrolling the timeline up by more than the header height):

```
┌───────────────────────────────┐
│ maple river…   (A)(T) 2  ●  ⋯ │   name truncated, stacked avatars + count, status dot
└───────────────────────────────┘
```

**Medium** (600–839 px): same as compact; the presence row shows names next to avatars and the main area is centred with a max width of 720 px.

**Expanded** (≥ 840 px):

```
┌──────────────┬────────────────────────────────────┐
│ ⑩ Sidebar    │ ⑤ Connection banner (if any)        │
│ maple river  ├────────────────────────────────────┤
│ tiger cloud ⋯│                                    │
│ [QR]         │ ⑥ Main area                         │
│ Devices      │                                    │
│  You         │                                    │
│  Teal Mac    │                                    │
│  Amber iPhone├────────────────────────────────────┤
│ ⚙ Settings   │ ⑦ Composer                          │
└──────────────┴────────────────────────────────────┘
```

**Expanded, installed on desktop Chromium with `titleBar`** (`window-controls-overlay`):

```
┌─[⑪ title bar: drag region]────────────────────────────── ─ □ ✕ ┐
│ ◧ maple river tiger cloud   (A)(T) 2 ●                         │
├──────────────┬─────────────────────────────────────────────────┤
│ Sidebar      │ …                                               │
```

| # | Part | Notes |
|---|---|---|
| ① | Room header | Compact and medium only. In expanded, its contents live at the top of the sidebar (⑩) |
| ② | Room name | `room.code-label`. The four words with spaces, `type.headline` (compact), `type.title` (sidebar). Signature: display font |
| ③ | Room menu | `menu` flag (`app.more`). Items: Show QR code, `pairing.share-link` (or `pairing.copy-link`), About this room (`room.nothing-kept`), Settings (compact only), `room.leave` |
| ④ | Presence row | Owned by [presence](presence.md) |
| ⑤ | Connection banner | Inline, full width, under the header. Never a toast, in any skin: it describes a lasting state, not a moment |
| ⑥ | Main area | Timeline or pairing view; `overscroll-behavior-y: contain` |
| ⑦ | Composer | Owned by [composer](composer.md) |
| ⑧ | Drop/paste overlay | Shell-level; hands content to the composer |
| ⑨ | Live regions | The shell owns them; every component announces through `announce(text, "polite" \| "assertive")` |
| ⑩ | Sidebar | 280 px; room name, QR (pairing.md), devices (presence.md), Settings at the bottom (settings.md) |
| ⑪ | Title bar | `env(titlebar-area-*)`; the strip is `app-region: drag`, every control in it `no-drag` |

## Content and data

| Value | Source |
|---|---|
| Room code | `location.hash` → `roomFromHash` (`src/room/location.ts`); shown with spaces instead of dashes |
| Room status | `RoomStatus` (`src/room/connection.ts:11`): `connecting`, `connected`, `reconnecting`, `full`, `closed` |
| Attempt number, next delay | Exist in `connection.ts:59,78-80` but aren't exposed (inventory §7.2). Expose `attempt` and `nextTryAt` on the room state, plus `retryNow()` |
| Why the socket closed | Today the client can't tell (inventory §1.4). Needs the Worker to accept the upgrade and close with a reason (**(open)**, below) |
| Online/offline, visible/hidden | `navigator.onLine`, `online`/`offline`, `visibilitychange`, `pageshow` (#37) |
| Skin, scheme, hue | `data-skin`, `data-scheme`, `--pd-hue` on `<html>` from the inline start script (11 §1, 12 §2) |
| Can the user post here | `canPost` in `App.vue` (rooms: always; events: live host only) |
| In-flight transfers | Transfer state (transfer.md): used to warn before leaving |

Check against: the room code `maple-river-tiger-cloud`; a 40-character device name in the collapsed header; Arabic and emoji device names (`intl-rtl`, `intl-emoji` text as names); 8 devices in the presence row at 320 px wide; the `many/` fixture (40 files) dropped at once; a 100,000,001-byte file dropped (the over-limit fixture).

## States

### Room connection banner

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Fine | `connected` | No banner | — | — |
| Connecting (first time) | Room code in link, socket opening (inventory §2.1 connecting) | No banner for the first 1.5 s (most joins finish sooner). Then a quiet banner with a small indeterminate spinner | Wait; Leave from the menu | `room.connecting`: "Connecting to the room…" |
| Connecting, slow | Still not `welcome` after 8 s | Banner adds a hint and a button | Try now; Leave | `room.connecting-slow`: "Still connecting. Check your Wi-Fi or mobile data." Button `room.try-now`: "Try now" |
| Reconnecting | Socket closed for a network reason (inventory §2.1 reconnecting) | Banner with attempt and countdown. Peers stay in the presence row, dimmed, as "last seen" (presence.md) instead of vanishing | Try now (resets the backoff and connects at once); Leave | `room.reconnecting`: "Connection lost. Trying again in {seconds} s." After attempt 4: `room.reconnecting-long`: "Still can't reach the room (tried {attempt} times). Trying again in {seconds} s." |
| Reconnecting, transfers stopped | Socket dropped while files were moving (inventory §1.1, §7.3) | Banner as above plus one line; the transfers themselves show "Stopped" (transfer.md) | Try now | `room.transfers-stopped`: "Files that were on their way stopped. You can send them again once you're back." |
| Reconnected | `welcome` after `reconnecting` | Banner turns into a success line for 2 s, then leaves | — | `room.reconnected`: "Back in the room." |
| Too many connections (429) | Per-IP limit, 30 per minute (inventory §4). Today it looks like a drop (inventory §1.4) | Banner, no spinner; one retry after 60 s, not the usual backoff | Try now (after 60 s it's enabled); Leave | `room.refused-busy`: "Too many connections from this network right now. Trying again in {seconds} s." |
| Not allowed here (403) | Origin check (`worker/http.ts:110`): the page is served from a site that may not open rooms | Banner, final, no retry | Open the real site (link); Leave | `room.refused-origin`: "This page can't open rooms. Open Paste Deck at {host}." |
| Room full | `room-full`, 8 devices (inventory §2.1 full) | Banner, final, no retry; the main area shows the start screen's create button | Create a room; Leave | `room.full`: "This room is full: {max} devices at most. Ask someone to leave it, or create a new room." Buttons `pairing.create`: "Create a room", `room.leave`: "Leave" |
| Offline | `offline` event or `navigator.onLine === false` (inventory §2.9, #37) | Banner; retries pause (no countdown, no wasted attempts) | — (it reconnects by itself) | `app.offline`: "You're offline. Paste Deck reconnects when you're back." |
| Back online | `online` event | Reconnects at once (no backoff); banner shows Connecting, then Reconnected | — | `room.connecting` → `room.reconnected` |
| Back from the background | `visibilitychange` → visible and the socket isn't open (iOS always; Android after ~1 min frozen; PR §7) (#37) | Reconnects at once; banner says why | Try now | `room.resumed`: "Reconnecting after Paste Deck was in the background…" |
| Stuck after resume (iOS) | Socket still `CONNECTING` 8 s after resume (WebKit bug 308073, PR §7) | Banner offers a reload; the room stays in the link, so reload rejoins | Reload | `room.resume-stuck`: "Paste Deck is stuck reconnecting. Reload to rejoin maple river tiger cloud." Button `app.reload`: "Reload" |
| Left | `closed` (Leave) | No banner; the start screen appears (pairing.md) | — | `room.left` (screen reader only): "Left the room" |
| Bad message ignored | Server error messages the client drops today (inventory §2.1, §7.8) | Nothing for `unknown-peer`, `not-joined`, `already-joined`, `bad-message`. `rate-limited` and `too-big` are reported by the thing that caused them (send, transfer) | — | — |

**(open) Telling 429 and 403 apart.** A browser can't read the status of a refused WebSocket upgrade (inventory §5). Proposal: the Worker accepts the upgrade and immediately closes with an application code (`4429` rate-limited with a retry-after in the reason, `4403` origin) instead of refusing it. It costs one short-lived socket per refusal. Needs a new issue.

### Shell-level states

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| First paint | Page load | The right skin and scheme from the first frame (inline script, 11 §1). If the link has a room code: the room shell with an empty main area, not the start screen. Otherwise the start screen (pairing.md) | — | — |
| Hidden tab, arrivals waiting | Arrival while `document.hidden` | Document title gets a count; badge where supported (desktop, iOS home-screen apps with permission, PR §7). Cleared when visible | — | `app.title-new`: "{count} new · Paste Deck". Normal title `app.name`: "Paste Deck". **The room code is never put in the title** (titles end up in history sync and screen shares) |
| Dragging content over the window | `dragenter` with files or text, and `canPost` | Drop overlay (⑧) | Drop on "Everyone", or on a device (expanded: the sidebar rows; compact/medium: device chips in the overlay) | `send.drop.everyone`: "Drop to send to everyone"; on a device `send.drop.device`: "Drop to send to {device}" (keys shared with composer.md) |
| Dragging, can't post | `dragenter` and not `canPost` (start screen, event attendee, room not connected) | Overlay with the reason; drop is refused (`dropEffect = "none"`) | Cancel the drag | Start screen `app.drop-no-room`: "Join or create a room first, then drop it here." Not connected: `app.drop-not-connected`: "Not connected to the room yet. Try again in a moment." Attendee: no overlay at all |
| Dropped | `drop` | Overlay leaves; content goes to the composer with the chosen recipient; what happens next is [composer](composer.md) | — | — |
| Pasted anywhere | `paste` on the document with no editable element focused (#39) | Same hand-off to the composer as a drop, recipient = current selection | — | — |
| Paste/drop while an overlay is open | Viewer, settings or scanner open | Ignored by the shell (the overlay's own fields may take it) | — | — |
| Leaving with transfers in flight | Leave, back to the start screen, or closing the tab while files move | `confirm` flag; `beforeunload` for tab close (analogues A13). **One confirmation per Leave:** if files are moving, this one; else an unsent draft (`send.leave-draft`, composer.md); else a non-empty list (`timeline.leave-confirm`, timeline.md) | Stay; Leave anyway | `app.leave-mid-transfer`: "{count, plural, one {# file is} other {# files are}} still on their way to {devices}. Leave and stop them?" Buttons `app.stay`: "Stay", `app.leave-anyway`: "Leave and stop" |
| Shortcuts help | `?` with no field focused (desktop) | `overlay` listing the shortcuts below | Close (`app.close`) | `app.shortcuts`: "Keyboard shortcuts" |
| Layout change | Window crosses 600 or 840 px, or the pointer type changes | Layout switches at once; scroll position and focus are kept | — | — |
| Reduced motion | `prefers-reduced-motion: reduce` | Fades instead of slides; header collapse is a crossfade; drop overlay has no scale | — | — |

## Behaviour

**Navigation and back**

1. The room is a history entry: `#code` (exists, `App.vue:131`). Leaving pushes the start screen.
2. Every overlay (sheet, dialog, viewer, settings, scanner, QR enlarged, shortcuts help) calls `history.pushState({ overlay: name }, "")` without changing the URL. Back, the Android back gesture, iOS edge swipe in standalone, Esc and Alt+← / ⌘[ all go through `history.back()`, and `popstate` closes the top overlay. One back closes one layer.
3. Closing an overlay with its own button also calls `history.back()`, so the history never piles up stale overlay entries.
4. A reload with an overlay entry on top opens the room without the overlay (overlay state isn't restored).
5. Back from the room with no overlay goes to the start screen, through the "leaving with transfers" confirmation if files are moving. It never exits the room silently mid-transfer.
6. No JavaScript edge-swipe and no custom back animation (PR §9).

**Global keyboard shortcuts** (desktop; also iPad and Android with a keyboard). ⌘ on Apple, Ctrl elsewhere.

| Keys | Does | When |
|---|---|---|
| ⌘/Ctrl+V | Paste into the composer (handled by the `paste` event, not by reading the clipboard) | No editable field focused |
| ⌘/Ctrl+Enter | Send (composer.md) | Composer has content |
| ⌘/Ctrl+K | Focus the composer | Always |
| Esc | Close the top layer; if none, clear the recipient back to Everyone (presence.md) | Always |
| ⌘/Ctrl+, | Open Settings | Always |
| ⌘/Ctrl+Shift+S | Share or copy the room link (pairing.md) | In a room |
| ? | Shortcuts help | No editable field focused |

Avoid browser and OS chords (⌘Q, ⌘W, ⌘L, ⌘1–9, Ctrl+Tab). Shortcut hints appear in menus and tooltips, never as the only way to an action. **(open)** Keys for picking a recipient (Alt+1…8) collide with Option-characters on macOS keyboards; left out for now.

**Paste and drop anywhere**

1. One document-level `paste` listener and one window-level `dragenter`/`dragover`/`dragleave`/`drop` set. Components don't add their own.
2. The overlay appears on the first `dragenter` that carries `Files` or `text/plain`, and leaves on `drop`, on `dragleave` out of the window (tracked with an enter/leave counter), or on Esc.
3. Drop target is the device under the pointer (presence.md) or Everyone. The overlay highlights the current target.
4. On drop or paste the shell calls the composer with `{ items, recipient }`. Size checks, type detection, the attachments tray and sending are the composer's job.
5. On compact and medium screens the overlay lists device chips across the top so a drop on iPad split view or Android can target one device.

**Header collapse (compact, medium)**

1. The header collapses as the timeline scrolls away from the newest paste, and expands when the user scrolls back to the end or taps it.
2. The collapsed bar keeps the status dot (green fine, amber reconnecting, red final failure) so connection state is never hidden (principle 1).
3. The connection banner never collapses.

**Connection banner**

1. Shows one state at a time; the most serious wins: final (403, full) > offline > rate-limited > reconnecting > connecting.
2. The countdown updates once per second in text, but is announced only when the state changes (not every second).
3. Try now cancels the pending timer, connects at once, and resets the backoff to 1 s.
4. While the banner shows any state other than Fine, the composer's send button reflects it (composer.md: "Not connected").

**First paint and skin selection**

1. `index.html` gets `viewport-fit=cover`, `interactive-widget=resizes-content` and `<meta name="text-scale" content="scale">`.
2. An inline script before the CSS reads `pd.appearance`, `pd.scheme`, `pd.hue` from `localStorage` (settings.md), runs the skin rule (11 §1), honours `?skin=`, and sets `data-skin`, `data-scheme` and `--pd-hue` on `<html>`. Then it sets `theme-color` (light and dark variants) and the `body` background to the top bar colour, so Safari's toolbar tint matches (PR §5).
3. The manifest's `background_color` and `theme_color` match the default skin's `bg` so the splash doesn't flash pink.
4. The Signature display font is preloaded only when `data-skin="signature"`.
5. With a room code in the link, the room shell renders immediately with Connecting (no start screen flash).

**Safe areas**

1. Header: `padding-top: env(safe-area-inset-top)`. Composer: `padding-bottom: max(env(safe-area-inset-bottom), 8px)`. Both: left and right insets in landscape.
2. Full-height layout uses `100dvh`; the composer stays above the on-screen keyboard (`interactive-widget=resizes-content` on Android; `visualViewport` on iOS, composer.md).
3. Never draw fake status bars or home indicators (PR §9).

**Window-controls overlay**

1. Manifest: `"display_override": ["window-controls-overlay", "standalone"]`.
2. When `navigator.windowControlsOverlay.visible`, the title bar (⑪) shows the app icon, the room name, the stacked avatars with count and the status dot, inside `env(titlebar-area-x/width/height)`. The sidebar starts below it.
3. The connection banner stays in the content area; the title bar only shows the dot.
4. When the user turns the overlay off, everything moves back to the sidebar header with no reload.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Header | `size.bar` 44, large-title style room name that shrinks into the bar on scroll; glass bar with solid fallback | Top app bar 64, collapses to small on scroll; tonal `surface` | No header: sidebar (expanded) or a 52 (`mac`) / 32+ (`windows`) toolbar in medium | Header 56, room name in the display font |
| Room menu | `menu`: pull-down from "⋯" | `menu`: "⋮" | `menu`: "⋯" button and right-click on the room name | follows the device's family |
| Banner | Inline, `surfaceRaised`, `type.footnote` | Inline, tonal, `type.body` | Inline; `windows` uses InfoBar styling | Inline, hue-tinted |
| Back | System gestures + history | Predictive back + history | Esc, Alt+← / ⌘[ | follows family |
| Title bar | — | — | `titleBar` when installed in Chromium | follows family |
| Drop overlay | Only appears on iPad (drag from another app) | Rare (split screen) | Main use | Signature table visual (15-visualisation) |

## Motion

Moments are defined in [13-motion](../13-motion.md); this spec only says which apply.

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Banner enters / leaves (M16) | `translateY(-100%) → 0` + `opacity`; overlays the top of the main area (which gets matching `scroll-padding-top`), never pushes content | enter `motion.medium` + `motion.easeEnter`; leave `motion.short` + `motion.easeExit` | Fade 150 ms |
| Banner changes state | Text crossfade | `motion.short` + `motion.easeStandard` | Instant |
| Header collapse (M22) | Scroll-linked `transform` and `opacity` (scroll-driven animation; `IntersectionObserver` fallback) | follows scroll | 100 ms fade, no translate |
| Drop overlay (M21) | `opacity` with a dashed outline; the target under the pointer highlights. No scaling | `motion.short` + `motion.easeEnter` / `motion.easeExit` | Same, 100 ms |
| Overlay open/close (M13 sheets, M14 dialogs) | Owned by the overlay; sheets use `motion.spring` (interruptible) | — | Fade 150 ms |
| Skin, scheme or accent change (M18) | Root View Transition crossfade; system-driven changes are instant | `motion.medium` + `motion.easeStandard` | Instant |
| Socket drop (M2) | Presence row dims at once instead of seven avatars leaving | `motion.short`, opacity | Same |
| Layout class change | None | — | — |

## Accessibility

- Landmarks: header `role="banner"` (compact) or the sidebar `<aside aria-label="Room">` (expanded); `<main>` for the timeline; the composer is a `<form aria-label="Send">`.
- Connection banner: `role="status"` (polite) for connecting, reconnecting, offline, resumed; `role="alert"` for final states (403, full) and for stuck-after-resume. Countdown text is `aria-live="off"` inside it; only state changes are announced.
- Live regions: one polite and one assertive region in the shell, always mounted, so announcements are never lost when a component unmounts.
- Status dot always has text: `aria-label` "Connected" / "Reconnecting" / "Not connected", and colour is never the only cue (the banner says it in words).
- Focus: opening an overlay moves focus into it; closing returns it to the control that opened it. After Leave, focus goes to the start screen's first action.
- Drop overlay: never the only way. Every drop and paste has a button equivalent (the composer's attach button, the device's menu "Send only to …").
- Shortcuts: listed in the help overlay and in menu items (`aria-keyshortcuts`).
- Title bar controls keep the platform target size (`size.target`).
- Text follows the OS size; the header and banner wrap rather than truncate the banner text.

## Acceptance checks

- `data-test="app-shell"` carries `data-layout="compact|medium|expanded"` that switches at 600 and 840 px.
- With `?skin=android` the first painted frame already has `data-skin="android"` (no class change after mount).
- Opening the settings overlay and pressing browser back closes it and stays in the room; pressing back again goes to the start screen.
- With a room code in the link, the start screen is never rendered.
- `data-test="room-banner"` is absent while connected and for the first 1.5 s of connecting.
- Reconnecting shows attempt and seconds; `data-test="room-try-now"` triggers an immediate connect (fake timer test: no wait).
- `offline` event stops the retry timer; `online` connects at once.
- `visibilitychange` to visible with a closed socket connects at once and shows `room.resumed`.
- `room-full` shows `data-test="room-full-new"` and no retry happens.
- A `paste` event with a file while no field is focused reaches the composer with recipient Everyone; with a text field focused, the shell ignores it.
- Dropping on a device row hands the composer that device's id as recipient.
- Drag over the start screen shows `app.drop-no-room` and the drop is refused.
- `document.title` never contains the room code.
- Leaving with an in-flight transfer asks first; leaving without one doesn't.
- Every overlay adds exactly one history entry and removes it on close.
- In reduced motion, no element changes `transform` during banner or overlay transitions.
