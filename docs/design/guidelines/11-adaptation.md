# Adapting to the device

**Status:** Phase 1 draft, December 2026. Numbers come from the [platform reference](../research/02-platform-reference.md) (cited as PR §n).

How the app picks a skin, what changes between skins, and how the layout responds to screen size and input. Component specs refer to the **behaviour flags** and **layouts** defined here instead of repeating them.

## 1. Skins

| Skin | For | Character |
|---|---|---|
| `ios` | iPhone, iPad | Apple HIG: SF via system fonts, 17 pt body, 44 pt targets, inline status, springs, glass only on bars |
| `android` | Android phones and tablets | Material 3 Expressive: Roboto, 48 dp targets, tonal surfaces, snackbars, expressive springs |
| `mac` | macOS | Desktop density: 13 pt body, 28 pt controls, sidebar, menus, Esc, keyboard first |
| `windows` | Windows, Linux, anything else | Fluent: Segoe UI Variable, 14 px body, 32 px controls, 4/8 px radii |
| `signature` | Anyone who picks it in Settings | Paste Deck's own look: the "table" concept ([15-visualisation](15-visualisation.md)), the user's hue, expressive motion |

`mac` and `windows` share one desktop layout and behaviour set (**desktop family**) and differ only in tokens (fonts, radii, focus ring, accent, motion curves). `signature` adapts its layout and behaviour flags to the device exactly like the native skins (it uses the family of the native skin the device would get) and only replaces the tokens and the room visualisation.

### Choosing the skin

1. Settings → **Appearance**: *Match this device* (default) or *Signature*.
2. With *Match this device*, the skin follows this rule, checked once at start and again when input changes (PR §8):

| Order | Condition | Skin |
|---|---|---|
| 1 | `CSS.supports("-webkit-touch-callout", "none")`, or a Mac UA with `navigator.maxTouchPoints > 1` | `ios` |
| 2 | `navigator.userAgentData?.platform === "Android"` or `/Android/` in the UA | `android` |
| 3 | `userAgentData.platform === "macOS"` or a Mac UA | `mac` |
| 4 | Anything else | `windows` |

3. For testing, `?skin=ios|android|mac|windows|signature` in the URL forces a skin for that tab (never stored).
4. The skin is set as `data-skin` on `<html>` before first paint (an inline script), so there's no flash of the wrong skin.

