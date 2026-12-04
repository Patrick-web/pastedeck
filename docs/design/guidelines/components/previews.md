# Previews

**Workflows:** W4, W5, W8 **Issues:** #40 (code language, formatted text), #34 (sender and time in the viewer header). Engineering findings below need issues of their own (blob types, ZIP listing, `contactUrl`).

## Job

Lets the receiver see the whole of any paste at full size, safely, and act on it: copy code exactly, read formatted notes, zoom into a screenshot, play a clip, open a PDF, check what's inside a ZIP before saving, or save and share a file the way the platform expects.

Covers the **full viewer** and the **inline preview per kind**. The cards that open it are in [timeline](timeline.md); the event attendee feed uses the same viewer ([events](events.md)).

## Anatomy

Viewer, compact:

```
┌──────────────────────────────────────┐
│ [✕]   Pixel 8 · 2 min        [⋯]     │ ← toolbar: close, sender + time, menu
│ ┌──────────────────────────────────┐ │
│ │ TypeScript ▾  [Wrap] [123] [·→]  │ │ ← kind toolbar (code only)
│ ├──────────────────────────────────┤ │
│ │  1 export async function retry…  │ │
│ │  2   let lastError: unknown;     │ │ ← content stage (scrolls)
│ │  3   for (let i = 0; …           │ │
│ └──────────────────────────────────┘ │
│ [   Copy   ]              3 of 12    │ ← bottom bar: primary, position
└──────────────────────────────────────┘
```

Viewer, expanded (desktop): centred dialog up to 90vw × 90vh (`mac`: sheet attached to the window top), with ‹ › page buttons at the sides, and the same toolbar and bottom bar. Images and video use a dark stage (`scrim` at full opacity) on every skin.

| Part | Notes |
|---|---|
| **Toolbar** | Close (`preview.close`; leading on iOS/Android, `mac`; trailing on `windows`), "{device} · {time}" or "You → {recipient}", menu (`menu` flag, same items as the card) |
| **Kind toolbar** | Only where the kind has view options: code, text files, CSV, JSON, formatted text (Source toggle), images (zoom) |
| **Stage** | The content. Scrolls by itself; the page behind never scrolls (`overscroll-behavior: contain`) |
| **Bottom bar** | The kind's primary action (same as the card) and "{n} of {total}" |
| **Page controls** | ‹ › buttons on desktop and on hover; swipe on touch for media only |
| **Warnings strip** | Under the toolbar: hidden characters, program file, http link, archive warnings |

## Content and data

