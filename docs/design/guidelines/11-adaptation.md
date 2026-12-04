# Adapting to the device

**Status:** Phase 1, revised 2026-12-04. Platform numbers come from the [platform reference](../research/02-platform-reference.md) (cited as PR §n).

Paste Deck has one look. This doc says what still changes from device to device: layout, input and a few behaviours. Component specs refer to the **layouts** (§3) and **behaviour flags** (§5) defined here instead of repeating them.

## 1. One look

The same visual system everywhere: the circuit board drawing ([15](15-visualisation.md)), the terminal rules ([principle 5](10-principles.md#5-a-terminal-not-a-toy)), the themes and ladders, the fonts and the type scale ([12](12-tokens.md)). Nothing visual depends on the platform:

| Never per platform | Instead |
|---|---|
| Fonts (SF, Roboto, Segoe) | Google Sans Flex, Space Grotesk and a monospace stack, bundled |
| Accent colour (system blue, Material You, Windows accent) | The chosen theme |
| Corner radii, shadows, glass, tonal elevation | Square, flat, the line ladder |
| Platform progress styles (rings, wavy bars, ProgressRing) | Stepped meters and lit trace segments |
| Platform motion curves and springs | One motion set, no springs ([13](13-motion.md)) |
| Snackbars vs inline status vs InfoBars | Inline state words, plus an inverse toast for failures with an action |

There is no skin detection, no `data-skin`, and no `?skin=` override. The prototype's "Platform" switcher only changes frame size and pointer type for testing.

## 2. What adapts

| Aspect | Driven by | Section |
|---|---|---|
| Compact or expanded layout | The app container's width (840 px) | §3 |
| Sheets vs dialogs and side panels | Layout class | §5 `overlay` |
| Target and control sizes | Pointer: `(pointer: coarse)` vs fine | §4 |
| Hover affordances | `(hover: hover) and (pointer: fine)` | §4 |
| Safe areas | `env(safe-area-inset-*)` | §3 |
| Keyboard shortcuts and their glyphs | Keyboard present; ⌘ on Apple, Ctrl elsewhere | §4 |
| Share in, share out, saving files | What the platform supports | §5 |
| Haptics | Android only (`navigator.vibrate`) | §5 |
| Colour scheme | Theme + system light/dark ([12 §2](12-tokens.md#2-themes)) | — |
| Contrast | `prefers-contrast: more` raises secondary and line values | [12 §4](12-tokens.md#4-values-per-theme) |
| Motion | `prefers-reduced-motion` | [13 §6](13-motion.md#6-reduced-motion) |

## 3. Layouts

Two classes, measured on the **app container's width** (a `ResizeObserver` or container query on the root, not the viewport, so an embedded or split window behaves correctly):

| Class | Width | Typical devices |
|---|---|---|
| **compact** | < 840 px | Phones, small tablets in portrait, narrow windows |
| **expanded** | ≥ 840 px | Tablets in landscape, laptops, desktops, projectors |

Inside compact, lists are capped at 720 px wide and centred, and the room board uses its dense variant (smaller chip, packages and type; see [15 §3](15-visualisation.md#3-the-room-board)).

### Room, compact

```
┌──────────────────────────────┐ ← safe-area-inset-top + 12 px
│ ROOM                     [▦] │  eyebrow, the four words, status line; Add device
│ maple river tiger cloud      │
│ 3 devices · 1 relayed        │
├──────────────────────────────┤
│        D1         D2         │
│          ╲       ╱           │  the board, sized to the space above the
│     D3 ── [ YOU ] ── D4      │  sheet at its middle stop
│                              │
├━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┤ ← sheet, strong top rule
│ ▬  Timeline 12  You sent a … │  peek row (68 px): handle, count, latest line
│ ┌──────────────────────────┐ │
│ │ card                     │ │  newest first
│ └──────────────────────────┘ │
├──────────────────────────────┤
│ [+] [ Paste or type      ] [→]│  composer; safe-area-inset-bottom below
└──────────────────────────────┘
```

- **The timeline is a bottom sheet over the board** with three stops: **peek** (68 px: handle row only), **mid** (36 % of the area, between 190 and 380 px, leaving at least 340 px for the board) and **full** (all but a 64 px rail). The board is laid out for the space above the sheet at mid.
- At **full**, the board tucks away and a **rail** of square device tiles (44 px targets, `role="radiogroup"` "Send to", Everyone first) stays at the top, so presence is never hidden ([principle 1](10-principles.md#1-the-other-screen-is-the-point)).
- An empty timeline keeps the sheet at peek; an empty room has no sheet until something has been sent or received.
- The compact list is **newest first**, so the latest paste is next to the handle.
- Sheet gestures: [13 §5](13-motion.md#5-the-timeline-sheet).

### Room, expanded

```
┌──────────────────────────────────────┃──────────────────────┐
│ ROOM  maple river tiger cloud    [▦] ┃ Timeline 12          │
│ 3 devices · 1 relayed                ┃ ┌──────────────────┐ │
│                                      ┃ │ card             │ │  oldest first,
│        D1              D2            ┃ └──────────────────┘ │  pinned to the end
│          ╲            ╱              ┃ ┌──────────────────┐ │
│     D3 ──── [ YOU ] ──── D4          ┃ │ card             │ │
│                                      ┃ └──────────────────┘ │
│                                      ┃ [+] [ Paste or type ]│
└──────────────────────────────────────┃──────────────────────┘
                                       ↑ strong rule between regions
```

- Board on the left, flexible. Timeline column on the right, `clamp(380px, 38%, 520px)`, with the composer at its bottom.
- The timeline column is **oldest first, pinned to the end**: new items appear at the bottom next to the composer unless the user has scrolled up.
- The board is laid out for the full height of its region (minus the header).

### Event host

| | compact | expanded |
|---|---|---|
| Regions | Header, board (compact variant), "Your posts" list, composer | Event panel (296 px) │ header + board (full variant) │ posts column `clamp(360px, 36%, 480px)` with composer |
| Event panel (links, usage, controls) | A bottom sheet opened by the **Event** button in the header | Always visible on the left |
| Present | From the sheet, or the **P** key | Panel button, or **P** |

### Event attendee

| | compact | expanded |
|---|---|---|
| Regions | Header (title, status, the board as a strip, expiry) above the feed | Side region (300 px: title, status, board in compact variant, expiry, report links) │ feed |
| Feed | Newest first, max 720 px wide | Same |

### Presenter (projector)

Always one full-window layout, sized in container-height units so it scales on any projector: the QR code, the call to action, the board (projector variant), the count and the latest post. Never the host link.

### Safe areas

- Headers add `env(safe-area-inset-top)` to their top padding; the composer, the feed's last item and bottom sheets add `env(safe-area-inset-bottom)`.
- Floating close buttons (viewer) sit at `12px + env(safe-area-inset-top)`.
- `viewport-fit=cover` is set so the insets are real numbers on notched phones.

## 4. Input

| Input | Rules |
|---|---|
| **Touch** (`pointer: coarse`) | `--pd-size-target` 44 px, `--pd-size-control` 44 px. `touch-action: manipulation`; `-webkit-tap-highlight-color: transparent` with our own pressed state (inverse for a frame, or sunken fill); long-press (≈ 500 ms, cancelled by movement) opens the `menu` |
| **Fine pointer** | `--pd-size-target` 32 px, `--pd-size-control` 36 px. Hover adds emphasis (sunken fill on rows, strong border on packages) but never reveals the only way to an action |
| **Always 44 px** | Seats on the board, the via, the sheet handle, rail tiles and the viewer close button, whatever the pointer: they are small drawings with an invisible hit area padded out to 44 px |
| **Hybrids** | Listen for `(pointer: coarse)` changes and switch sizes at runtime (iPad with trackpad, touch laptops) |
| **Keyboard** | ⌘/Ctrl+V pastes into the composer from anywhere; ⌘/Ctrl+Enter sends; Esc closes the top layer; ⌘/Ctrl+K focuses the composer; arrow keys move between seats in the board's radiogroup; Up/Down move the sheet between stops when its handle has focus; **P** presents (event host, when no field has focus); in the presenter, **P** closes and **F** goes full screen. Shortcut glyphs: ⌘ on Apple devices, Ctrl elsewhere |
| **Paste** | A document-level `paste` handler; no clipboard permission needed (PR §7) |
| **Drop** | Anywhere in the window; onto a package on the board to send to that device only |
| **Screen readers** | Each component lists roles, names and announcements; arrivals and delivery go through one polite live region, failures through an assertive one ([17 §4](17-accessibility-performance.md#4-screen-reader-announcements)) |

## 5. Behaviour flags

The only behavioural differences. Components read these; none of them changes how anything looks.

| Flag | compact | expanded | Notes |
|---|---|---|---|
| `overlay` (secondary content) | Bottom sheet: overlay surface, strong top rule, grabber, drag down or Esc or back to close | Centred dialog (max 420 px) or, for the event panel, the side region | Every overlay pushes a history entry so system back closes it |
| `menu` (actions on a paste or device) | Menu from a "⋯" button; long-press opens it | Same, plus right-click and Shift+F10 | Overlay surface, strong border, square |
| `confirm` (destructive) | Dialog, Cancel focused first | Same | Never an action sheet |
| `status` (transient feedback) | Inline on the thing (label swap for 2 s, e.g. Copy → Copied); failures with an action also raise an **inverse toast** above the composer | Same | One toast at a time; 10 s when it has an action, paused while hovered or focused (WCAG 2.2.1) |

| Flag | iOS / iPadOS | Android | Desktop (Mac, Windows, Linux) |
|---|---|---|---|
| `back` | System back gesture and history | Same; predictive back where the browser supports it | Esc closes the top layer; Alt+← / ⌘[ go back |
| `haptics` | Off (no `navigator.vibrate`) | `vibrate(15)` on arrival and confirmed delivery; opt-out in Settings | Off |
| `scan` (QR) | Camera via `getUserMedia`, bundled decoder | `BarcodeDetector`, bundled decoder as fallback | Only if a camera exists |
| `shareIn` | None: the composer's picker is one tap away | `share_target` when installed | `file_handlers` when installed in Chromium; drag and drop always |
| `shareOut` | `navigator.share` for links and files | `navigator.share` | `navigator.share` where it exists, otherwise Copy |
| `save` (received file) | `navigator.share({ files })` → Save to Files/Photos; `<a download>` fallback | `<a download>` | `showSaveFilePicker` where available, else `<a download>` |
| `titleBar` | — | — | `window-controls-overlay` when installed in Chromium: the four words and status line move into the title bar |
| `sound` | Optional arrival sound, off by default | Same | Same |

Detection is by capability (`"share" in navigator`, `"vibrate" in navigator`, `"BarcodeDetector" in window`, `"showSaveFilePicker" in window`), not by user agent. The one user-agent check left is the shortcut glyph (⌘ vs Ctrl).
