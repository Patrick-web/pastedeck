# Accessibility and performance

**Status:** Phase 1 draft, December 2026; updated 2026-12-04 for the single circuit-board look.
**Read with:** [principles](10-principles.md) 7 ("everyone can use it") and 9 ("fast on a cheap phone"), [adaptation](11-adaptation.md), [tokens](12-tokens.md), [motion](13-motion.md). Research is cited as (PR §n), (inventory §n), (analogues §n).

Every component spec has an **Accessibility** section and **Acceptance checks** ([template](components/README.md#template)). This doc sets the rules those sections follow, the budgets, and how both are checked.

---

## 1. Rules

The bar is **WCAG 2.2 AA** in every theme, scheme and contrast mode. The criteria that matter most for Paste Deck, and how we meet them:

| WCAG 2.2 | What it means here | How |
|---|---|---|
| 1.1.1 Non-text content | QR codes, avatars, file icons, the board | QR: `alt` `pairing.qr-label` "QR code for this room" and the four words next to it as text. Avatars: the device name is the name; the hue is decorative. The board's drawing is `aria-hidden` under a real radiogroup ([15 §5](15-visualisation.md#5-accessibility)) |
| 1.3.1 Info and relationships | Landmarks and structure | `header` (room), `nav` or `aside` (device list), `main` (timeline), a `form` named `send.composer-label` "Send" (composer). Each paste is an `article` named by type, sender and time |
| 1.3.4 Orientation | Phones in landscape, tablets | Never lock orientation |
| 1.4.1 Use of colour | Connection, delivery, failures | State is always colour **and** icon or text (§5) |
| 1.4.3 / 1.4.11 Contrast | Text 4.5:1, UI parts 3:1 | Tested on the real tokens in `src/design/tokens.test.ts`: every theme × scheme × contrast, and Signature colour at 12 hues ([12 §4](12-tokens.md#4-values-per-theme)). Text over images needs a solid backing (§3) |
| 1.4.4 Resize text / 1.4.10 Reflow | 200 % text, 320 px wide | §3. Only code blocks may scroll sideways (2-D content is an allowed exception), and they offer wrap |
| 1.4.12 Text spacing | User style sheets | No fixed heights on text containers |
| 1.4.13 Content on hover or focus | The relay note behind the via, tooltips | Dismissable with Esc, hoverable, persistent until dismissed; never the only place information lives |
| 2.1.1 / 2.1.2 Keyboard, no trap | Everything works from the keyboard | [11 §4](11-adaptation.md#4-input) shortcuts; overlays trap focus only while open (`<dialog>`) and Esc leaves |
| 2.1.4 Character key shortcuts | The presenter keys **P** (present) and **F** (full screen) ([events](components/events.md)) | Single-key shortcuts only while the presenter view has focus, and listed in its help |
| 2.2.1 Timing adjustable | Snackbars, "Copied" labels | Nothing important lives only in a timed message: every snackbar action (Retry, Undo) also exists on the paste itself. Snackbars with an action stay ≥ 10 s and pause while hovered or focused |
| 2.2.2 Pause, stop, hide | Anything moving on its own | Nothing moves while idle and nothing loops ([13 §1](13-motion.md#1-principles) rules 3–4). Lit steps are updating information, not decoration |
| 2.4.3 Focus order | Header → devices → timeline → composer | DOM order matches visual order in every layout; the composer is last on phones and after the timeline on desktop |
| 2.4.7 Focus visible | One focus style everywhere | `:focus-visible`: 2 px outline in `--pd-color-focus` (primary ink, ≥ 3:1), offset 2 px; 3 px offset 3 px on board seats; inset on list rows |
| 2.4.11 Focus not obscured (minimum) | Sticky top bar, composer, banners, the on-screen keyboard | `scroll-padding-top` = top bar + banner height; `scroll-padding-bottom` = composer + safe area + keyboard inset (from `visualViewport`). Snackbars never cover the focused element |
| 2.5.7 Dragging movements | Sheets, drop-on-device, viewer paging and pan | Each has a single-pointer alternative: close button and resize button for sheets, recipient picker for drop-to-send, next/previous and zoom buttons in the viewer. The Signature colour is 12 named swatches (tap, or arrow keys in a radio group), never a slider |
| 2.5.8 Target size (minimum) | 24 × 24 px at least | Our platform targets are bigger (§2). Small glyphs (ⓘ, ×) get padding to reach the target |
| 3.3.1 Error identification | Bad room code, too big, failed send | Text that names the problem and the fix ([principle 3](10-principles.md#3-say-whats-true)), linked to the field with `aria-describedby` |
| 3.3.7 Redundant entry | Room code | The last room is remembered for Rejoin (framing §9 Q1) |
| 3.3.8 Accessible authentication | Typing the four words | Paste is allowed, any separator is accepted (`normalizeRoomCode`), and the QR and link are alternatives. Turnstile (event hosts only) must not show a puzzle without an accessible alternative **(open: check Turnstile's non-interactive mode covers this)** |
| 4.1.2 Name, role, value | Custom controls | Native elements first (`button`, `dialog`, `progress`, `input type=checkbox switch`). Custom ones (seat, recipient picker) use APG patterns |
| 4.1.3 Status messages | Arrivals, delivery, failures | Two live regions (§4) |

---

## 2. Targets and focus

### 2.1 Targets

| Pointer | Minimum target | Controls |
|---|---|---|
| Coarse (touch) | 44 × 44 px | 44 px high |
| Fine (mouse, trackpad) | 32 × 32 px; 24 px minimum hit area for inline glyphs | 36 px high |
| Board seats, the via, the sheet handle, rail tiles, viewer close | 44 × 44 px always | — |

From `--pd-size-target` and `--pd-size-control` ([12 §7](12-tokens.md#7-space-and-size)); the pointer is read with `(pointer: coarse)` and can change at runtime. Adjacent targets keep at least 8 px apart on touch. The hit area may be larger than the visible control (padding or a `::before`), never smaller.

### 2.2 Focus management

| Situation | Where focus goes | Where it returns |
|---|---|---|
| Sheet or dialog opens (`<dialog>.showModal()`) | The first meaningful control. For content (viewer, device details), the overlay's heading (`tabindex="-1"`). For confirmations, the **least destructive** button (Cancel) | The control that opened it. If that's gone (the paste was removed), the nearest item in the timeline, else the composer |
| Menu opens (Popover API) | First item; arrow keys move; Home/End; type-ahead | Esc returns to the button; Tab closes and moves on |
| Viewer (M12) | Viewer heading; Left/Right move between pastes | The card it opened from |
| Pairing view → room (M3) | Stays where it was. If it was on something that disappears (QR, words), the room heading ("maple river tiger cloud, 2 devices") | — |
| Paste arrives, device joins or leaves | **Never moves** | — |
| Send | Stays in the composer, which is emptied and ready | — |
| Snackbar or banner appears | Never moves. Snackbar actions are reachable by Tab after the composer; F6 / Ctrl+F6 cycles regions on desktop **(open)** | — |
| Error on a field (bad code) | Stays in the field; the message is linked with `aria-describedby` and announced assertively | — |

Background content behind a modal is `inert` (native with `showModal()`). Overlays push a history entry so system back closes them ([11 §5](11-adaptation.md#5-behaviour-flags) `back`).

---

## 3. Text size, transparency, contrast and motion

### 3.1 Following the OS text size

(PR §1.3)

| Platform | How | Root at default |
|---|---|---|
| iOS / iPadOS | `html { font: -apple-system-body; }` with the font family overridden, so the root follows Dynamic Type | 17 px. Token sizes are converted with **÷ 17** on iOS, so body (16 px) = 0.941 rem |
| Android, desktop Chromium | `<meta name="text-scale" content="scale">`; root stays `100%` | 16 px (÷ 16). Don't also use `env(preferred-text-scale)` (double scaling) |
| macOS Safari, Firefox | Browser font size and zoom | 16 px |

Rules:
- Every text size, line height and text-bearing container is in `rem`/`em`. Icons next to text scale with it (`1em`-based); avatars and hit targets don't shrink below their token size.
- Never disable zoom (`maximum-scale`, `user-scalable=no`).
- Inputs are ≥ 16 px so iOS Safari doesn't zoom on focus.
- Bars use `min-height`, not `height`, and wrap.

**Large-text layout changes** (at a root of ≥ 150 % of default):

| Part | Change |
|---|---|
| Room board | Packages grow to fit their words; on compact the rail replaces the board ([15 §5](15-visualisation.md#5-accessibility)) |
| Composer buttons | Icon-only with accessible names; the text field gets the full width on its own row |
| Cards | Actions wrap below the content instead of beside it |
| Code | Line numbers hidden by default; wrap on |

**Test sizes:** iOS largest accessibility size (AX5), Android font scale 200 %, desktop browser zoom 200 % at 1280 px (= 640 px reflow) and 400 % (= 320 px).

### 3.2 Transparency

- There is no blur or translucency anywhere: every surface is solid ([principle 5](10-principles.md#5-a-terminal-not-a-toy)), so `prefers-reduced-transparency` needs no special handling.
- Text never sits directly on a photo or a blurred photo; captions over images get a solid scrim.

### 3.3 Contrast

- `prefers-contrast: more` raises secondary ink and lines one step in every theme (tested, [12 §4](12-tokens.md#4-values-per-theme)).
- **Forced colours** (Windows High Contrast, `forced-colors: active`):
  - Use system colours (`Canvas`, `CanvasText`, `LinkText`, `Highlight`, `ButtonText`, `GrayText`).
  - Draw focus and separators with `border` or `outline`, never `box-shadow` (it's removed in forced colours).
  - Lit steps, meter cells and LEDs use `forced-color-adjust: none` with `Highlight` on `Canvas`, so they stay visible; inverse (selected) uses `Highlight` / `HighlightText`.
  - Icons are SVG with `currentColor`.
  - Avatars become `Canvas` with a `CanvasText` border; their initial stays readable.

### 3.4 Motion

`prefers-reduced-motion: reduce` swaps every moment for its reduced version ([13 §6](13-motion.md#6-reduced-motion)). Lit steps and state words are always kept. Nothing important is conveyed only by motion.

---

## 4. Screen reader announcements

### 4.1 Two regions, one announcer

- Two live regions exist in the app shell from first render, empty, visually hidden:
  - **Polite** (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`): arrivals, delivery confirmed, joins and leaves, reconnected, copied.
  - **Assertive** (`role="alert"`): failures, and only failures.
- One module writes to them (proposal: `src/a11y/announce.ts`): `announce(key, params, { priority })`. Components never write to a live region or put `aria-live` on their own markup.
- **The timeline is not a live region.** Making the list `aria-live` (or `role="log"`) would read every card in full. The announcer says a short sentence; the user navigates to the item for detail.
- To repeat the same text (two identical arrivals), clear the region, then set the text on the next frame. Set text ≥ 100 ms after the region is in the DOM (VoiceOver on iOS misses earlier updates **(U)**).

### 4.2 What is announced

| Event | Region | Copy (key, English) | Batched? |
|---|---|---|---|
| Paste arrives | polite | `receive.arrived` "Pixel 8 sent a link" (type word: text, code, link, photo, file name) | Yes |
| File starts arriving | polite | `receive.announced` "{device} is sending {name}" | Yes |
| File arrived | polite | `receive.arrived` "{device} sent {type}" | Yes |
| Your paste confirmed | polite | `transfer.arrived` "Arrived on {device}" / `transfer.arrived-all` "Arrived on all # devices" | Yes. Only the final state, not each device |
| Device joins / leaves | polite | `peer.joined` "{device} joined" / `peer.left` "{device} left" | Yes |
| First device joins an empty room | polite | `pairing.joined` "{device} joined. You can send now." | — |
| Copied | polite | `app.copied` "Copied" | No |
| Connection lost / back | assertive once / polite | `room.reconnecting` "Connection lost. Trying again in {seconds} s." (once per outage, not per retry; the countdown is not re-announced) / `room.reconnected` "Back in the room." | No |
| Send refused | assertive | `send.no-peers` "Nothing was sent: no other device is connected. Open the room on another device first." · `send.too-big` "Too big: {max} per file. Nothing was sent." · `send.not-connected` "Nothing was sent: this device isn't connected to the room yet." · `send.failed` | No |
| Transfer failed | assertive | `transfer.peer-left` "{device} left before it finished. Send again?" · `receive.sender-left` "{name} didn't arrive: {device} disconnected before it finished." | Deduplicated |
| Bad room code | assertive | `pairing.code-invalid` "That isn't a room code. Room codes are four words, like maple river tiger cloud." | No |
| Event: new post (attendee) | polite | `event.attendee.new-post` "New post: {type}" | Yes |
| Event ended / expired | polite / assertive | `event.attendee.ended` "Ended" followed by `event.attendee.expiry-ended` "Everything here is deleted {relative}, {date}" / `event.attendee.expired` | No |

**Never announced:** progress percentages (the meter has `aria-valuetext`, e.g. "3.2 of 10 MB", for users who go and look), the attendee count, typing state, the connecting state, and anything the user just did that's visible at the focus (the Send button saying "Sending…").

### 4.3 Rate limiting and batching

| Rule | Value |
|---|---|
| Polite window | The first message speaks at once. Later polite messages within **2 s** are held and merged into one at the end of the window |
| Merging | Same sender → `receive.arrived-many` "{count} new from {device}". Mixed → `receive.arrived-mixed` "4 new pastes from 2 devices". Joins → `peer.joined-many` "Pixel 8 and iPad joined" |
| Polite queue cap | 1 pending summary; newer facts update it rather than queue behind it |
| Assertive | Not delayed. The same message within 5 s is dropped. At most one per second; extras merge into `send.failed-many` "3 things couldn't be sent. See the list." |
| Hidden page | Nothing is announced while `document.hidden`. On return, one polite summary: `receive.while-away` "While you were away: 3 pastes from Pixel 8". The tab title shows the count meanwhile (`app.title-new` "{count} new · Paste Deck", analogues A9) |

---

## 5. Colour and state

Every state is shown in at least two ways, and one of them is text or an icon.

| State | Colour | Plus |
|---|---|---|
| Connecting | none | Dashed package border, dotted ratsnest line and CONNECTING |
| Direct / relayed | Neutral for both | The via with RELAY on the trace, and RELAYED on the package. Relayed is **not** warning-coloured ([15 §3.3](15-visualisation.md#33-traces)) |
| Sending / receiving | `accent` lit steps | Steps light from the chip out or from the device in; solid vs hollow marker; SENDING 40% / RECEIVING 40% |
| Arrived | `success` (ink in Mono) | Check on the marker and ARRIVED |
| Failed / unreachable | `danger` | Alert icon, FAILED or CAN'T CONNECT, and a one-line reason on the card |
| Warning (event near expiry, room nearly full) | `warning` icon | Text in `text` colour next to the icon, never warning-coloured text ([12 §4](12-tokens.md#4-values-per-theme)) |
| Selected recipient | inverse video | "→ {NAME}" on the chip and `aria-checked` |
| Device identity | none | Name and device-kind icon; D1–D8 silkscreen |

Mono is greyscale already; check every screen in greyscale in the other themes too (DevTools "Emulate vision deficiencies → Achromatopsia") as part of Phase 2 review.

---

## 6. Performance budgets

### 6.1 Baseline (measured)

`bun run build` in this worktree at commit `9059d3b`, 4 December 2026 (Vite 8.4.1). Compressed sizes with `gzip -9` and `brotli -q 11`.

| Asset | Raw | gzip | brotli |
|---|---|---|---|
| **JS, one chunk** (`index-*.js`) | 1,075.6 KB | 354.9 KB | 289.8 KB |
| of which highlight.js (`vue3-highlightjs` pulls in all 191 grammars, auto-detect) | ≈ 862.8 KB | ≈ 278.2 KB | ≈ 223.3 KB |
| of which everything else (measured by building with highlight.js stubbed out) | 212.8 KB | 76.7 KB | 66.5 KB |
| **CSS** (`index-*.css`) | 28.4 KB | 6.2 KB | 5.4 KB |
| CSS `@import`s to third parties: Google Fonts (Roboto, 6 weights) and animate.css 4.1.1 from cdnjs (inventory §7.25) | not in the bundle | 2 extra origins | — |
| File-type icons (10 PNGs, loaded when a file card shows) | 146 KB | (PNG) | — |
| `index.html` | 1.1 KB | 0.5 KB | — |

For reference, measured alone (`bun build --minify`): `qrcode` 9.5 KB gz; `@scure/bip39` with the English list 7.8 KB gz; `vue` (whole runtime, an upper bound) 52.6 KB gz.

**Reading it:** the app itself is small. Four-fifths of the JS is a highlighter that loads every language on every visit, including for event attendees who may never see code. Lazy-loading highlighting alone gets the shell from 355 KB to ~77 KB gz.

### 6.2 Bundle budgets

Sizes are **gzip**, summed from the Vite manifest. "Initial" = the entry chunk plus everything it imports statically: what's needed to show the start screen, or a room with text pastes.

| Budget | Limit | Baseline | Notes |
|---|---|---|---|
| Initial JS | **≤ 100 KB** (warn at 90) | 354.9 KB | Vue, app shell, theme tokens, room connection, mesh, transfer, room-code list |
| Initial CSS | ≤ 20 KB | 6.2 KB | Tailwind purged |
| `index.html` with the inline theme script | ≤ 4 KB | 0.5 KB | The pre-paint script that sets `data-theme` and `data-scheme` ([12 §2](12-tokens.md#2-themes)) |
| Third-party origins at runtime | **0** (Turnstile only while hosting) | 2 | Enforced by the build check (§7.1) |
| Fonts | 2 `woff2`, Latin subsets, variable: Google Sans Flex and Space Grotesk, each ≤ 60 KB; bundled, `font-display: swap`, both preloaded | Roboto from Google | Never fetched from another site ([12 §6](12-tokens.md#6-type)). **(open)** measure the real subset sizes; trim axes if over |
| Icons | Inline SVG components, only the ones used; file-type icons ≤ 10 KB in total | 146 KB PNG | [12 §8](12-tokens.md#8-icons) |
| Everything, all chunks (excluding optional decoders marked below) | ≤ 400 KB | 355 KB | Stops lazy chunks from growing unnoticed |

**Lazy chunks** (each loaded on first need, never in the initial bundle):

| Chunk | Loaded when | Limit (gzip) |
|---|---|---|
| Room QR encoder (`qrcode`) | Pairing view or Add sheet; prefetched in idle time when the room is empty | ≤ 12 KB |
| QR scanner (decoder) | User taps Scan **and** `BarcodeDetector` is missing ([11 §5](11-adaptation.md#5-behaviour-flags) `scan`) | ≤ 50 KB **(open: pick a JS decoder that fits; WASM decoders are larger)** |
| Highlighting core | First code paste is rendered | ≤ 25 KB |
| Each grammar | First paste in that language | ≤ 8 KB each; none preloaded |
| Formatted-text renderer (allow-listed markdown subset) | First formatted paste | ≤ 12 KB |
| Formatting toolbar and editor | First use of formatting in the composer | ≤ 15 KB |
| Each preview type (CSV, archive listing, audio/video, SVG-as-image) | The viewer opens that type | ≤ 30 KB each |
| PDF preview | The viewer opens a PDF | The browser's own viewer in a new tab (0 KB), decided in [previews](components/previews.md#pdf) |
| HEIC decoding | User taps a HEIC that the browser can't show | None in the first version ([previews](components/previews.md#heic)): the card offers Save. A lazy decoder later, if ever, ≤ 400 KB and never prefetched |
| Event host (Turnstile loader, encryption, upload) | Host an event | ≤ 25 KB |
| Event attendee (decryption, download) | Event link opened | ≤ 15 KB, so an attendee's first load is ≤ 115 KB |
| Settings | Settings opened | ≤ 10 KB |

### 6.3 Runtime budgets

Reference device: **a budget Android phone** (framing §6): 4 GB RAM, a 2022–2024 entry SoC (Helio G-series or Snapdragon 4-series class) **(open: which phone we test on; framing §9 Q4 says "Android phone")**. In the lab, Chrome DevTools at **4× CPU slowdown** stands in for it; 6× is the low-end check.

| Metric | Budget |
|---|---|
| Start screen LCP (Lighthouse mobile: slow 4G, 4× CPU) | ≤ 2.0 s |
| Total blocking time | ≤ 150 ms |
| Lighthouse Performance and Accessibility scores | ≥ 95 each |
| CLS | ≤ 0.02. Banners and snackbars overlay; images have dimensions |
| INP, every scripted interaction | < 200 ms at 4× (framing §6); **< 100 ms** for Send, Copy, Open menu, Open viewer |
| Frames during any M1–M25 moment | ≥ 95 % within 16.7 ms on the reference device; none over 50 ms |
| Long tasks while sending or receiving 100 MB | None over 50 ms |
| Send tap → first byte on the data channel | < 50 ms (motion never gates the send, [13 §1](13-motion.md#1-principles) rule 5) |
| Event attendee, scan → first item visible on "Regular 3G" throttling | ≤ 5 s (W8 target is first download < 15 s) |

### 6.4 Long lists

| Rule | Value |
|---|---|
| Lists that exist | Room timeline: 100 pastes (`MAX_KEPT_PASTES`). Event feed: up to 500 posts once the cap is fixed for events (inventory §7.12) |
| Default | Every item gets `content-visibility: auto` with `contain-intrinsic-size: auto <estimated height>`. Images `loading="lazy"`, `decoding="async"`, with width and height |
| Virtualise | Only if a list exceeds **200 items** **and** a trace shows scroll frames over budget on the reference device. Virtualisation breaks find-in-page, the VoiceOver rotor and scroll anchoring, so it's the last resort |
| History batches | Render in one pass; no per-item animation ([13 §4](13-motion.md#4-catalogue), bursts) |

### 6.5 Large text and code

Text pastes are at most 200 KB (protocol limit, inventory §4); text *files* opened in the viewer can be any size up to 100 MB.

| Size | Card | Viewer | Highlighting |
|---|---|---|---|
| Fits the card clamp (text 6 lines compact / 8 expanded; code 8 lines, [timeline](components/timeline.md)) | Shown in full | — | In a Worker, M25 |
| Longer | Clamped as above, then `timeline.show-more` | Full text | In a Worker for text ≤ 100 KB, ≤ 5,000 lines and no line over 5,000 characters ([previews](components/previews.md#code)); plain text shows first and is swapped when ready (M25); abandoned after 500 ms |
| > 2,000 lines | as above | Only visible lines are in the DOM (virtualised lines) | Worker up to 5,000 lines, then none |
| > 1 MB or > 20,000 lines | as above | The first 1 MB, then `preview.text.truncated` "Showing the first 1 MB. Save it to see everything." | None |
| Any line > 1,000 characters | as above | Wrap on by default | Over 5,000 characters (minified code): none for that paste (regex-heavy grammars stall on long lines) |

Copy always copies the **original string** from the paste, never the rendered DOM (W4: "exactly as sent").

### 6.6 Memory

Received files are kept in memory as Blobs with blob URLs (nothing is stored on disk, by design).

| Rule | Value |
|---|---|
| Kept file bytes | ≤ 200 MB on phones (`pointer: coarse` and `deviceMemory ≤ 4` where known), ≤ 500 MB elsewhere |
| Over the limit | The oldest file pastes release their blob (`URL.revokeObjectURL`) and their card says `timeline.released` "No longer on this device. Ask Pixel 8 to send it again." **(open: product change; today blobs are freed only when a paste leaves the 100-item list)** |
| Receiving | Build the Blob from the chunk list and drop the list straight away; peak ≈ 2 × file size, briefly |
| Sending | Read files a chunk at a time with `file.slice()`, never the whole file into one ArrayBuffer; sending 100 MB adds ≤ 10 MB to the heap **(open: check `src/transfer/send.ts` and `src/pastes/build.ts` in Phase 2)** |
| Image thumbnails | Images over 4 MP get a thumbnail at ≤ 2× its display size (`createImageBitmap(blob, { resizeWidth })`); the original is used only in the viewer and for Save. A 48 MP photo is never decoded at full size for a card |
| After clearing | 100 fixture pastes plus 10 × 20 MB files received and then cleared: heap back within 10 % of the starting value after GC |

iOS Safari's per-tab memory limit isn't published **(U)**; test 100 MB receives on the test iPhone.

---

## 7. How it is measured

### 7.1 Bundle and third-party check (automatic)

- Turn on `build.manifest` in `vite.config.js`.
- Add `scripts/bundleBudget.ts` (Phase 2) and run it in `bun run check` right after the build. It reads `dist/.vite/manifest.json`, gzips the entry plus its static imports and each dynamic chunk, and **fails the check** when a budget in §6.2 is exceeded, printing the table.
- The same script searches built HTML, CSS and JS for `http://` and `https://` URLs and fails on any origin not on an allow-list (Turnstile's, and the app's own). That enforces "no third-party requests" (framing §3) from now on; today it would fail on the two CSS `@import`s.

### 7.2 Lighthouse (per release, manual)

- Mobile preset (slow 4G, 4× CPU) against `bun run worker:dev`, which serves the real `dist/`.
- Pages: start screen; a room with the design fixtures (`src/design/fixtures.ts`); an event attendee link.
- Record Performance and Accessibility scores, LCP, TBT and CLS in the PR description; compare with the budgets in §6.3.

### 7.3 DevTools traces (per motion or transfer change)

- Chrome DevTools Performance panel, **4× CPU slowdown** (6× for the low-end check), screenshots on.
- Scripts: device joins (M1, M3), send three files (M7, M8), receive a 50 MB file (M10), open and close the viewer (M12), drag a sheet and fling it (M13), scroll a 100-paste timeline, receive 10 pastes in one second.
- Pass: dropped frames ≤ 5 % in the Frames track; no Layout or Recalculate Style over 1 ms inside an animation's frames (proves no layout animation, [13 §7](13-motion.md#7-performance) P2); no long task over 50 ms; INP from the Interactions track under budget.

### 7.4 Real devices

- Android: remote DevTools (`chrome://inspect`) trace on the test phone, same scripts.
- iPhone: Safari Web Inspector → Timelines (Rendering Frames, JavaScript, Memory), same scripts.
- Mac: Safari and Chrome, same scripts at 1× (desktop is never the budget case, but regressions show there first).

### 7.5 No field data

There's no analytics or real-user monitoring: nothing about users leaves the device, and there are no third-party requests. All performance evidence is from the lab and the test devices. This is a deliberate trade-off, not a gap to fill later.

### 7.6 Accessibility checks

| Check | Tool | When |
|---|---|---|
| Contrast of every token pair | `src/design/tokens.test.ts` | Every `bun run check` |
| Roles, names, ARIA misuse | axe-core in Vitest component tests (jsdom can't compute contrast, so that rule is off there) | Every `bun run check` |
| Whole pages per theme | axe-core in Playwright against the running app with `?theme=mono|phosphor|amber|paper|hue`, light and dark where the theme allows | Per PR that touches UI |
| Keyboard only | Manual: every workflow without a pointer | Per PR that touches UI |
| Zoom, text size | 200 % and 400 % browser zoom; iOS AX5; Android font 200 % | Per release |
| Emulations | DevTools Rendering: `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `forced-colors`, vision deficiencies | Per release |
| Screen readers | The scripts in §8 with VoiceOver (iOS, macOS) and TalkBack | Per release, and for any change to announcements |

---

## 8. Screen reader test scripts

Run each with **VoiceOver on iPhone**, **TalkBack on Android** and, where a desktop is involved, **VoiceOver on macOS**. "Hear" lists what must be spoken (wording may follow [16-content](16-content.md); the facts must not change). A script passes when a user who can't see the screen finishes it without help, and no step depends on the QR code, colour or motion.

### W1. Repeat send between my own devices

Setup: iPhone and Mac were in `maple river tiger cloud` before.

| # | Do | Hear / check |
|---|---|---|
| 1 | iPhone: open the installed app; swipe right from the top | "Paste Deck, heading" → the `pairing.rejoin` button, read as "Rejoin maple river tiger cloud, button", as the first control after the heading |
| 2 | Double-tap Rejoin | Polite `pairing.rejoin-empty` "Nobody's here yet. On your other device, open Paste Deck and tap Rejoin, or scan this code." |
| 3 | Mac: open the pinned tab; Tab to Rejoin; Space | Mac hears that iPhone is here. iPhone hears polite `peer.joined` "MacBook joined" |
| 4 | iPhone: focus the composer (`send.composer-label`), paste text with the edit menu, activate Send | Focus stays in the composer. Then polite `transfer.arrived` "Arrived on MacBook" |
| 5 | Mac: listen, then VO + Down to the newest item | Polite `receive.arrived` "iPhone sent text". The item reads "Text from iPhone, just now", then its content, then "Copy, button" |
| 6 | Mac: activate Copy | Polite `app.copied` "Copied" |

Pass: no step needs sight; the user knows the text arrived without checking the Mac.

### W2. First-time pairing

| # | Do | Hear / check |
|---|---|---|
| 1 | iPhone: open the app, activate `pairing.create` "Create a room" | Focus lands on the pairing heading. The four words are read as words ("maple river tiger cloud"), not spelled. The QR image reads `pairing.qr-label`. "Copy link" and "Share link" are buttons |
| 2 | Android: open the app, go to the join field | "Room code, four words, edit box". The hint gives the example |
| 3 | Type a wrong code and submit | Assertive `pairing.code-invalid`; focus stays in the field |
| 4 | Type the right code, submit | Android: polite `pairing.joined-other` "You're in with iPhone." iPhone: polite `pairing.joined` "Pixel 8 joined. You can send now." |
| 5 | iPhone: swipe to the device list | "Pixel 8, Android phone, connected" (then "direct" or "relayed" once known) |

Pass: both users can say who they're connected to; the QR code was never needed.

### W3. Send a photo from the phone

| # | Do | Hear / check |
|---|---|---|
| 1a | Android: Photos → Share → Paste Deck (installed) | The app opens with the composer focused: "1 photo, 3.2 MB, attached" and "Send to everyone, 2 devices" |
| 1b | iPhone: composer → "Add" → Photo library; pick a photo | Same composer state after the system picker closes; focus returns to the composer |
| 2 | Change the recipient: open "Send to" and pick MacBook | Menu items read with their state ("MacBook, Mac, direct"); the picker then reads "Send to MacBook" |
| 3 | Activate Send | Nothing is spoken for progress. Swiping to the paste: "Photo, sending to MacBook, 40 percent" |
| 4 | Wait | Polite `transfer.arrived` "Arrived on MacBook" |
| 5 | Repeat with a 150 MB file | `send.tray.too-big` on the tile and `send.reason.all-too-big` on the disabled Send, announced **before** any sending starts (W3: warn before, not after) |

### W5. Receive and act on a paste

| # | Do | Hear / check |
|---|---|---|
| 1 | Read an older item while Pixel 8 sends a link | Polite `receive.arrived` "Pixel 8 sent a link". Focus doesn't move |
| 2 | Pixel 8 sends 3 files within a second | One polite `receive.arrived-many` "3 new from Pixel 8", not three |
| 3 | Navigate to the newest item | "Link from Pixel 8, just now, example.com, Open link, button" |
| 4 | Activate "More actions" | Menu: "Copy", "Share"… ; Esc (or the VO scrub gesture) closes it, focus back on the button |
| 5 | Navigate to a photo, activate View | Viewer opens; focus on its heading "Photo from Pixel 8". Close returns focus to the photo item |
| 6 | Pixel 8 leaves during a file | Assertive `receive.sender-left` "report.pdf didn't arrive: Pixel 8 disconnected before it finished." The item stays with that text |

### W8. Attend an event

| # | Do | Hear / check |
|---|---|---|
| 1 | Open the attendee link (scanned with the camera app) | Page title is the event's; the first heading is the event; then the status `event.attendee.live` and `event.attendee.expiry-live` (no deletion date while live) |
| 2 | Swipe through the feed | Newest first. Each: "Link from the speaker, 5 minutes ago, Open link" |
| 3 | Speaker posts twice within 2 s | One polite summary of `event.attendee.new-post` ("2 new posts") |
| 4 | Activate "Download slides.pdf, 4.2 megabytes" | The button becomes a progress bar reading "Downloading slides.pdf, 30 percent" when focused; nothing spoken automatically. Then polite "slides.pdf downloaded". On failure, assertive with the reason (expired, network) |
| 5 | Speaker ends the event | Polite `event.attendee.ended` "Ended" and `event.attendee.expiry-ended` with the deletion date |
| 6 | Attendee count changes | Nothing is spoken |

---

## 9. Open questions

1. **(open)** Which budget Android phone is the reference device?
2. **(open)** Releasing old blobs over a memory limit (§6.6) is a product change: agree before Phase 2.
3. **(open)** QR decoder choice for the scanner fallback within 50 KB gz.
4. Decided in [previews](components/previews.md): PDFs open in the browser's viewer; no HEIC decoder in the first version.
5. **(open)** Does Turnstile's challenge always offer an accessible path (WCAG 3.3.8)?
6. **(open)** Region cycling with F6 on desktop for reaching snackbars and banners.
7. **(U)** VoiceOver on iOS needing a delay before the first live-region update; confirm on the test iPhone.