Same sources as [timeline](timeline.md#content-and-data): the validated `ListedPaste`, `from`/`receivedAt` (#34), `language` and `format` (#40), `file_url` made by the receiver, `formatBytes`, `fileIcon`, `linkUrl`.

**Engineering finding: blob types must be ours, not the sender's.** `src/pastes/list.ts` builds each Blob with the sender's `file_type`. A blob URL has our origin, so if a Blob typed `text/html` or `image/svg+xml` were ever opened as a page (a new tab, an iframe, `location`), the peer's script would run as Paste Deck and could read the stored room code. Rule for Phase 2: the receiver sets the Blob type from an allow-list, `safeBlobType(name, mime)`:

| Content | Blob type used |
|---|---|
| Raster images (png, jpeg, gif, webp, avif, bmp, heic/heif) | Their own `image/*` type |
| SVG | `image/svg+xml`, used **only** as `<img src>`; never navigated to |
| Video, audio | Their own `video/*` / `audio/*` type |
| PDF | `application/pdf` |
| Everything else, including HTML, XML, JS | `application/octet-stream` (text is decoded from the bytes, never from a URL) |

Only PDFs are ever opened in a new tab. No other blob URL is navigated to.

### Fixtures and how the viewer handles each

| Fixture | Viewer treatment |
|---|---|
| `plain-short`, `plain-otp`, `plain-address`, `plain-paragraphs` | Plain text stage; one-time code shown at `largeTitle`, grouped for reading, copied exact |
| `plain-whitespace` | Whitespace view switched on automatically, so `·` and `→` are visible; note `preview.text.whitespace-only` |
| `link-long`, `link-bare` | Link stage: domain, full URL with the domain bold, Open and Copy link |
| `link-mixed`, `link-email-phone` | Plain text with each link, address and number tappable separately |
| `code-ts`, `code-python-tabs`, `code-stacktrace`, `code-json`, `code-shell`, `code-diff` | Code stage; tabs at width 4 and visible with whitespace on; stack trace and shell as "Plain text" unless the sender set a language; diff lines marked +/− with colour **and** the glyph |
| `code-minified` | Longest line 30 KB > 5,000: plain monospace, not highlighted, wrap switched on automatically |
| `large-json`, `large-log` | Over the 200 KB text limit, so in rooms they only arrive as files (composer's job); as files: text-file stage, virtualised, no highlighting (over 100 KB), JSON gets "Format" |
| `markdown-notes`, `markdown-table` | Formatted stage; table scrolls sideways on a phone; the fence becomes a code block |
| `intl-emoji`, `intl-rtl`, `intl-cjk`, `intl-combining` | `dir="auto"` per paragraph; `line-break: auto` (CJK rules from the browser); combining marks clipped to the stage, extra line height |
| `hostile-html` | Literal text in the plain stage. In the formatted stage, raw HTML is text, `javascript:` link is plain text, the image is shown as its literal source |
| `hostile-bidi` | Bidi controls revealed as markers, warnings strip, "Copy without hidden characters" in the menu |
| `hostile-unbroken` | Wraps (`overflow-wrap: anywhere`); stage never scrolls sideways |
| `image-photo-landscape`, `image-tiny`, `image-transparent` | Image stage: fit; the 16 px icon opens at 100 % (never upscaled beyond 8× when zoomed, `image-rendering: pixelated` above 2×); checkerboard behind transparency |
| `image-screenshot-tall` (390×8000) | Aspect below 1:3: opens at **fit width** and scrolls vertically |
| `image-panorama` (8000×500) | Fit width; pinch or zoom to pan |
| `image-with-script.svg` | `<img>` only: script doesn't run, remote image doesn't load (images in `<img>` are in SVG's secure static mode) |
| `image-photo.heic` | Safari shows it; Chrome and Firefox show the "can't preview" state with Save |
| `video-720p.mp4`, `video-portrait.mov` | Native player, letterboxed in the dark stage; portrait fills the height |
| `tone.wav` | Audio stage with native controls |
| `document.pdf` | Not embedded. Card and viewer show the icon card; Open in a new tab (desktop) or Save (mobile) |
| `archive.zip` | Entry list (3 items incl. `émoji-🎉.txt`), no extraction |
| `data.csv` | Table: first 500 rows, sticky header, "Showing 500 of 5,000 rows" (5,000 data rows plus the header) |
| `notes.md` | Formatted stage with a Source toggle |
| `component.vue` | Code stage, language from the extension (Vue → HTML grammar) |
| `no-extension` | Icon card, "No file type", Save |
| `empty.txt` | Icon card, "Empty file", Save |
| `invoice.pdf.exe` | Program icon (not PDF), `.exe` chip, warning strip, Save |
| `ملف عربي.txt`, `🎉 party plan 🎉.txt`, long name | Full name in the toolbar title, wrapped, inside `<bdi>`; contents as a text file |
| `size-medium-25mb.bin` | Unknown icon card, Save |
| `many/` | Paging walks the batch ("3 of 40") |

## Inline preview per kind

### Plain text

- `white-space: pre-wrap`, `overflow-wrap: anywhere`, `tab-size: 4`, `dir="auto"` on the stage. Fully selectable.
- Menu adds **Show whitespace** (spaces `·`, tabs `→`, line ends `¶`), off by default except for whitespace-only pastes.
- Text in rooms is at most 200 KB (`MAX_CONTROL_BYTES`). Above 2,000 lines the stage renders lines virtually (only visible lines in the DOM).
- Bidi controls are **not** revealed in plain text: right-to-left text uses RLM/LRM legitimately. They're revealed in code and file names only.

### Formatted text

Rendered from a parsed tree to Vue elements by our own render function. **Never `v-html`, never a library's HTML output.** Unknown nodes render as their literal source text.

| Allowed node | Renders as | Limits |
|---|---|---|
| Paragraph, line break | `<p>`, `<br>` | — |
| Heading 1–3 (4–6 become 3) | Styled `<h3>`–`<h5>` inside the viewer; sizes `title`, `headline`, `body` semibold | Never larger than `title` |
| Strong, emphasis, strikethrough | `<strong>`, `<em>`, `<s>` | — |
| Inline code | `<code>` on `surfaceSunken` | — |
| Code block (fenced) | The code stage, using the fence's language if it's in our list | Same thresholds as code |
| Blockquote | `<blockquote>` with a leading rule | Depth ≤ 3 |
| Lists, ordered and unordered, task lists | `<ul>`/`<ol>`; task boxes as read-only icons | Depth ≤ 4; deeper becomes text |
| Link | `<a>` only if `linkUrl(href)` (or `contactUrl`) returns a URL; `rel="noopener noreferrer" target="_blank"`. Otherwise the link text as plain text | The real domain is shown on hover/long-press and in the accessible name: "{text}, link to {domain}" |
| Table (GFM) | `<table>` in a horizontal scroller; cells inline-only | 50 columns, 500 rows |
| Thematic break | `<hr>` | — |
| **Not allowed** | Raw HTML (shown as text), images (shown as their literal `![alt](url)`, nothing loads), footnotes, HTML entities beyond the standard set | — |

- **Parser (open, measure in Phase 2):** `marked`'s lexer only (its tokens, not its HTML renderer), about 12 KB gzip (U), lazy-loaded with the first formatted paste. Alternative: `micromark` + `mdast-util-from-markdown` with GFM, about 30 KB gzip (U), stricter CommonMark. Either way the renderer is ours.
- Nesting deeper than 8 levels is flattened to text before rendering (no deep recursion on hostile input).
- **Source toggle** in the kind toolbar shows the markdown as plain text.
- What the sender can produce is the composer's job ([composer](composer.md)); the receiver renders this subset whatever arrives.

### Code

**Highlighter decision: highlight.js v11**, core plus one lazily loaded chunk per language, run in a Web Worker. Drop the `vue3-highlightjs` wrapper and its directive.

| | highlight.js v11 | Prism 1 | Shiki |
|---|---|---|---|
| Core size (gzip, approx. (U)) | ~8 KB | ~2 KB | ~10 KB core **plus** a regex engine: Oniguruma WASM ~230 KB, or the JS engine (smaller, some grammars unsupported) |
| Per language (gzip, approx. (U)) | 0.5–3 KB | 0.3–2 KB | TextMate JSON grammars, ~10–60 KB each |
| Theming | CSS classes (`hljs-*`) mapped to our tokens per skin and scheme | CSS classes | Inline styles per theme, or a CSS-variables theme |
| Language detection | Yes (`highlightAuto`) | No | No |
| Speed on large input | Good; synchronous, fine in a worker | Good | Slowest; best at build time |
| Maintenance | Active | v1 in maintenance, v2 unreleased for years | Active |
| Fidelity | Good | Good | Best (VS Code grammars) |

Why highlight.js: it's already in the app, it themes through classes (so each skin's tokens drive the colours with no theme files), it's small per language, and it has detection, which the **composer** uses to suggest a language when sending (W4). Shiki's fidelity isn't worth roughly 10× the bytes on a budget phone (principle 9). Numbers to be measured against the budget in [17-accessibility-performance](../17-accessibility-performance.md).

Rules:

1. **Language chip** from `language` (#40), validated against our bundled list. Missing or unknown: "Plain text". **The receiver doesn't auto-detect** (detection is slow on large input and guesses wrong on short input); the chip is a menu, "Highlight as…", so the receiver can pick one.
2. **Bundled languages** (one lazy chunk each): bash/shell, C, C++, C#, CSS, diff, Dockerfile, Go, HTML/XML (also Vue), INI/TOML, Java, JavaScript, JSON, Kotlin, Markdown, PHP, Python, Ruby, Rust, SQL, Swift, TypeScript, YAML. **(open)** final list.
3. **Thresholds** (the one set used by the composer, the cards and the viewer; [17 §6.5](../17-accessibility-performance.md#65-large-text-and-code)): highlight only if the text is ≤ 100 KB, ≤ 5,000 lines **and** its longest line ≤ 5,000 characters. Otherwise plain monospace with `preview.code.too-long`. Highlighting always runs in the worker with a 500 ms budget; if it runs over, plain text stays. Cards highlight only their first 8 lines.
4. **Line numbers** (`preview.line-numbers`) on by default in the viewer, in a separate gutter column with `user-select: none`, so selecting and copying never includes them. Toggle in the kind toolbar.
5. **Wrap** (`preview.wrap`) off by default; switched on automatically when the longest line is over 1,000 characters (minified code). The choice is remembered on the device as a preference.
6. **Whitespace:** `tab-size: 4`; **Show whitespace** toggle (`·`, `→`); trailing spaces always shown faintly (the Python fixture has them).
7. **Copy is exact:** `text_content` byte for byte. Nothing in the pipeline converts quotes, dashes or line endings (fixture `code-shell`).
8. **Hidden characters (Trojan Source):** U+202A–202E, U+2066–2069, U+200E, U+200F, U+061C, and zero-width U+200B, U+2060, U+FEFF (except a leading BOM) are drawn as visible markers (`⟨RLO⟩`, `⟨LRI⟩`, `⟨ZWSP⟩`) in the `warning` colour with a dotted outline, in the card and the viewer. Warnings strip: `preview.code.hidden-characters`. Copy stays exact; the menu adds "Copy without hidden characters". Fixture `hostile-bidi`.
9. **Diff:** added/removed lines get a `success`/`danger` tinted background **and** keep their `+`/`−` glyph; colour is never the only signal.
10. **JSON:** "Format" button when the text parses as JSON and is ≤ 5 MB (parsed in the worker); shows the pretty-printed version, copy still copies what was sent unless "Copy formatted" is chosen from the menu. A tree view is **(open)**, not in the first version.
11. **Search (open):** above 2,000 lines the stage is virtualised, so the browser's find can't see hidden lines. An in-viewer search (⌘/Ctrl+F while the viewer is focused) is proposed for text files and logs; needs a decision on v1 scope.

### Link

- **Domain first:** `URL.hostname` of the `linkUrl` result in `type.title`, `www.` dropped. Under it the full URL in monospace, wrapped, selectable, with the hostname part in bold. Taking the hostname from the parsed URL defeats `https://bank.com@evil.example/` tricks.
- Notes in the warnings strip: "Not secure (http)" for http; "This link has a user name before the address" when `URL.username` is set; for international domains, the browser's punycode form (`xn--…`) is shown and the Unicode form is offered on tap. **(open)** whether to show Unicode by default for single-script names.
- **Open** = `window.open(linkUrl(text), "_blank", "noopener,noreferrer")`. **Copy link** copies the `linkUrl` result.
- **No fetching:** no favicon, no title, no preview image, no redirect resolution (principle 8, framing §8).
- **`mailto:` / `tel:` decision: yes.** Email addresses and phone numbers in text are tappable through `contactUrl`, a sibling of `linkUrl` that returns only `mailto:` or `tel:` for strictly matching tokens. They hand off to the user's own apps and contact nothing. Never through `linkUrl`.

### Image (incl. SVG)

- **Only** `<img src="{blob URL}" decoding="async">`. Never inline SVG markup, `<object>`, `<embed>`, `<iframe>`, CSS `background-image` from a sender value, or a new tab. Same for SVG.
- **Transparency:** a checkerboard of `surface` and `surfaceSunken` (8 px squares) behind images whose format can have alpha (png, webp, gif, avif, svg), so it works in light and dark.
- **Fit rules:** default "fit" (contain). Aspect below 1:3 (tall screenshots): fit width and scroll. Images smaller than the stage open at 100 %, never upscaled until the user zooms.
- **Zoom:** pinch, double-tap / double-click (fit ↔ 100 %, or 2× if fit is already ≥ 100 %), ⌘/Ctrl + scroll or trackpad pinch, `+` `−` `0` keys. Range: fit to 8× natural size. Drag pans when zoomed. Implemented with `transform` on the image and `touch-action: none` on the stage only.
- **EXIF orientation:** applied by the browser (`image-orientation: from-image`, the default in current engines). We read dimensions from `naturalWidth/Height` after decode, which are already oriented. "Copy image" draws the decoded image, so it keeps the orientation (U, check on iOS).
- **Very large images:** a 100 MB PNG decodes to gigabytes. Images over 4 MP get a card thumbnail at ≤ 2× its display size with `createImageBitmap(blob, { resizeWidth })` ([17 §6.6](../17-accessibility-performance.md#66-memory)); the viewer decodes full size only on open.
- Metadata (EXIF location) isn't shown or stripped: the receiver gets the sender's file as is. Warning the *sender* is a composer question.

### HEIC

- Try `<img>` first: Safari shows HEIC. On `error`, show `preview.image.unsupported` with **Save** primary.
- No bundled HEIC decoder in the first version (a libheif WASM build is around 1 MB (U)). **(open)** a lazy decoder if Android or desktop receivers hit this often.

### Video and audio

- Native elements only: `<video controls playsinline preload="metadata">` and `<audio controls preload="metadata">`, blob URL as `src`. Native controls match the platform with no work.
- **Poster:** cards show the first frame (`#t=0.1` on the blob URL, `preload="metadata"`, muted, no controls) and the duration from `loadedmetadata`.
- The viewer starts playing on open (the tap was the user's choice). No autoplay anywhere else; arrivals never make sound.
- Portrait video fills the stage height; landscape fills the width; letterboxed on the dark stage.
- **Can't play** (codec unsupported, e.g. HEVC `.mov` in Firefox): on `error`, `preview.media.unsupported` with Save.
- Picture-in-picture and fullscreen come from the native controls; we don't add our own.

### PDF

**Decision: don't embed. Open in a new tab on desktop; Save on phones.**

| Option | Why not / why |
|---|---|
| `<iframe>`/`<embed>` of the blob | The frame is same-origin with Paste Deck (blob URLs inherit our origin), so the page and the peer's document share an origin boundary we don't control. Support is also poor: Android Chrome can't render PDFs inline, iOS shows only the first page in a frame |
| Bundled pdf.js | Correct and sandboxable, but several hundred KB gzip (U) plus a worker. Not worth it for one preview type |
| **New tab, blob typed `application/pdf`** (desktop) | The browser's own PDF viewer runs outside our page (Chrome's in its own extension origin, Firefox's pdf.js with sandboxed scripting, Safari's PDFKit without scripts) (U). Our tab and list stay as they were. `noopener` |
| **Save** (iOS, Android) | Android Chrome downloads PDFs anyway; iOS gets the share sheet with "Save to Files" and "Open in Books" |

The PDF card and viewer show the icon, name and size (and page count **(open)**, which needs parsing). A first-page thumbnail would need pdf.js; not in the first version.

### CSV and JSON

- **CSV / TSV (decision: table, first 500 rows):** parsed in the worker with an RFC 4180 parser (quoted fields, embedded newlines), delimiter guessed from the first line (comma, semicolon, tab). Sticky header row (toggle "First row is a header", on by default), horizontal scroll, max 50 columns, cells as plain text with `dir="auto"`. `preview.csv.truncated` Formulas (`=…`) are just text; nothing is evaluated.
- **JSON files:** the code stage with JSON highlighting and "Format" (above). Tree view **(open)**.
- Text files of any kind are decoded with `TextDecoder("utf-8")`; if more than 1 % of the first 4 KB decodes to U+FFFD, the file is treated as binary (icon card). Files up to 1 MB are previewed whole (virtualised above 2,000 lines); bigger ones show the first 1 MB with `preview.text.truncated` ([17 §6.5](../17-accessibility-performance.md#65-large-text-and-code)).
- `.md` files use the formatted stage with a Source toggle; `.html`, `.svg` opened as text, and code files use the code stage by extension. HTML is never rendered.

### Archive

**Decision: list ZIP entries, never extract.**

- Listing reads only the end-of-central-directory record and the central directory, which store names and sizes; nothing is decompressed, so there's no zip-bomb risk from listing. Bounds: central directory ≤ 4 MB, at most 2,000 entries read ("and {n} more"), names cut at 255 characters.
- Shows each entry's path and uncompressed size as **claimed by the archive** (not trusted for anything but display), names in `<bdi>` with bidi controls revealed, UTF-8 names when flagged (the fixture's `émoji-🎉.txt`), CP437 otherwise.
- Warnings strip: "Expands to {size}" when claimed total / file size > 100 (a likely zip bomb); "Contains paths that point outside the folder" for `..` or absolute paths; program files inside are counted ("Contains 2 program files").
- No "open one entry" (that needs inflating untrusted data). **(open)** later, with a size cap.
- 7z, rar, tar, gz and others: icon card and Save.
- Parser is about 100 lines of our own code with tests over hostile archives. **(open)** whether this is worth it in the first version, or whether the icon card is enough.

### Unknown, no extension, double extension, programs, empty

- The **last** extension decides the kind and is shown as a chip (`.exe` for `invoice.pdf.exe`). Bidi controls in the name are revealed (see [timeline truncation](timeline.md#truncation)), so `invoice‮fdp.exe` can't pose as a PDF.
- **No extension:** `preview.file.no-type` chip, generic icon. We don't guess from the bytes in the first version.
- **Program files** (list in [timeline](timeline.md#kinds-and-card-anatomy)): warning strip `preview.file.program`. Save isn't blocked and isn't behind a dialog: the warning is enough, and the OS adds its own.
- **Empty file (0 bytes):** `preview.file.empty`, no preview, Save still offered.
- All of these: icon card in the viewer with name (full, wrapped), size via `formatBytes`, kind, and Save. Unknown kinds add `preview.cant-preview`.

## Saving and sharing out

Save follows the `save` flag (11-adaptation §2, PR §7). Always from a user gesture.

| Platform | Save does | Feedback (`status`) |
|---|---|---|
| iOS (incl. installed) | `navigator.share({ files: [file] })` when `canShare` allows → system sheet with "Save Image" / "Save to Files"; fallback `<a download>` | Nothing on success (the sheet is the feedback); `preview.save-failed` if the share rejects other than by cancel |
| iOS images | Also the system long-press on the `<img>` ("Save to Photos"); `-webkit-touch-callout` is left on for images | — |
| Android | `<a download="{safe name}" href="{blob}">` → Downloads | `timeline.download-started`: "Download started" (we can't know it finished) |
| Desktop Chromium | `showSaveFilePicker({ suggestedName })` then write the bytes; picker cancelled = nothing happens | `timeline.saved`: "Saved {name}" |
| Other desktop (Safari, Firefox) | `<a download>` | "Download started" |
| Many files | See [timeline: many files](timeline.md#many-files-from-one-send) | "Saved {n} files" / "Downloads started" |

**Safe file name** for saving: strip path separators, control characters and bidi controls, trim leading dots and trailing spaces and dots, cut at 255 bytes keeping the extension. The browser sanitises again.

**Share out** ("Share…" in the menu) only where `navigator.canShare(payload)` is true; hidden otherwise (Firefox desktop, Linux):

| Kind | Payload |
|---|---|
| Text, code, formatted | `{ text }` (the exact text; formatted sends the markdown source) |
| Link | `{ url: linkUrl(text) }` |
| Image, file | `{ files: [new File([bytes], safeName, { type: safeBlobType })] }` |

Sharing a PDF into another app is also the iOS way to "open" it.

## States

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Open | Card tapped, Enter, or Play/View primary | Viewer with the paste | Primary, menu, page, close | — |
| Loading a lazy part | Highlighter, parser or CSV worker not loaded yet | Plain monospace/plain text at once; highlighting fades in when ready (no spinner for text) | Read, copy | — |
| Too long to colour | Over the code thresholds | Plain monospace, note in the kind toolbar | Wrap, copy | `preview.code.too-long`: "Too long to colour. Showing plain text." |
| Hidden characters | Bidi or zero-width controls in code or a file name | Markers and warnings strip | Copy exact or without them | `preview.code.hidden-characters`: "This code contains hidden characters that change how it reads. They're marked." |
| Whitespace only | Trimmed text empty | Whitespace shown | Copy | `preview.text.whitespace-only`: "Only spaces and line breaks" |
| Image can't be shown | `<img>` error (HEIC, corrupt) | Icon card | Save | `preview.image.unsupported`: "This browser can't show this image. Save it to open it." |
| Can't play | `<video>`/`<audio>` error | Icon card | Save | `preview.media.unsupported`: "Can't play this here. Save it to open it." |
| PDF | `.pdf` | Icon card | Open (desktop), Save (mobile) | `preview.pdf.open`: "Open", `preview.pdf.hint`: "Opens in a new tab" |
| CSV truncated | > 500 rows | Table and a line under it | Save | `preview.csv.truncated`: "Showing 500 of {count} rows. Save it to see everything." |
| Text file truncated | > 1 MB | First 1 MB | Save | `preview.text.truncated`: "Showing the first 1 MB. Save it to see everything." |
| Binary in a text file | > 1 % replacement characters | Icon card | Save | `preview.file.binary`: "This file isn't text, so there's nothing to show." |
| Archive listed | `.zip` | Entry list | Save | `preview.archive.count`: "{count} items, {size} unpacked" |
| Archive warnings | Ratio > 100, unsafe paths | Warnings strip | Save | `preview.archive.bomb`: "Expands to {size}", `preview.archive.paths`: "Contains paths that point outside the folder" |
| Archive unreadable | Bad or over-limit directory | Icon card | Save | `preview.archive.unreadable`: "Can't list what's inside." |
| Program file | Program extension | Warnings strip | Save | `preview.file.program`: "Program file (.{ext}). Only open it if you trust {device}." |
| Empty file | 0 bytes | Icon card | Save | `preview.file.empty`: "Empty file" |
| No extension | No dot | Icon card, chip | Save | `preview.file.no-type`: "No file type" |
| http link | `linkUrl` gives `http:` | Strip | Open, copy | `preview.link.http`: "Not secure (http)" |
| Link with user name | `URL.username` set | Strip | Open, copy | `preview.link.user-info`: "This link has a user name before the address. The site is {domain}." |
| Copied / saved / failed | Actions | `status` flag, as in [timeline](timeline.md#states) | — | `app.copied`, `timeline.saved`, `preview.save-failed`: "Couldn't save. Try again." |
| Preview failed | Worker or parser threw | Icon card | Save | `preview.failed`: "Couldn't show this preview. Save the file to open it." |
| Pasted removed while open | Cap or Remove elsewhere | Viewer stays until closed; paging skips it | Save it | — |
| First / last | Paging at an end | The ‹ or › control is hidden | — | — |
| Zoomed | Zoom > fit | Paging by swipe disabled; pan enabled | Double-tap to fit | — |
| Offline | `offline` | No change; everything here is local | All | — |
| Reduced motion | Setting | Cross-fades instead of shared-element and slides | — | — |

## Behaviour

1. **Opening.** The viewer opens through the `overlay` flag at its largest size: iOS large-detent sheet for text, code and files, full-screen cover for images and video; Android full-screen dialog on compact, centred dialog on medium and up; desktop centred dialog (`mac`: window sheet). It pushes a history entry (`back` flag).
2. **Closing.** Close button, Esc, system back / swipe, tap on the scrim (desktop), or drag down on touch (images and video at fit, and sheet content scrolled to the top). Focus returns to the card that opened it.
3. **Paging.** ‹ › walk the timeline in its order, respecting the active filter, and within a batch when opened from a group card. Keys: ← / → and J / K. When focus is inside a horizontally scrollable code stage, ← / → scroll it; J / K still page. Swipe left/right pages only on image and video stages at fit (code and tables scroll sideways). Paging replaces the history entry rather than adding one, so back always closes.
4. **Selection.** Text and code are selectable; long-press selection on touch isn't blocked (`-webkit-touch-callout` and `user-select` left alone on the stage).
5. **Primary action** is the same as on the card and stays in the bottom bar within thumb reach.
6. **Links in text** open via `linkUrl`/`contactUrl` in a new tab or app; the viewer stays open.
7. **Workers.** Highlighting, CSV parsing, JSON formatting and ZIP listing run in one lazily created worker. Results are cached per paste id for the session and dropped with the paste.
8. **Nothing loads from outside.** No preview of any kind makes a network request (checked in tests).

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| `overlay` | Sheet (large detent) for text/files; full-screen cover for media; grabber | Full-screen dialog (compact), dialog (medium+) | Centred dialog; `mac` window sheet; Esc | As family |
| Close position | Leading "Done"/✕ | Leading ✕ (top app bar) | `mac` leading, `windows` trailing ✕ | As family |
| Page controls | Swipe on media; ‹ › in the bottom bar | Same | Side ‹ › buttons, keys | As family |
| Kind toolbar | Segmented-style toggles | Connected button group | Small toggle buttons, `size.control` | Filled chips |
| Code font and size | `type.code` 16/21 | 14/20 | 12/16 (`mac`), 13/20 (`windows`) | 14/21 |
| Media stage | Black | Black | Black | Black with hue tint at the edges |
| Save | Share sheet | `<a download>` | Save picker (Chromium) | As device |

## Motion

Moments and per-skin values are in [13-motion](../13-motion.md); M-numbers refer to its catalogue.

| Trigger | Moment | What moves | Token (summary) | Reduced motion |
|---|---|---|---|---|
| Card → viewer | M12 Card → viewer | View Transition with `view-transition-name: paste-<id>`: the card's media or text box becomes the stage; scrim fades in | ios/signature `motion.long` + `motion.spring`; android `motion.long` + `motion.easeStandard`; desktop `motion.medium` + `motion.easeEnter` | Cross-fade 150 ms |
| Viewer → card | M12 (close) | Reverse, into the card's current position (fade if it's scrolled off) | same pairs, `motion.medium` | Cross-fade |
| Drag down to dismiss | M12 / M13 sheet rules | Stage follows the finger (`translateY` + scale to 0.85, WAAPI); past the velocity threshold it closes, else springs back | `motion.spring` with release velocity | No follow; a short drag closes with a fade |
| Page to next/previous | M23 Viewer paging | Horizontal slide of the stage; follows the finger on media | `motion.medium` + `motion.easeStandard`; spring on release | Cross-fade 150 ms |
| Double-tap zoom | M24 Viewer zoom | Scale and translate to the tapped point | `motion.short` + `motion.easeStandard` | Instant |
| Pinch / pan | — | Direct manipulation, no animation | — | Same |
| Highlighting ready | M25 Preview enhances | Opacity of the colour layer only | `motion.short` + `motion.easeStandard` | Instant |
| Copied, saved | M16 | per `status` flag | — | — |

## Accessibility

- Viewer: `<dialog>` with `aria-modal="true"`, `aria-labelledby` the toolbar title ("Code from Pixel 8, 2 minutes ago"), `aria-describedby` the position ("3 of 12"). Focus moves to the stage (`tabindex="0"`, so arrow keys scroll) or, for media, to the player. Focus is trapped; Esc closes; focus returns to the card.
- Paging announces the new paste title through the polite live region.
- Code: the gutter is `aria-hidden`; the code is one `<pre>` region with `aria-label="Code, {language}, {n} lines"`. Hidden-character markers have `aria-label` ("hidden right-to-left override character") and the warnings strip is read first.
- Toggles (wrap, line numbers, whitespace, Source, header row) are `aria-pressed` buttons with text labels.
- Images: `alt` `preview.image-alt` ("Image from {device}: {name}"); zoom buttons labelled "Zoom in", "Zoom out", "Fit"; zoom level announced ("200 %").
- Tables: real `<table>` with `<th scope="col">` when the header row is on; caption "{file name}, first 500 of {n} rows".
- Native video and audio controls keep their own accessibility; we add `aria-label` "{file name} from {device}".
- Formatted text keeps real heading levels inside the dialog's outline; links say where they go.
- Hit targets per `size.target`; the bottom bar respects `safe-area-inset-bottom`.
- Contrast: syntax colours per skin must meet 4.5:1 on `surfaceSunken` (add to `tokens.test.ts` in Phase 2).

## Acceptance checks

- No preview creates `<iframe>`, `<object>`, `<embed>` or inline `<svg>` from peer content; no element in the viewer uses `innerHTML` with peer data (lint rule: no `v-html` in `src/components/preview*`).
- Every blob URL is created with `safeBlobType`; an HTML file's blob type is `application/octet-stream`.
- `window.open` is only ever called with a `linkUrl` result or a PDF blob URL (spy test).
- `hostile-html` as formatted text: no `img`, `script` or `a[href^="javascript"]` in the DOM; the literal text is present.
- `markdown-notes`: renders `h3`, `strong`, `em`, `ul > ul`, `ol`, `code`, `blockquote`, and one `a[href="https://example.com/trip"]`.
- `markdown-table` at 320 px: table scrolls inside its container; the stage doesn't scroll sideways.
- `hostile-bidi`: `data-test="hidden-char"` count equals the number of controls in the fixture; "Copy" writes the original text, "Copy without hidden characters" writes it with them removed.
- `code-shell` and `code-python-tabs`: copy output is byte-identical to `text_content`.
- `code-minified`: not highlighted (`data-test="code-plain"`), wrap on, main thread long tasks < 50 ms while opening (performance trace).
- `code-ts` highlighted with the `typescript` chunk only; no other language chunk is requested.
- Line numbers aren't included when the whole code is selected and copied.
- `image-screenshot-tall` opens at fit width with vertical scroll; `image-tiny` opens at 100 %.
- `image-with-script.svg`: no network request to `tracker.example`; no dialog appears.
- `image-photo.heic` in Chromium: `data-test="image-unsupported"`; in WebKit: an `<img>` with non-zero natural width.
- `video-portrait.mov` fills the stage height; `tone.wav` shows native audio controls.
- `document.pdf`: no embed; desktop Open calls `window.open` with a `blob:` URL of type `application/pdf`.
- `data.csv`: 500 body rows, sticky header, the truncation line shows 5,000.
- `archive.zip`: 3 entries listed including `émoji-🎉.txt`; a crafted archive claiming 10 GB unpacked shows the "Expands to" warning; nothing is decompressed (no `DecompressionStream` call).
- `invoice.pdf.exe`: program icon, `.exe` chip, warning strip.
- `empty.txt`: "Empty file", Save present, no stage.
- Esc and system back close the viewer and return focus to the opening card; paging doesn't add history entries.
- Saving on Chromium desktop calls `showSaveFilePicker` with the sanitised name; on iOS calls `navigator.share` with one `File`.
- Rendering every fixture in the viewer makes no request outside the app's origin (Playwright request log).