**Separate from the skin:**
- **Colour scheme:** follows the system (`prefers-color-scheme`) unless the user picks Light or Dark. Replaces today's `.darkOn` class.
- **Contrast:** `prefers-contrast: more` switches every skin to its increased-contrast colour set.
- **Motion:** `prefers-reduced-motion: reduce` switches to the reduced set ([13-motion](13-motion.md)).
- **Density:** follows the pointer, not the skin: `(pointer: coarse)` gets touch sizes even in a desktop skin (iPad with keyboard, Windows touch laptop). Listen for changes; hybrids switch at runtime.
- **Accent:** native skins default to the platform accent (iOS/macOS system blue, Material baseline, Windows accent; `AccentColor` when installed on desktop Chromium, PR §5). Settings → **Accent** lets anyone pick one of **12 named swatches** instead (hues 0–330° in 30° steps, `settings.hue.*`; no slider, [settings](components/settings.md)); Signature always uses a swatch (default: today's pink, `--base-hue: 0`).

## 2. Behaviour flags

The only behavioural differences between skins. Components read these; they never check the skin name directly.

| Flag | `ios` | `android` | desktop (`mac`, `windows`) | Source |
|---|---|---|---|---|
| `overlay` (how secondary content opens) | Sheet from the bottom with detents (medium, large); grabber; drag down to dismiss | Modal bottom sheet, handle 32×4, corners 28, max width 640 | Centred dialog (`mac`: sheet attached to window top); Esc closes | PR §3 |
| `menu` (actions on a paste or device) | Pull-down menu from a "⋯" button; long-press opens the same menu | Menu from a "⋮" button; long-press opens it | Context menu on right-click and Shift+F10; "⋯" button on hover and focus | PR §3 |
| `confirm` (destructive confirmation) | Action sheet, destructive first, Cancel last | Dialog, corners 28 | Dialog; default button trailing, Esc cancels | PR §3 |
| `status` (transient feedback: sent, copied, failed) | **Inline** on the thing itself (a chip on the paste, a label on the button); no toasts | **Snackbar** above the composer, one at a time: 4 s without an action; with an action (Undo, Send again) at least 10 s and paused while hovered or focused ([17 §1](17-accessibility-performance.md#1-rules), WCAG 2.2.1) | Inline, plus a short status line in the window's footer area (`mac`) or an InfoBar (`windows`) for failures | PR §3, §9 |
| `typePicker` (composer fallback for choosing a type) | Segmented control | Connected button group | Segmented control (`mac`), SelectorBar style (`windows`) | PR §3 |
| `primaryAction` (start composing on phones) | The composer bar is always visible at the bottom | Same, plus an extended FAB "Send" only when the composer is collapsed by scrolling | Composer always visible | PR §3 |
| `back` | System back gesture and browser history. Every overlay pushes a history entry | Same; predictive back where available | Esc closes the top layer; Alt+← / Cmd+[ go back | PR §3 |
| `haptics` | Off (no `navigator.vibrate`) | `vibrate(15)` on arrival and on delivery confirmed, off in Settings | Off | PR §6 |
| `sound` | Optional arrival sound, off by default | Same | Same | analogues |
| `progress` | Thin determinate ring or bar; system style | Expressive wavy progress for active transfers, linear elsewhere | ProgressRing/ProgressBar, compact | PR §3 |
| `hover` | Only with a pointer (`(hover: hover) and (pointer: fine)`), iPad pointer lift | Same | Yes, never the only way to reach an action | PR §6 |
| `focusRing` | Accent ring | 3 px ring, 2 px offset | `mac`: accent ring; `windows`: 2 px outer + 1 px inner | PR §6 |
| `titleBar` | n/a | n/a | `window-controls-overlay` when installed in Chromium: room name and devices in the title bar | PR §7, §9 |
| `scan` (QR scanning) | Camera via `getUserMedia`, bundled decoder | `BarcodeDetector`, bundled decoder as fallback | Rare (no camera on most desktops); offered only if a camera exists | PR §7 |
| `shareIn` (receiving shares from other apps) | None (iOS has no share target): the composer's picker is one tap away | `share_target` when installed | `file_handlers` when installed in Chromium; drag and drop always | PR §7 |
| `save` (saving a received file) | `navigator.share({files})` → Save to Files/Photos; `<a download>` fallback | `<a download>` | `showSaveFilePicker` where available, else `<a download>` | PR §7 |

## 3. Layouts

Breakpoints come from Material's window classes, which also roughly match Apple's compact/regular split (PR §2): **compact < 600 px**, **medium 600–839 px**, **expanded ≥ 840 px**. Desktop skins always use the expanded layout once the window is 840 px wide, and the medium layout below that.

### Compact (phones)

```
┌──────────────────────────┐
│ Room header              │  room name (4 words), presence row, status
├──────────────────────────┤
│                          │
│ Timeline                 │  pastes, newest at the bottom (like messages),
│ (scrolls)                │  sender and time on each, delivery on your own
│                          │
├──────────────────────────┤
│ Composer bar             │  [+] [ paste or type…      ] [Send]
└──────────────────────────┘  safe-area-inset-bottom below
```

- **Timeline direction:** newest at the bottom, next to the composer, as in messaging apps (Saved Messages is the closest analogue). The list starts scrolled to the end and stays pinned there unless the user scrolls up; then a "New: Pixel 8 sent a link ↓" pill appears.
- **Room header:** collapses to a compact bar on scroll (presence becomes a stacked avatar group with a count).
- **Empty room** (no other device yet): the timeline area becomes the **pairing view** (QR code + four words + "Waiting for another device" with what to do), not an empty list ([analogues](../research/03-analogues.md): the empty room *is* the pairing screen).

### Medium (large phones in landscape, small tablets, narrow windows)

Same structure. The presence row shows names next to avatars, and the timeline uses a max content width of 720 px.

### Expanded (tablets, desktop)

```
┌───────────────┬──────────────────────────────────┐
│ Room sidebar  │ Timeline                          │
│ - room name   │                                   │
│ - QR / words  │                                   │
│ - devices     │                                   │
│   (status,    │                                   │
│    drop to    │                                   │
│    send)      ├──────────────────────────────────┤
│ - settings    │ Composer                          │
└───────────────┴──────────────────────────────────┘
```

- Sidebar 280 px (`mac`: follows the system sidebar width; `android` tablets: navigation rail style, 96 dp collapsed / 280 expanded).
- Devices in the sidebar are **drop targets**: dropping a file on a device sends it to that device only (framing §9, Q3).
- With `window-controls-overlay`, the room name and the stacked avatars move into the title bar and the sidebar starts below it.

### Event mode

Event mode has its own two layouts, because its jobs differ (framing §7.7):
- **Host presenter view:** a full-window, projector-safe view with the attendee QR code, short link and live count, and no host link anywhere on screen. The host composes from a separate, non-projected view or a second device.
- **Attendee feed:** read-only timeline, newest first (people arrive late and want the latest thing the speaker mentioned), with a sticky "Everything here is deleted {time}" line.

## 4. Input

| Input | Rules |
|---|---|
| Touch | Platform minimum targets; `touch-action: manipulation`; our own pressed state with `-webkit-tap-highlight-color: transparent`; long-press opens the `menu` (≈500 ms, cancelled by movement); `-webkit-touch-callout: none` only on our own press targets, never on images the user may want to save |
| Pointer | Hover adds emphasis or reveals secondary buttons, but every action is also reachable by keyboard and by the `menu` |
| Keyboard | Full keyboard use on desktop (each [component spec](components/README.md) lists its shortcuts). Global: ⌘/Ctrl+V pastes into the composer from anywhere; ⌘/Ctrl+Enter sends; Esc closes the top layer; ⌘/Ctrl+K focuses the composer |
| Paste | A document-level `paste` handler; no clipboard permission needed (PR §7) |
| Drop | Anywhere in the window, with a full-window drop overlay; onto a device to send to it only |
| Screen readers | Each component spec lists its roles, names and announcements; arrivals and delivery go through one polite live region; failures through an assertive one |
