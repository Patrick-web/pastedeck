# Previews

**Workflows:** W4, W5, W8. **Issues:** #40 (code language, formatted text), #34 (sender and time in the viewer header). Engineering findings below need issues of their own (blob types, ZIP listing, `contactUrl`).

## Job

Let the receiver see any paste whole, safely, and act on it: copy code exactly, read formatted notes, zoom a screenshot, play a clip, open a PDF, check a ZIP before saving, save or share a file.

Covers the **full viewer** and the **inline preview per kind**. Cards are in [timeline](timeline.md); the event attendee feed uses the same viewer ([events](events.md)).

## Anatomy

```
┌──────────────────────────────────────┐
│ [✕]  PIXEL 8 · 2 MIN           [⋯]   │ ← toolbar: close, sender · time (label face), menu
│──────────────────────────────────────│ ← strong rule
│ TYPESCRIPT ▾  [WRAP] [123] [·→]      │ ← kind toolbar (only kinds with options)
│──────────────────────────────────────│
│  1 export async function retry…      │
│  2   let lastError: unknown;         │ ← stage (sunken well, scrolls by itself)
│──────────────────────────────────────│
│ [ Copy ]                    3 OF 12  │ ← bottom bar: primary action, position
└──────────────────────────────────────┘
```

| Part | Notes |
|---|---|
| Container | Overlay surface, 1 px `--pd-color-border-strong`, square, no shadow. Compact: full-screen. Expanded: centred, up to 90vw × 90vh, with ‹ › at the sides. Images and video sit on a black stage in every theme |
| Toolbar | Close (`preview.close`), "{device} · {time}" or "You → {recipient}", menu (same items as the card) |
| Kind toolbar | Toggle buttons with text labels (label face, uppercase); pressed = inverse video. Code, text files, CSV, JSON, formatted text (Source), images (zoom) |
| Stage | `--pd-color-surface-sunken` for text and code; `overscroll-behavior: contain` |
| Bottom bar | The kind's primary action (same as the card) and "{n} OF {total}" in tabular numbers |
| Warnings strip | Under the toolbar, warning icon + one label (see States). No explanations |

## Content and data

