# Timeline

**Workflows:** W1, W3, W4, W5, W6, W9. **Issues:** #34 (sender and time), #40 (code language, formatted text), #27 (list cap, list kept across rooms), #32 (delivery state on your own pastes), #33 (recipient), #35 (stable sender identity). New issue needed: **batch id** for many files from one send (see [Many files](#many-files-from-one-send)).

## Job

Shows every paste in the room, who sent it and when, and puts the one next step for each (Copy, Open, View, Save, Play) on the card. Replaces today's card grid (`App.vue:31-36`) and type filter (`PasteTypeSwitcher.vue`).

Scope: room timeline. The event feeds reuse the cards; their order, expiry and download states are [events](events.md). The empty room is [pairing](pairing.md). Progress and delivery are [transfer](transfer.md). Full-size viewing is [previews](previews.md). Prototype: the sheet and column in `OrbitRoom.vue`, cards in `PCard.vue`.

## Anatomy

**Compact:** a bottom sheet over the board ([shell](shell.md)), **newest first** (the newest is nearest the handle):

```
╞══════════════════════════════════════╡ ← sheet: surface-overlay, 1 px border-strong top
│               ▔▔▔▔                   │   grabber (text-muted)
│ Timeline [12]  You sent a link · 2 min│   head: title, count box, latest line
├──────────────────────────────────────┤ ← subtle rule
│ ┃┌──────────────────────────────────┐│
│ ┃│ You → Everyone           Just now ││ ← own card: 3 px left rule in text colour
│ ┃│ ▤ invoice.pdf · 1.2 MB            ││
│ ┃│ ▮▮▮▮▮▮▮▮▯▯▯▯▯▯▯▯▯▯▯▯ SENDING 40%   ││ ← delivery (transfer.md)
│ ┃└──────────────────────────────────┘│
│ ┌──────────────────────────────────┐ │
│ │ ▣ Pixel 8                   2 min │ │ ← group header: square avatar, name, time
│ │ example.com                       │ │
│ │ /products/…/tent-green            │ │
│ │                   [↗ Open]  [⋯]   │ │ ← primary + more
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │ ← same sender, < 5 min: no header
│ │ 483 920              [⧉ Copy] [⋯] │ │
│ └──────────────────────────────────┘ │
```

**Expanded:** the right column, **oldest first, pinned to the end** (next to the composer), head "Timeline [12]" on `bg` with a subtle rule under it; max card width 720 px.

| Part | Look |
|---|---|
| Sheet head | `--pd-font-label`: "Timeline" bold, count in a square box (1 px `border`, tabular), latest line in `text-secondary`, one line, ellipsis |
| Card | `surface`, 1 px `border`, square, padding 12 (compact) / 16 (expanded), 8 px between cards, 16 px between groups. No shadow |
| Own card | Same `surface` (no tint), **left border 3 px `text`**. Header "You → {recipient}" |
| Group header | 24 px square avatar (hue swatch + initial, drawn locally), device name in `--pd-font-label`, time right-aligned in `text-secondary`, tabular |
| Action row | Primary: secondary button (1 px `border`, icon + verb). More: square icon button `⋯` |
| Focused from the board | Tapping a marker on a trace outlines the card 2 px `text`, offset 2 px, for 1.6 s, and scrolls it into view (`nearest`) |
| New-arrivals pill | Expanded only (compact puts newest at the top). Square, `surface-inverse` / `on-inverse` |
| Capped notice | One line row at the end of the list in `text-secondary` |

**Decision: no chat bubbles.** All cards full width; yours are marked by the heavy left rule and "You → …".

**Prototype gaps:** `PCard` draws progress as smooth bars and uses sentences ("Arriving from {device}… 40%", "Downloading and decrypting on this device… 40%", "Shared live, not kept. Only people connected at the time got it."). Use the stepped meter and state words from transfer.md ("RECEIVING 40%", "DECRYPTING 40%", "Shared live, not kept"). The avatar in the card header is round (`PAvatar`); it is square. Unknown senders read "A device that left"; use `receive.unknown-sender` "A device".

## Content and data

| Value | Source |
|---|---|
| Content, kind, file name, MIME, size | `ListedPaste` (`src/pastes/types.ts`), always after `readIncomingPaste` |
| Blob URL | `file_url`, made by the receiver in `src/pastes/list.ts`. Never a sender's URL |
| Sender | `from` → name and avatar from presence (#34). Unknown: `receive.unknown-sender` "A device". Snapshotted at arrival |
| Time | `receivedAt` set by the receiver; `sentAt` for your own (#34) |
| Your own pastes | Added as "You" (#34); recipient (#33); delivery (#32) |
| Code language, formatted | `language`, `format: "markdown"` (#40) |
| Size, file icon | `formatBytes`, `fileIcon` (via `fileKind.ts`). Never copied into components |
| Link targets | `linkUrl` (http(s) only); `contactUrl` for `mailto:`/`tel:` (below) |

### Kinds and card anatomy

The kind is worked out on the receiver from the validated paste: one `pasteKind(paste)` in `src/pastes/` with tests.

| Kind | Detected when | Card body | Primary | Fixtures |
|---|---|---|---|---|
| **Plain text** | `text`, none below | `--pd-font-ui` body, `pre-wrap`, `overflow-wrap: anywhere`, clamped 6 lines (compact) / 8 (expanded), "More" / "Less" toggle | **Copy** | `plain-*`, `intl-*`, `hostile-html`, `hostile-unbroken` |
| **Whitespace only** | Trimmed empty | `text-secondary`: `preview.text.whitespace-only` "Spaces only" | **Copy** | `plain-whitespace` |
| **One-time code** | 4–10 digits/capitals, one optional space or dash, ≥ half digits | `--pd-font-label` title size, tabular, grouped in 3s (display only) | **Copy** | `plain-otp` |
| **Link** | `linkUrl(text) !== null` | Domain (`--pd-font-label`, headline, `www.` dropped) + path in `text-secondary`, middle-truncated to 2 lines; "HTTP" label + open-lock icon when not https | **Open** | `link-long`, `link-bare` |
| **Text with links** | Links, emails, phone numbers inside text | As plain text; each is an inline link (`text`, underlined) | **Copy** | `link-mixed`, `link-email-phone` |
| **Code** | `paste_type: "code"` | `--pd-font-code` on `surface-sunken`, code bar above: language label + "{n} lines" (label face, caption); first 8 lines, no wrap, clipped at the right edge (no fade) | **Copy** | `code-*`, `large-*`, `hostile-bidi` |
| **Formatted** | `format: "markdown"` | Allow-listed tree ([previews](previews.md#formatted-text)), headings capped at headline, 8 lines | **Copy** | `markdown-*` |
| **Image** | `paste_type: "image"` | `<img>` blob URL, aspect clamped 1:2–2:1, `object-fit: cover`, top-anchored; 1, 2 or 3-up grid for several | **View** / **View all** | image fixtures, `image-with-script.svg` |
| **Image that can't be shown** | `<img>` error | Icon, name, size, `preview.image.unsupported` "Can't show here" | **Save** | `image-photo.heic` |
| **Video** | `video/*` or extension | Poster frame, duration box, play glyph | **Play** | `video-*` |
| **Audio** | `audio/*` | Name, duration, native `<audio controls preload="metadata">` | **Play** | `tone.wav` |
| **PDF** | Last extension `.pdf` | Icon box with "PDF", name, size | **Open** (pointer) / **Save** (touch) | `document.pdf` |
| **Document** | doc(x), xls(x), ppt(x), odt, ods, odp, rtf, pages, numbers, key | Icon box with EXT, name, "{size} · {kind}" | **Save** | — |
| **Data / text file** | csv, tsv, json, txt, md, log, code extensions, `text/*` | Icon box, name, size, first 3 lines in `--pd-font-code` (≤ 4 KB read) | **View** | `data.csv`, `notes.md`, `component.vue`, `ملف عربي.txt` |
| **Archive** | zip, 7z, rar, tar, gz, tgz, bz2, xz | Icon box, name, size; zip: "{n} items" once listed | **Save** | `archive.zip` |
| **Program** | exe, msi, bat, cmd, com, scr, pif, vbs, wsf, ps1, sh, command, app, dmg, pkg, apk, jar, deb, rpm, appimage, lnk | Icon box, name, size, warning row (warning icon + `text`) | **Save** | `invoice.pdf.exe` |
| **Unknown** | Anything else | Generic icon box with "?", name, size, `preview.file.no-type` "No file type" | **Save** | `no-extension` |
| **Empty file** | `file_size === 0` | Name, `preview.file.empty` "Empty file" | **Save** | `empty.txt` |
| **Many files** | Batch of ≥ 2 | Group card | **Save all** | `many/` |
| **Too big for this device** | Refused before arrival | Not a card (transfer.md) | — | `size-*.bin` |

Engineering notes: `fileKind.ts` needs `program`, `archive`, `data`, `code`, `document`, always by the **last** extension. Email/phone need `contactUrl(text)` returning only `mailto:` or `tel:`; `linkUrl` stays http(s)-only. Decision: addresses and numbers are tappable; Paste Deck contacts nothing.

### Many files from one send

- **Needed (new issue):** optional `batch: { id, index, count }` on `file-meta`, validated (`count` ≤ 1,000, `index` < `count`), kept by `readIncomingPaste`.
- **Group card:** header "{n} files · {total}"; images: a grid of up to 4 with "+{rest}"; files: a dense [PList](list.md) of the first 3 names with sizes as trailing values, then "+{rest}". Tapping opens the viewer; paging walks the batch.
- Arriving files show "{arrived}/{count}" in the group header (transfer.md).
- **Save all:** iOS `navigator.share({ files })`; desktop Chromium `showDirectoryPicker()`; elsewhere one `<a download>` per file. **(open)** local ZIP.
- No batch id: no grouping (guessing by time would merge unrelated sends).

### Truncation

| Content | Rule |
|---|---|
| Text | `line-clamp` by lines, never by characters; only the first 2,000 graphemes in the DOM (grapheme-safe cut) |
| Unbroken strings | `overflow-wrap: anywhere`; code clips; `min-width: 0` on every flex child |
| Combining marks | Body `overflow: clip; contain: paint` |
| URLs | Domain never truncated; path middle-truncated, 2 lines |
| File names | Middle-truncated, last extension always visible; 32 graphemes (compact), 48 (expanded); full name in the accessible name and tooltip |
| Bidi controls in names | Shown as visible markers (`⟨RLO⟩`, `warning`); extension computed in logical order |
| Device names | 40 characters max; one line, end ellipsis |

**Right to left:** every body `dir="auto"`; names and links in `<bdi>`; the extension in its own `<bdi dir="ltr">`.

### Actions

One primary per kind. The rest in the more menu (`surface-overlay`, `border-strong`, a dense [PList](list.md) of row buttons):

| Item | Shown for |
|---|---|
| Copy | Text, code, link, formatted, one-time code (formatted: safe HTML + Markdown source) |
| Copy as plain text | Formatted |
| Copy without hidden characters | Code with bidi controls |
| Copy link | Link |
| Copy image | Raster images (not SVG) |
| Open / View / Play | Everything (opens the viewer) |
| Open link | Link, text with one link: `window.open(linkUrl(…), "_blank", "noopener,noreferrer")` |
| Save / Save all | Files and images ([previews](previews.md#saving-and-sharing-out)) |
| Share… | When `navigator.canShare(payload)` |
| Remove from list | Everything; last, `danger` row |

Unavailable items are hidden, not greyed.

## States

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Alone, empty | No other device, no pastes | No sheet / empty column; the board shows the pairing card | Pair | — |
| Empty | Peers here, no pastes | One line in the list | Paste, drop, type | `timeline.empty` "Nothing yet" (sheet head latest line too) |
| Has pastes | `pasteList.add` | Cards | Primary, more, viewer | — |
| Arrival, in view | New paste; compact sheet scrolled to top, or expanded pinned to the end | Card enters at its place; list stays put relative to it | — | announced `receive.arrived` "{device} sent {type}" |
| Arrival, out of view | Scrolled away | No jump. Expanded: pill. Compact: the sheet head's latest line updates | Tap the pill | `timeline.new-pill` "↓ {count} new" |
| Own paste | You sent it | Left rule, "You → Everyone" / "You → {device}", delivery row | Same + delivery details | `timeline.from-you` "You → {recipient}"; `send.recipient-everyone` "Everyone" |
| Incoming file | `file-meta` accepted | Placeholder card in place with a stepped meter (transfer.md) | Wait; cancel (#41) | transfer |
| Paste rejected | `readIncomingPaste` null | One-line row, no card | — | `receive.rejected` "{device} sent something unreadable" |
| Copied | Copy succeeded | Button label "Copied" with a check for 2 s | — | `app.copied` "Copied" |
| Copy failed | Clipboard write rejected | Viewer opens with the text selected | Copy by hand | `app.copy-failed` "Couldn't copy" |
| Removed | Remove | Card replaced by a row "Removed" + Undo, 10 s, paused while focused | Undo | `timeline.removed` "Removed" + `app.undo` "Undo" |
| Saved | Save | Button label for 2 s | — | `timeline.saved` "Saved" / `timeline.download-started` "Downloading" |
| Program file | Program extension | Warning row | Save anyway | `preview.file.program` "Program · open only if you trust {device}" (safety line, kept) |
| Filtered | Filter chosen (≥ 10 pastes) | A line under the head; inverse "All" to clear | Clear | `timeline.filtered` "{filter} · All"; none: `timeline.filter-empty` "No {filter}" |
| Capped | Over `MAX_KEPT_PASTES` (#27) | One line at the old end of the list | — | `timeline.capped` "{count} older removed" |
| Viewer on a dropped paste | Cap drops the viewed paste | Viewer stays until closed | Save first | — |
| Reconnecting / offline | Shell state | List unchanged and usable | Everything local | shell |
| Leave room | Leave (#27) | List cleared after the shell's confirmation | — | `timeline.leave-confirm` "Clear {count} pastes and leave?" |
| Rejoin | Rejoin (#37) | Empty list | — | — |
| Reduced motion | `prefers-reduced-motion` | Arrivals appear without moving; scrolls jump | — | — |

**Decision on leaving (#27):** clear the list when leaving; pastes survive reconnects to the same room.

**Cap:** 100 pastes and received file bytes capped at 200 MB on phones, 500 MB elsewhere ([17 §6.6](../17-accessibility-performance.md)); oldest dropped first.

## Behaviour

1. **Order.** Compact sheet: newest first; a new paste scrolls the list to the top (`smooth`) unless the user has scrolled down. Expanded column: oldest first; pinned to the end while within 40 px of it; after your own send it scrolls to the end.
2. **Grouping.** Same sender, < 5 min apart: header once. Works in either order: the header sits on the first card of the run as displayed.
3. **Relative time.** "Just now" (< 45 s), "{n} min" (< 60 min), then clock time, "Yesterday, 14:02", then a short date. One shared 15 s timer, paused while hidden. Full date in `<time datetime title>`.
4. **Primary action.** One tap, no confirmation; feedback on the button label.
5. **Viewer.** Tap the card body (not its buttons), or Enter on a focused card. Links inside text open the link.
6. **More menu.** The ⋯ button, long-press (≈ 500 ms, not bound on images), right-click, Shift+F10.
7. **Pill** (expanded): tapping scrolls to the first unseen paste; it goes when the user reaches the end. Your own sends never show it.
8. **Filter.** No permanent type switcher. A "Show" filter (All, Text and links, Code, Images and video, Files) appears in the room menu at ≥ 10 pastes; per session.
9. **Keyboard.** `role="feed"`: Page Up/Down between cards; Enter opens; ⌘/Ctrl+C copies when nothing is selected; Delete/Backspace removes (with Undo); Shift+F10 menu; ⌘/Ctrl+↓ newest (expanded) / ⌘/Ctrl+↑ newest (compact).
10. **Arrivals never move focus.** They are announced.
11. **Remove** is local, with 10 s undo; the blob URL is freed after it.
12. **Long lists.** ≤ 100 pastes: no virtualisation; `content-visibility: auto` + `contain-intrinsic-size`; images `loading="lazy" decoding="async"`. Events own the > 200 case.
13. **Selection and bulk actions:** not in the first version **(open)**.

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Container | Bottom sheet over the board (peek / mid / full, shell.md) | Right column, strong rule on its left |
| Order | Newest first | Oldest first, pinned to the end |
| New arrivals out of view | Sheet head latest line | Pill |
| More menu, viewer | Sheet | Popover / dialog |

| Aspect | Touch | Pointer |
|---|---|---|
| Targets | 44 px buttons | 32 px minimum; ⋯ also appears on hover and focus but is always present |
| Menu | Long-press | Right-click, Shift+F10 |

## Motion

| Trigger | Moment | What moves | Token | Reduced motion |
|---|---|---|---|---|
| Arrival in view | M11 | Card opacity + `translateY(8px)`; your chip blinks once on the board | `--pd-motion-medium` `ease-enter` | Appears; no blink |
| Arrival out of view | M11 | Pill (expanded) or head line swaps | `--pd-motion-short` | Instant |
| Your paste appears | M7 | Card enters at its place | as M11 | Fade 150 ms |
| Placeholder becomes a card | M10 | Content swaps; cards below move with FLIP | `--pd-motion-medium` | Jump |
| Focus from the board | — | 2 px outline on, then off after 1.6 s | Instant | Same |
| Remove | M19 | Opacity; neighbours FLIP | `--pd-motion-short` | Fade; jump |
| Cap drops the oldest | M19 | Nothing | — | — |
| Card → viewer | M12 | [previews](previews.md#motion) | — | — |

Only `transform` and `opacity`. History loads (rejoin, reconnect) never animate.

## Accessibility

- `role="feed"`, `aria-busy` during batch inserts; each card an `<article>` with `aria-labelledby` (header) and `aria-describedby`, `aria-posinset` / `aria-setsize`.
- Card name: "{kind} from {device}, {time}" ("Link from Pixel 8, 2 minutes ago: example.com"); own: "You sent {kind} to Everyone, arrived on 2 of 3".
- Arrivals through the polite region (`receive.arrived`, merged within 2 s as `receive.arrived-many` "{count} new from {device}").
- Buttons have text or `aria-label` ("Open link to example.com", "Save invoice.pdf", "More actions for …").
- Images: `alt` = `preview.image-alt` "Image from {device}: {name}".
- One-time codes read digit by digit.
- The sheet handle names the count and the action ("Timeline, 12 pastes. Show more").
- Contrast: card text on `surface` meets AA in every theme (`tokens.test.ts`); the program warning pairs the icon with `text`.

## Acceptance checks

- `data-test="timeline"` has `role="feed"`; each `data-test="paste-card"` has the expected `data-kind` for every fixture.
- Compact: the first card is the newest. Expanded: the last card is the newest.
- 3 pastes from one device within 5 min render one `data-test="group-header"`.
- Own cards have a 3 px left border in the `text` colour and the same background as others.
- `plain-whitespace` → `data-test="whitespace-placeholder"`; `plain-otp` → `data-test="otp"`, Copy writes exactly `483920`.
- `link-long`: `data-test="link-domain"` reads `example-shop.co.uk`; no horizontal overflow at 320 px.
- `hostile-unbroken`, `intl-combining`: nothing paints outside the card.
- `hostile-html`: no `<img>`, `<script>` or `<a>` created.
- Only `mailto:`, `tel:` and `linkUrl` http(s) values appear in any `href`.
- `invoice.pdf.exe` shows `data-test="program-warning"`; the 250-character name ends `end.txt`.
- `image-with-script.svg` renders only as `<img src="blob:…">`.
- `image-photo.heic` in Chromium shows `data-test="image-unsupported"` and Save.
- Tapping a board marker scrolls its card into view and adds `data-test="card-lit"` for 1.6 s.
- Expanded, scrolled up + arrival → `data-test="new-pill"`, scroll unchanged; tapping it shows the first unseen card.
- 101 arrivals → `data-test="capped-notice"` "1 older removed"; the dropped blob URL is revoked.
- Leaving empties the list and revokes every blob URL.
- `readIncomingPaste` null → `data-test="rejected-row"` naming the sender.
- Remove → Undo within 10 s restores the card; after 10 s the URL is revoked.
- No card, avatar, button or pill has `border-radius` > 0 or a `box-shadow`.
- No request other than the app's own origin while rendering every fixture.
- Reduced motion: arrivals use no `transform`.