Same sources as [timeline](timeline.md#content-and-data): the validated `ListedPaste`, `from`/`receivedAt` (#34), `language` and `format` (#40), the receiver-made `file_url`, `formatBytes`, `fileIcon`, `linkUrl`.

**Blob types are ours, not the sender's.** A blob URL runs with Paste Deck's origin, so the receiver types every Blob with `safeBlobType(name, mime)` (`src/pastes/blobType.ts`):

| Content | Blob type |
|---|---|
| Raster images (png, jpeg, gif, webp, avif, bmp, heic/heif) | Their `image/*` type |
| SVG | `image/svg+xml`, **only** as `<img src>`; never navigated to |
| Video, audio | Their `video/*` / `audio/*` type |
| PDF | `application/pdf` |
| Everything else (HTML, XML, JS…) | `application/octet-stream`; text is decoded from bytes, never from a URL |

Only PDFs are ever opened in a new tab.

### Fixtures

| Fixture | Treatment |
|---|---|
| `plain-*` | Plain stage; one-time code at large title size in the label face, grouped, copied exact |
| `plain-whitespace` | Whitespace shown automatically; strip `preview.text.whitespace-only` |
| `link-long`, `link-bare` | Link stage: domain, full URL (domain bold), Open, Copy link |
| `link-mixed`, `link-email-phone` | Plain text, each link/address/number tappable |
| `code-*` | Code stage; tabs width 4; stack trace and shell "Plain text" unless set; diff lines keep `+`/`−` glyphs |
| `code-minified` | Over thresholds: plain, wrap on |
| `large-json`, `large-log` | Arrive as files: text-file stage, virtualised, unhighlighted over 100 KB; JSON gets Format |
| `markdown-notes`, `markdown-table` | Formatted stage; tables scroll sideways |
| `intl-*` | `dir="auto"` per paragraph; extra line height for combining marks |
| `hostile-html` | Literal text; formatted: raw HTML as text, no `javascript:` links, images as literal source |
| `hostile-bidi` | Controls revealed as markers; strip; "Copy without hidden characters" |
| `hostile-unbroken` | Wraps; never scrolls sideways |
| `image-*` | Fit; tiny opens at 100 %; checkerboard behind alpha; tall (< 1:3) fit width and scroll |
| `image-with-script.svg` | `<img>` only: no script, no remote load |
| `image-photo.heic` | Safari shows it; elsewhere `CAN'T PREVIEW` + Save |
| `video-*`, `tone.wav` | Native controls on the black stage |
| `document.pdf` | Icon card; Open (desktop) / Save (phones) |
| `archive.zip` | Entry list, no extraction |
| `data.csv` | Table, first 500 rows, sticky header |
| `notes.md`, `component.vue` | Formatted with Source; code by extension |
| `no-extension`, `empty.txt`, `invoice.pdf.exe` | Icon card with chip and Save; program warning for `.exe` |
| Long, RTL, emoji names | Full name in the toolbar, wrapped, in `<bdi>` |
| `many/` | Paging walks the batch ("3 OF 40") |

## Inline preview per kind

### Plain text

`white-space: pre-wrap`, `overflow-wrap: anywhere`, `tab-size: 4`, `dir="auto"`, selectable. Menu: **Show whitespace** (`·` `→` `¶`). Over 2,000 lines, render virtually. Bidi controls are not revealed in plain text (RTL uses them legitimately), only in code and file names.

### Formatted text

Rendered from a parsed tree by our own render function. **Never `v-html`, never a library's HTML.** Unknown nodes render as literal source.

| Allowed | Renders as | Limits |
|---|---|---|
| Paragraph, break | `<p>`, `<br>` | — |
| Heading 1–3 (4–6 → 3) | `<h3>`–`<h5>` in the label face, at most title size | — |
| Strong, emphasis, strike | `<strong>`, `<em>`, `<s>` | — |
| Inline code | `<code>` in `--pd-font-code` on sunken | — |
| Fenced code | The code stage | Code thresholds |
| Blockquote | 3 px left rule in `--pd-color-border-strong` | Depth ≤ 3 |
| Lists, task lists | `<ul>`/`<ol>`; square markers; task boxes as read-only square icons | Depth ≤ 4 |
| Link | `<a>` only if `linkUrl`/`contactUrl` returns a URL; `noopener noreferrer`, new tab; else plain text | Name: "{text}, link to {domain}" |
| Table (GFM) | `<table>` with 1 px rules, horizontal scroller | 50 columns, 500 rows |
| Rule | `<hr>` 1 px `--pd-color-border` | — |
| **Not allowed** | Raw HTML (text), images (literal `![alt](url)`, nothing loads), footnotes | — |

Parser **(open)**: `marked`'s lexer only (~12 KB gzip (U)), or `micromark` + GFM (~30 KB (U)); lazy-loaded. Nesting over 8 levels is flattened. **Source** toggle shows the markdown.

### Code

**highlight.js v11**, core plus one lazy chunk per language, in a Web Worker. Classes (`hljs-*`) map to theme tokens: in Mono and Paper, syntax is shown by weight and ink level (primary, secondary, muted for comments) rather than hue; Phosphor and Amber use their single ink at three levels; Signature colour may use its accent for keywords. Every syntax colour ≥ 4.5:1 on `--pd-color-surface-sunken`, except comments in `--pd-color-text-secondary` (still ≥ 4.5:1). Font: `--pd-font-code`.

1. **Language chip** from `language` (#40), validated; unknown: "PLAIN TEXT". The receiver doesn't auto-detect; the chip is a menu "Highlight as…".
2. **Bundled languages** **(open: final list)**: bash, C, C++, C#, CSS, diff, Dockerfile, Go, HTML/XML (also Vue), INI/TOML, Java, JavaScript, JSON, Kotlin, Markdown, PHP, Python, Ruby, Rust, SQL, Swift, TypeScript, YAML.
3. **Thresholds** ([17 §6.5](../17-accessibility-performance.md#65-large-text-and-code)): highlight only if ≤ 100 KB, ≤ 5,000 lines and longest line ≤ 5,000 characters; else plain with `preview.code.too-long`. Worker budget 500 ms. Cards highlight only their first 8 lines.
4. **Line numbers** on by default, separate gutter, `user-select: none`.
5. **Wrap** off by default; on automatically when the longest line is over 1,000 characters; remembered.
6. **Whitespace:** `tab-size: 4`; Show whitespace toggle; trailing spaces always shown faintly (muted).
7. **Copy is exact**, byte for byte.
8. **Hidden characters:** U+202A–202E, U+2066–2069, U+200E, U+200F, U+061C, U+200B, U+2060, U+FEFF (except a leading BOM) drawn as markers (`⟨RLO⟩`, `⟨ZWSP⟩`) with a dotted `--pd-color-warning` outline. Menu: "Copy without hidden characters".
9. **Diff:** `+`/`−` glyphs always; added/removed lines get a 3 px left rule in success/danger. No tinted fills.
10. **JSON:** Format when it parses and ≤ 5 MB (in the worker); Copy copies what was sent unless "Copy formatted". Tree view **(open)**.
11. **Search (open):** over 2,000 lines the stage is virtualised; an in-viewer ⌘/Ctrl+F is proposed.

### Link

- Domain first: `URL.hostname` of the `linkUrl` result, `www.` dropped, in the label face. Under it the full URL in `--pd-font-code`, wrapped, hostname bold.
- Strip labels: `NOT SECURE (HTTP)`; "User name before the address · site is {domain}" when `URL.username` is set; punycode shown, Unicode on tap **(open: Unicode by default for single-script names)**.
- **Open** = `window.open(linkUrl(text), "_blank", "noopener,noreferrer")`. **Copy link** copies the `linkUrl` result.
- No fetching: no favicon, title, image or redirect resolution.
- `mailto:` / `tel:` via `contactUrl` only, for strictly matching tokens.

### Image (incl. SVG)

- Only `<img src="{blob}" decoding="async">`. Never inline SVG, `<object>`, `<embed>`, `<iframe>`, sender-controlled `background-image`, or a new tab.
- Transparency: 8 px checkerboard of `--pd-color-surface` and `--pd-color-surface-sunken` (square, no gradient).
- Fit: contain; aspect below 1:3 fits width and scrolls; smaller than the stage opens at 100 %.
- Zoom: pinch, double-tap/click (fit ↔ 100 %, or 2×), ⌘/Ctrl + scroll, `+` `−` `0`. Fit to 8×; `image-rendering: pixelated` above 2×. `transform` on the image; `touch-action: none` on the stage only. Zoom level shown as `200%`.
- Over 4 MP: card thumbnail via `createImageBitmap(blob, { resizeWidth })`; full decode only in the viewer.
- EXIF orientation by the browser; metadata neither shown nor stripped.

### HEIC

`<img>` first; on `error`, `preview.image.unsupported` with Save. No bundled decoder **(open)**.

### Video and audio

Native `<video controls playsinline preload="metadata">` / `<audio controls preload="metadata">`. Cards show the first frame (`#t=0.1`) and duration. The viewer plays on open; no autoplay elsewhere; arrivals never make sound. On `error`: `preview.media.unsupported` with Save. Native fullscreen and PiP only.

### PDF

**Don't embed.** New tab with the `application/pdf` blob on desktop (the browser's viewer runs outside our page), Save on phones. An iframe would share our origin; pdf.js is too heavy. Card and viewer show icon, name, size; page count **(open)**.

### CSV and JSON

- **CSV/TSV:** RFC 4180 parse in the worker, delimiter guessed, first 500 rows, sticky header (toggle "HEADER ROW", on), max 50 columns, cells plain text `dir="auto"`, 1 px subtle rules between rows. Formulas are text.
- **JSON files:** code stage + Format.
- Text files decode as UTF-8; > 1 % U+FFFD in the first 4 KB = binary (icon card). Up to 1 MB whole (virtualised over 2,000 lines); bigger show the first 1 MB.
- `.md` formatted with Source; code files by extension; HTML never rendered.

### Archive

**List ZIP entries, never extract.** Read only the end-of-central-directory and central directory (≤ 4 MB, ≤ 2,000 entries, names cut at 255). Show path and claimed size in a dense [PList](list.md) (names in `<bdi>`, bidi revealed; UTF-8 when flagged, else CP437). Strip labels: `EXPANDS TO {size}` (ratio > 100), `PATHS OUTSIDE THE FOLDER`, `{n} PROGRAM FILES`. No opening entries **(open)**. 7z, rar, tar, gz: icon card. Parser ~100 lines of our own **(open: worth it in v1?)**.

### Unknown, no extension, double extension, programs, empty

- The **last** extension decides the kind and shows as a square chip (`.EXE` for `invoice.pdf.exe`); bidi controls in names revealed.
- No extension: `NO FILE TYPE`. Program files: strip `preview.file.program`; Save not blocked. Empty: `EMPTY FILE`, Save offered.
- All: icon card with full name, size (`formatBytes`), kind, Save; unknown kinds add `CAN'T PREVIEW`.

## Saving and sharing out

Save follows the `save` flag ([11 §5](../11-adaptation.md#5-behaviour-flags)), always from a gesture.

| Platform | Save does | Feedback (`status`) |
|---|---|---|
| iOS | `navigator.share({ files })` when `canShare` → system sheet; fallback `<a download>`. Long-press on images stays on | Nothing on success; `preview.save-failed` on rejection other than cancel |
| Android | `<a download>` → Downloads | `timeline.download-started`: "Download started" |
| Desktop Chromium | `showSaveFilePicker({ suggestedName })`; cancel = nothing | `timeline.saved`: "Saved" |
| Other desktop | `<a download>` | "Download started" |
| Many files | [timeline: many files](timeline.md#many-files-from-one-send) | "Saved 4 files" |

**Safe name:** strip separators, control and bidi characters, leading dots, trailing spaces/dots; cut at 255 bytes keeping the extension.

**Share out** ("Share…" in the menu) only where `navigator.canShare(payload)`: text/code/formatted `{ text }`; link `{ url: linkUrl(text) }`; image/file `{ files: [File(bytes, safeName, safeBlobType)] }`.

## States

Strip and notice copy is labels only ([16-content](../16-content.md) keys).

| State | Trigger | Shows | Can do | Copy |
|---|---|---|---|---|
| Open | Card tapped, Enter, View | Viewer | Primary, menu, page, close | — |
| Lazy part loading | Highlighter/parser not loaded | Plain text at once; colour layer swaps in | Read, copy | — |
| Too long to colour | Over thresholds | Plain; label in kind toolbar | Wrap, copy | `preview.code.too-long`: "Plain text · too long to colour" |
| Hidden characters | Bidi/zero-width in code or name | Markers + strip | Copy exact or without | `preview.code.hidden-characters`: "Hidden characters" |
| Whitespace only | Trimmed empty | Whitespace shown | Copy | `preview.text.whitespace-only`: "Only whitespace" |
| Image can't show | `<img>` error | Icon card | Save | `preview.image.unsupported`: "Can't preview" |
| Can't play | media error | Icon card | Save | `preview.media.unsupported`: "Can't play here" |
| PDF | `.pdf` | Icon card | Open / Save | `preview.pdf.open`: "Open" |
| CSV truncated | > 500 rows | Table + count | Save | `preview.csv.truncated`: "500 of 5,000 rows" |
| Text truncated | > 1 MB | First 1 MB | Save | `preview.text.truncated`: "First 1 MB" |
| Binary | > 1 % U+FFFD | Icon card | Save | `preview.file.binary`: "Not text" |
| Archive listed | `.zip` | Entry list | Save | `preview.archive.count`: "{count} items · {size}" |
| Archive warnings | Ratio > 100, unsafe paths | Strip | Save | `preview.archive.bomb`: "Expands to {size}", `preview.archive.paths`: "Paths outside the folder" |
| Archive unreadable | Bad directory | Icon card | Save | `preview.archive.unreadable`: "Can't list contents" |
| Program file | Program extension | Strip | Save | `preview.file.program`: "Program file · .{ext}" |
| Empty file | 0 bytes | Icon card | Save | `preview.file.empty`: "Empty file" |
| No extension | No dot | Icon card | Save | `preview.file.no-type`: "No file type" |
| http link | `http:` | Strip | Open, copy | `preview.link.http`: "Not secure (http)" |
| User name in link | `URL.username` | Strip | Open, copy | `preview.link.user-info`: "Site is {domain}" |
| Copied / saved / failed | Actions | Inline label swap (2 s) | — | `app.copied`, `timeline.saved`, `preview.save-failed`: "Couldn't save" |
| Preview failed | Worker/parser threw | Icon card | Save | `preview.failed`: "Can't preview" |
| Paste removed while open | Cap or Remove | Viewer stays; paging skips it | Save | — |
| First / last | Paging at an end | ‹ or › hidden | — | — |
| Zoomed | > fit | Swipe paging off; pan on | Double-tap to fit | — |
| Offline | `offline` | No change (all local) | All | — |

*Prototype gap:* the prototype viewer (`OrbitRoom.vue` `.viewer`) is a bare image overlay; build the anatomy above.

## Behaviour

1. **Opening:** `overlay` at full size (compact full-screen, expanded centred dialog). Pushes a history entry.
2. **Closing:** Close, Esc, system back, scrim tap (expanded), or drag down on touch (media at fit; text scrolled to top). Focus returns to the card.
3. **Paging:** ‹ › and ← → / J K walk the timeline order (within a batch when opened from a group card). In a horizontally scrollable code stage ← → scroll; J K still page. Swipe pages only media at fit. Paging replaces the history entry.
4. **Selection** not blocked on the stage.
5. **Primary action** = the card's, in the bottom bar.
6. **Links** open via `linkUrl`/`contactUrl`; viewer stays.
7. **Workers:** highlighting, CSV, JSON, ZIP in one lazily created worker; results cached per paste id.
8. **Nothing loads from outside.**

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Container | Full-screen overlay, safe-area padding | Centred dialog, 90vw × 90vh, strong border |
| Paging | Swipe on media, ‹ › in the bottom bar | Side ‹ › buttons, keys |

| Aspect | Touch | Pointer / keyboard |
|---|---|---|
| Targets | 44 px | 32 px |
| Zoom | Pinch, double-tap | ⌘/Ctrl + scroll, `+ − 0`, double-click |
| Save | Share sheet (iOS), Downloads (Android) | Save picker (Chromium) or download |

## Motion

From [13-motion](../13-motion.md).

| Trigger | Moment | What changes | Token | Reduced motion |
|---|---|---|---|---|
| Card → viewer, back | M12 | Viewer fades in over the scrim; no zoom or shared-element morph | `--pd-motion-medium`, ease-enter; close `--pd-motion-short` | Fade 150 ms |
| Drag to dismiss | M12 / M13 | Stage follows the finger 1:1; past the threshold it closes, else returns | `--pd-motion-short` on release | Drag kept; release instant |
| Paging | M23 | Stage swaps; on touch follows the finger | `--pd-motion-short` | Instant swap |
| Zoom | M24 | Scale to the tapped point | `--pd-motion-short` | Instant |
| Highlighting ready | M25 | Colour layer replaces plain, no layout shift | instant | Instant |
| Copied, saved | M16 | Label swap | instant | Same |

## Accessibility

- `<dialog aria-modal="true">`, labelled by the toolbar title ("Code from Pixel 8, 2 minutes ago"), described by the position ("3 of 12"). Focus to the stage (`tabindex="0"`) or the player; trapped; Esc closes; returns to the card.
- Paging announces the new title (polite).
- Code: gutter `aria-hidden`; `<pre aria-label="Code, {language}, {n} lines">`; markers have names ("hidden right-to-left override character"); the strip is read first.
- Kind toggles are `aria-pressed` buttons with text.
- Images: `alt` `preview.image-alt` ("Image from {device}: {name}"); zoom buttons named; zoom level announced.
- Tables: `<th scope="col">` with the header row on; caption "{file name}, first 500 of {n} rows".
- Targets per `--pd-size-target`; bottom bar clears `safe-area-inset-bottom`.
- Syntax colours ≥ 4.5:1 on sunken in every theme (add to `tokens.test.ts`).

## Acceptance checks

- No `<iframe>`, `<object>`, `<embed>` or inline `<svg>` from peer content; no `v-html` with peer data.
- Every blob URL uses `safeBlobType`; an HTML file's blob is `application/octet-stream`.
- `window.open` only with a `linkUrl` result or a PDF blob URL.
- `hostile-html` formatted: no `img`, `script`, `a[href^="javascript"]`; literal text present.
- `markdown-notes` renders `h3`, `strong`, `em`, nested `ul`, `ol`, `code`, `blockquote`, one `a[href="https://example.com/trip"]`.
- `markdown-table` at 320 px scrolls inside its container only.
- `hostile-bidi`: `data-test="hidden-char"` count matches; both copy variants correct.
- `code-shell`, `code-python-tabs`: copy byte-identical.
- `code-minified`: `data-test="code-plain"`, wrap on, no main-thread task ≥ 50 ms.
- `code-ts` loads only the `typescript` chunk; line numbers never copied.
- `image-screenshot-tall` fit width + vertical scroll; `image-tiny` at 100 %.
- `image-with-script.svg`: no request to `tracker.example`.
- `image-photo.heic` in Chromium: `data-test="image-unsupported"`.
- `document.pdf`: no embed; desktop Open calls `window.open` with an `application/pdf` blob URL.
- `data.csv`: 500 rows, sticky header, count line "500 of 5,000 rows".
- `archive.zip`: 3 entries incl. `émoji-🎉.txt`; 10 GB claim shows `EXPANDS TO`; no `DecompressionStream`.
- `invoice.pdf.exe`: program icon, `.EXE` chip, strip.
- Esc and back close and restore focus; paging adds no history entries.
- No element in the viewer has a non-zero `border-radius`, a `box-shadow` or a gradient.
- No request outside the origin while rendering every fixture.
