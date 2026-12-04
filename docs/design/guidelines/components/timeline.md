# Timeline

**Workflows:** W1, W3, W4, W5, W6, W9 **Issues:** #34 (sender and time), #40 (code language, formatted text), #27 (list cap, list kept across rooms), #32 (delivery state on your own pastes), #33 (recipient), #35 (stable sender identity). New issue needed: **batch id** for "many files from one send" (see [Many files](#many-files-from-one-send)).

## Job

Shows every paste in the room, who sent it and when, and puts the one next step for each (Copy, Open, View, Save, Play) where the thumb or pointer already is. It replaces today's card grid (`App.vue:31-36`) and type filter (`PasteTypeSwitcher.vue`).

Scope: room timeline only. The event attendee feed (newest first, files downloaded on demand) reuses these cards but its order, expiry line and download states are owned by [events](events.md). The empty room is the pairing view, owned by [pairing](pairing.md). Progress and delivery are owned by [transfer](transfer.md). Full-size viewing and per-kind preview rules are in [previews](previews.md).

## Anatomy

Compact (phone), newest at the bottom next to the composer (11-adaptation §3):

```
┌──────────────────────────────────────┐
│  Only pastes sent while this device   │ ← session note (top of list)
│  is here show up. Nothing is stored.  │
│                                       │
│ ── 14:02 ──────────────────────────── │ ← time separator (gap ≥ 15 min)
│                                       │
│ (●) Pixel 8 · 2 min                   │ ← group header: avatar, name, time
│ ┌───────────────────────────────────┐ │
│ │ example.com                        │ │ ← card body (per kind)
│ │ /products/outdoor/…/tent-green?…   │ │
│ │                    [Open]  [⋯]     │ │ ← primary action + menu
│ └───────────────────────────────────┘ │
│ ┌───────────────────────────────────┐ │ ← next card, same sender, no header
│ │ 483 920                 [Copy] [⋯] │ │
│ └───────────────────────────────────┘ │
│                                       │
│ You → Everyone · Just now             │ ← your own paste
│ ┌───────────────────────────────────┐ │
│ │ ▣ invoice.pdf · 1.2 MB  [Open] [⋯] │ │
│ │ Arrived on 2 of 3 ›                │ │ ← delivery line (transfer.md)
│ └───────────────────────────────────┘ │
│            ┌──────────────────────┐   │
│            │ New: MacBook sent… ↓ │   │ ← new-arrivals pill (scrolled up)
│            └──────────────────────┘   │
├──────────────────────────────────────┤
│ Composer                              │
└──────────────────────────────────────┘
```

Expanded (≥ 840 px): same column, max content width 720 px, centred in the timeline pane; the menu button also appears on hover and focus; images and videos can be up to 480 px tall.

Parts:

| Part | Notes |
|---|---|
| **Session note** | Always first in the list. Says plainly that late joiners don't see earlier pastes (analogues O5) |
| **Time separator** | Centred clock time when two neighbouring pastes are ≥ 15 min apart |
| **Group header** | Avatar (24 px), device name, relative time. Shown once per group |
| **Card** | `surface`, `radius.card`, padding 12 (compact) / 16 (expanded). Body per kind, then an action row |
| **Action row** | One primary button (text button, accent) + one menu button (`menu` flag: "⋯" iOS/desktop, "⋮" Android) |
| **Delivery line** | Only on your own pastes. Content and states owned by [transfer](transfer.md) |
| **Incoming placeholder** | A file that is still arriving takes its final place in the timeline as a placeholder card with progress ([transfer](transfer.md)); it turns into the real card when it's done |
| **New-arrivals pill** | Floating above the composer, centred |
| **Capped notice** | Replaces the session note once old pastes have been dropped |

**Decision: no chat bubbles.** All cards are full width, including your own; yours are marked by "You → …" in the header and the delivery line. Bubbles would halve the width that code, links and images need on a phone. Own cards use the same `surface` (no accent fill), so contrast rules stay the same for every card.

## Content and data

| Value | Source |
|---|---|
| Paste content, kind, file name, MIME, size | `ListedPaste` (`src/pastes/types.ts`), always after `readIncomingPaste` (`src/pastes/incoming.ts`) |
| Blob URL | `file_url`, made by the receiver in `src/pastes/list.ts`. Never a sender's URL |
| Sender | `from` (peer id → name and avatar from presence) added by the receiver, **#34**. Until #34 lands, or when the peer id is unknown, the name is `receive.unknown-sender` "A device". Name and avatar are snapshotted at arrival, so the card doesn't change if the device leaves or reconnects. Until **#35**, a device that reconnects gets a new id and looks like a new sender |
| Time | `receivedAt` set by the receiver (never a sender-supplied time), `sentAt` for your own, **#34** |
| Your own pastes | Added to your own list as "You", **#34**; recipient ("Everyone" or a device, **#33**); delivery state, **#32** |
| Code language, formatted text | `language`, `format: "markdown"`, **#40** |
| Size | `formatBytes` from `src/utils/index.ts`. File icon: `fileIcon` from `src/utils/fileIcon.ts` (via `fileKind.ts`). Never copied into components |
| Link targets | `linkUrl` from `src/utils/index.ts` (http(s) only). `mailto:`/`tel:` see [Kinds](#kinds-and-card-anatomy) |

### Kinds and card anatomy

The card kind is worked out on the receiver from the validated paste, never from what the sender says it is. One function, `pasteKind(paste)`, in `src/pastes/` with tests (Phase 2).

| Kind | Detected when | Card body | Primary | Fixtures |
|---|---|---|---|---|
| **Plain text** | `text`, none of the rules below | `type.body`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, clamped to 6 lines (compact) / 8 (expanded), `timeline.show-more` / `timeline.show-less` when clamped | **Copy** | `plain-short`, `plain-paragraphs`, `plain-address`, all `intl-*`, `hostile-html`, `hostile-unbroken` |
| **Whitespace only** | `text` whose trimmed content is empty | Placeholder in `textSecondary` italics: `preview.text.whitespace-only` | **Copy** | `plain-whitespace` |
| **One-time code** | `text`, trimmed is 4–10 characters of digits or capitals, optionally split by one space or dash, at least half digits | `type.title`, monospace digits, grouped in 3s for reading (display only; copy is exact) | **Copy** | `plain-otp` |
| **Link** | `text`, trimmed is one link: `linkUrl(text) !== null` | Domain in `type.headline` (`URL.hostname`, `www.` dropped), path in `footnote` `textSecondary`, middle-truncated to 2 lines; "http" label with an open-lock icon when not https | **Open** (via `linkUrl`) | `link-long`, `link-bare` |
| **Text with links** | `text` containing links, email addresses or phone numbers | As plain text; each link, address or number is its own inline link (accentText, underlined) | **Copy** (the text) | `link-mixed`, `link-email-phone`, `intl-rtl` |
| **Code** | `paste_type: "code"` | Monospace `type.code` on `surfaceSunken`, first 8 lines, no wrapping, right-edge fade; language chip from `language` (#40) or "Plain text" ([previews](previews.md#code)); highlighted lazily ([previews](previews.md#code)) | **Copy** (exact) | all `code-*`, `large-*`, `hostile-bidi` |
| **Formatted text** | `text` with `format: "markdown"` (#40) | The allow-listed tree from [previews](previews.md#formatted-text), headings capped at `type.headline` in the card, clamped to 8 lines | **Copy** (formatted + plain) | `markdown-notes`, `markdown-table`, `hostile-html` sent as formatted |
| **Image** | `paste_type: "image"` (MIME `image/*`, `incoming.ts:38-40`) | `<img>` with the blob URL, frame aspect clamped between 1:2 and 2:1, `object-fit: cover`; tall images anchored to the top; file name not shown | **View** | `image-photo-landscape`, `image-screenshot-tall`, `image-panorama`, `image-tiny`, `image-transparent`, `image-with-script.svg` |
| **Image that can't be shown** | `<img>` fires `error` (HEIC in Chrome/Firefox, corrupt data) | Image icon, name, size, `preview.image.unsupported` | **Save** | `image-photo.heic` |
| **Video** | `file` with `video/*` MIME or video extension | Poster frame (first frame), duration chip, play glyph; aspect clamped 9:16 to 2:1 | **Play** (opens the viewer playing) | `video-720p.mp4`, `video-portrait.mov` |
| **Audio** | `audio/*` or audio extension | Name, duration, native compact `<audio controls preload="metadata">` inline | **Play** (the inline control) | `tone.wav` |
| **PDF** | `.pdf` as the **last** extension | PDF icon, name, size | **Open** (desktop) / **Save** (iOS, Android), see [previews](previews.md#pdf) | `document.pdf` |
| **Document** | doc, docx, xls, xlsx, ppt, pptx, odt, ods, odp, rtf, pages, numbers, key | Kind icon, name, `timeline.file-meta` ("{size} · {kind}") | **Save** | — |
| **Data / text file** | csv, tsv, json, txt, md, log, or a code extension (ts, js, vue, py…), or `text/*` | Kind icon, name, size, first 3 lines as plain monospace (decoded lazily, max 4 KB read) | **View** | `data.csv`, `notes.md`, `component.vue`, `ملف عربي.txt`, `🎉 party plan 🎉.txt`, long-name `.txt` |
| **Archive** | zip, 7z, rar, tar, gz, tgz, bz2, xz | Archive icon, name, size; for zip: "{n} items" once listed ([previews](previews.md#archive)) | **Save** | `archive.zip` |
| **Program** | exe, msi, bat, cmd, com, scr, pif, vbs, wsf, ps1, sh, command, app, dmg, pkg, apk, jar, deb, rpm, appimage, lnk | Kind icon for programs, name, size, and a warning line with the warning icon (`text` colour, not colour alone) | **Save** | `invoice.pdf.exe` |
| **Unknown** | Anything else, incl. no extension | Generic icon, name, `preview.file.no-type` when there's no extension, size | **Save** | `no-extension` |
| **Empty file** | `file_size === 0` (accepted by `readIncomingPaste`) | Kind icon, name, `preview.file.empty` instead of the size; no preview | **Save** | `empty.txt` |
| **Many files** | Several file pastes from one send (batch id, see below) | Group card | **Save all** | `many/` (40 files) |
| **Too big for this device** | 100,000,000 B limit, refused before arrival | Not a card: shown by [transfer](transfer.md) | — | `size-at-limit.bin`, `size-over-limit.bin` |

Engineering notes for Phase 2:
- `fileKind.ts` needs new kinds: `program`, `archive` (beyond `zip`), `data`, `code`, `document` (merging `doc`/`spreadsheet`/presentations), and must keep using the **last** extension (it already does: `invoice.pdf.exe` → `exe`).
- Email and phone detection need a strict pattern and a sibling of `linkUrl`, `contactUrl(text)`, returning only `mailto:` or `tel:` (digits, spaces and a leading `+` only). `linkUrl` stays http(s)-only. **Decision:** make addresses and numbers tappable. They open the user's own mail or phone app on a tap; Paste Deck contacts nothing.
- "Text with links" needs a link finder that runs `linkUrl` on each candidate token; anything `linkUrl` rejects stays plain text.

### Many files from one send

Today each file is a separate paste with no batch information, so the receiver can't tell "40 files at once" from "40 sends".

- **Needed (new issue):** an optional `batch: { id, index, count }` on `file-meta`, validated (`count` ≤ 1,000, `index` < `count`), kept by `readIncomingPaste`.
- **Group card** when a batch has 2 or more files: header "{n} files · {total size}"; for images a grid of up to 4 thumbnails with "+{rest}" on the last; for other files the first 3 names, then "and {rest} more". Tapping a file opens it in the viewer; paging walks the batch.
- Files still arriving show in the group card as a count ("12 of 40 arrived", owned by [transfer](transfer.md)).
- **Save all:** iOS, `navigator.share({ files })` with all files (one share sheet, "Save to Files"). Desktop Chromium, `showDirectoryPicker()` and one write per file. Elsewhere, one `<a download>` per file; the browser may ask once to allow several downloads. **(open)** Making a ZIP locally would avoid that prompt but contradicts analogues X4; only worth it if the prompt tests badly.
- Without a batch id (older clients), no grouping. Guessing by time would merge unrelated sends.

### Truncation

| Content | Rule |
|---|---|
| Any text in a card | Clamped by **lines** in CSS (`line-clamp`), never by character count, so emoji and combining marks are never split. Only the first 2,000 graphemes (`Intl.Segmenter`, code-point fallback) are put in the DOM; the cut is grapheme-safe |
| Long unbroken strings | `overflow-wrap: anywhere` in text cards; code cards don't wrap and clip with a fade. The layout never widens (`min-width: 0` on every flex child) |
| Stacked combining marks | The card body clips (`overflow: clip`, `contain: paint`), so marks never draw over neighbouring cards |
| URLs | Domain on its own line, never truncated (it wraps if it must). Path and query middle-truncated: start of the path … end, 2 lines max. Full URL in the viewer |
| File names | Middle-truncated, the **last** extension always visible: `very-long-file-name-very-lo…end.txt`. Budget: 32 graphemes (compact), 48 (expanded). Extension kept whole if ≤ 10 characters. Full name in the accessible name, the tooltip and the viewer |
| Bidi controls in names | U+202A–202E and U+2066–2069 in file names are shown as visible markers (`⟨RLO⟩`, warning colour) and the extension is computed in logical order, so `invoice‮fdp.exe` can't pose as a PDF |
| Device names | 40 characters max already (`shared/signaling.ts`); truncated with an end ellipsis at one line |

**Right to left.** Every text body has `dir="auto"`; file names, device names and links are wrapped in `<bdi>`. The extension is its own `<bdi dir="ltr">`, so `ملف عربي.txt` reads correctly. (Fixtures `intl-rtl`, `ملف عربي.txt`.)

### Actions

One primary action per kind (table above, analogues A10). Everything else is in the `menu` (button `app.more`):

| Menu item | Shown for | What it does |
|---|---|---|
| **Copy** (`timeline.copy`) | Text, code, link, formatted, one-time code | Copies the exact `text_content` (for formatted: `text/html` from our safe tree plus the markdown source as `text/plain`) |
| **Copy as plain text** | Formatted text | The rendered text without markup characters |
| **Copy without hidden characters** | Code containing bidi controls | Copies with them removed |
| **Copy link** | Link | Copies the `linkUrl` result |
| **Copy image** | Raster images | `image/png` to the clipboard (converted via canvas if needed). Not for SVG |
| **Open** (`timeline.open`) / **View** (`timeline.view`) / **Play** (`timeline.play`) | Everything | Opens the viewer ([previews](previews.md)); View for images and data files, Play for video and audio |
| **Open link** | Link, text with one link | `window.open(linkUrl(…), "_blank", "noopener,noreferrer")` |
| **Save** (`timeline.save`; group card `timeline.save-all`) | Files and images | Per the `save` flag ([previews](previews.md#saving-and-sharing-out)) |
| **Share…** | When `navigator.canShare(payload)` is true | `share({ text })`, `share({ url })` or `share({ files })`. Hidden when unsupported |
| **Remove from list** (`timeline.remove`) | Everything | Local only. Frees the blob URL after the undo window |

The menu follows HIG ordering: copy and open first, share, then Remove last and in `danger` colour. Unavailable items are hidden, not greyed (PR §3). Primary action is never repeated as the first menu item except Copy, which stays first so the menu reads the same on every card.

## States

| State | Trigger (inventory ref or issue) | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Empty room | No other device (inventory §2.5 "empty") | Pairing view instead of the timeline ([pairing](pairing.md)) | Pair | owned by pairing |
| Others here, no pastes | Peers joined, list empty | Session note, then a centred hint above the composer | Paste, drop, type | `timeline.empty`: "Nothing here yet. Paste, drop or type below. It goes to everyone in the room." |
| Session note | Always at the top | One quiet line | — | `timeline.session-note`: "Only pastes sent while this device is here show up. Nothing is stored." |
| Has pastes | `pasteList.add` | Cards, newest at the bottom, scrolled to the end | Primary, menu, open viewer | — |
| Arrival while at the bottom | New paste (inventory §2.4) | Card enters at the bottom; list stays pinned | — | announced: `receive.arrived`: "{device} sent {type}" (e.g. "Pixel 8 sent a link") |
| Arrival while scrolled up | New paste, user > 1 card-height from the end | Pill "New: {device} sent {type} ↓"; several: "{count} new ↓". No scroll jump | Tap pill: scroll to the first unseen | `timeline.new-pill`: "New: {device} sent {type}", `timeline.new-pill-many`: "{count} new" |
| Own paste | You sent it (#34) | "You → Everyone" or "You → {device}" header, delivery line | Same actions; delivery details ([transfer](transfer.md)) | `timeline.from-you`: "You → {recipient} · {time}", with `send.recipient-everyone`: "Everyone". Others: `timeline.from`: "{device} · {time}" |
| Incoming file in progress | `file-meta` accepted (inventory §2.4) | Placeholder card in place ([transfer](transfer.md)) | Wait; cancel (#41) | owned by transfer |
| Paste rejected | `readIncomingPaste` null or bad control message (inventory §2.4, §7.11) | Small inline row, no card | — | `receive.rejected`: "{device} sent something Paste Deck can't show." |
| Copied | Copy succeeded | `status` flag: inline "Copied" on the button (iOS, desktop) or snackbar (Android) | — | `app.copied`: "Copied" |
| Copy failed | Clipboard write rejected (inventory §7.22) | `status` message; the viewer opens with the text selected | Copy by hand | `app.copy-failed`: "Couldn't copy. It's selected: press {shortcut} to copy it." |
| Removed | Remove from list | Card collapses; Android snackbar "Removed · Undo"; iOS and desktop a one-line "Removed · Undo" row. Both stay 10 s and pause while focused (17 §1, WCAG 2.2.1) | Undo | `timeline.removed`: "Removed", `app.undo`: "Undo" |
| Saved / download started | Save | `status` | — | `timeline.saved`: "Saved {name}" (`showSaveFilePicker`) or `timeline.download-started`: "Download started" (`<a download>`, which can't confirm) |
| Program file | Program extension | Warning line on the card | Save anyway | `preview.file.program`: "Program file (.{ext}). Only open it if you trust {device}." |
| Image can't be shown | `<img>` error | Icon card | Save | `preview.image.unsupported`: "This browser can't show this image. Save it to open it." |
| Filtered | Filter chosen (below) | Sticky bar under the header; pill counts arrivals hidden by the filter. No matches: `timeline.filter-empty`: "No {filter} yet" | Clear filter | `timeline.filtered`: "Showing {filter} · Show all" |
| Capped | More than `MAX_KEPT_PASTES` (inventory §2.5 "oldest dropped", §7.12, #27) | Session note replaced by the capped notice with the count | — | `timeline.capped`: "{count, plural, one {# older paste was} other {# older pastes were}} removed from this list. It keeps the newest {max}." |
| Viewer open on a dropped paste | Cap drops the paste being viewed | Viewer stays open until closed (it holds its own reference; blob freed on close) | Save it first | — |
| Reconnecting | Socket drop (inventory §2.1) | List unchanged; banner owned by [shell](shell.md). Incoming placeholders fail ([transfer](transfer.md)) | — | — |
| Leave room | Leave (inventory §2.5 "list kept across rooms", #27) | **List cleared** after the shell's `confirm` (one confirmation per Leave; files in flight or a draft take precedence, [shell](shell.md#shell-level-states)) | — | `timeline.leave-confirm`: "Leave the room? The pastes here will be cleared from this device." (only when the list isn't empty) |
| Rejoin | Rejoin from start screen (#37) | Empty list plus session note | — | — |
| Offline | `offline` event (#37) | List unchanged and usable (copy, save, view all work offline) | Everything local | banner owned by shell |
| Reduced motion | `prefers-reduced-motion` | Arrivals fade in place; no slide, no auto-scroll animation (jumps) | — | — |

**Decision on leaving (#27):** clear the list when leaving a room. A separator ("From maple-river-tiger-cloud") was considered, but it contradicts "nothing is stored", shows a previous room's content to whoever is next to the screen, and keeps blob memory alive. Pastes survive reconnects to the *same* room.

**Cap:** by count (100) and by memory: received file bytes are capped at 200 MB on phones and 500 MB elsewhere ([17 §6.6](../17-accessibility-performance.md)). Over either limit the oldest pastes are dropped first, with the same notice. Measure on a budget Android phone in Phase 2.

## Behaviour

1. **Order and pinning.** Newest at the bottom. On entering the room and after your own send, the list scrolls to the end. It stays pinned while the user is within one card height of the end; otherwise arrivals don't move the scroll position (use `overflow-anchor` and keep the anchor on the visible card).
2. **Grouping.** Consecutive pastes from the same device less than 5 minutes apart form a group: header once, 8 px between cards (16 px between groups). A time separator appears when neighbours are ≥ 15 minutes apart.
3. **Relative time.** `timeline.just-now` "Just now" (< 1 min), `timeline.minutes-ago` "{n} min ago" (< 60 min), then clock time ("14:02"), "Yesterday, 14:02", then a short date ([16 §2](../16-content.md#2-numbers-sizes-times-and-variables)). `Intl.RelativeTimeFormat` and `Intl.DateTimeFormat` in the device locale. One shared timer per minute, paused while the page is hidden. The full date and time is in the `<time datetime>` title.
4. **Primary action.** One tap or click, no confirmation. Its feedback goes through the `status` flag.
5. **Opening the viewer.** Tap or click the card body (not the buttons), or Enter on a focused card. Links inside text are their own targets and open the link, not the viewer.
6. **Menu.** The menu button, long-press (≈ 500 ms, cancelled by movement) on touch, right-click and Shift+F10 / the context-menu key on desktop (`menu` flag). Long-press is not bound on images, so the system "Save to Photos" callout still works there; images use the menu button.
7. **New-arrivals pill.** Appears when an arrival is out of view. Tapping it scrolls to the first unseen paste (not the last), then the pill disappears. It also disappears when the user scrolls to the bottom. Your own sends never show the pill; they scroll to the end.
8. **Filter. Decision: drop the always-visible type switcher.** Room sessions are short and the list is usually under 20 items; the switcher costs a permanent bar on phones. A **"Show" filter** (`timeline.filter-all`, `timeline.filter-text`, `timeline.filter-code`, `timeline.filter-media`, `timeline.filter-files`: All, Text and links, Code, Images and video, Files) appears in the room header's overflow menu once the list has 10 or more pastes. A filter is per session and is cleared on leave. The event attendee feed may need it permanently ([events](events.md) decides).
9. **Keyboard (desktop).** The list is a feed: Tab enters it, Page Up / Page Down move between cards (WAI-ARIA feed pattern). On a focused card: Enter opens the viewer; ⌘/Ctrl+C copies its content when no text is selected; Delete / Backspace removes it (with Undo); Shift+F10 opens the menu. ⌘/Ctrl+↓ jumps to the newest paste.
10. **Focus is never moved by arrivals.** New cards don't take focus; they are announced.
11. **Remove.** Removes the card locally (other devices keep theirs), with a 10 s undo (17 §1). The blob URL is freed when the undo window ends.
12. **Long lists.** Rooms hold at most 100 pastes, so no virtualisation. Each card uses `content-visibility: auto` with `contain-intrinsic-size` from its last measured height; images use `loading="lazy"` and `decoding="async"`. The component virtualises only above **200 items and only if a trace shows scroll frames over budget** ([17 §6.4](../17-accessibility-performance.md#64-long-lists)), which only events can reach (500 posts, #27); [events](events.md) owns that case.
13. **Selection and bulk actions (open).** Not in the first version. "Clear list" in the room header overflow covers the main need. A select mode (Save selected, Remove selected) can come later if tests ask for it.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| `menu` | "⋯" pull-down; long-press | "⋮" menu; long-press | Right-click; "⋯" on hover and focus; Shift+F10 | As the device's family |
| `status` for Copy/Save | Inline: button label turns to "Copied" with a check for 2 s (M16) | Snackbar, 4 s, above the composer | Inline; `mac` footer status line, `windows` InfoBar for failures only | As family |
| Remove undo | Inline "Removed · Undo" row | Snackbar with Undo | Inline row | As family |
| Card | `radius.card` 18, no shadow, hairline `border` in dark | Tonal `surface`, radius 16 | Radius 10 / 8, hairline | Radius 22, soft shadow tinted with the hue |
| Primary button | Text button, accent | Tonal button (filled tonal) | Text button, `size.control` 28/32 | Filled pill |
| Density | `size.target` 44 | 48 | 28/32 (44 coarse) | 44 |
| Group header | `footnote` | `caption` medium | `caption` | `footnote`, avatar 28 |
| Pill | Glass bar material (solid under reduced transparency) | Extended FAB style, `surfaceRaised` | `surfaceRaised` with border | Accent-filled |

## Motion

Moments and their per-skin values are defined in [13-motion](../13-motion.md) (M-numbers below); this spec only says which applies.

| Trigger | Moment | What moves | Token (summary) | Reduced motion |
|---|---|---|---|---|
| Paste arrives (pinned) | M11 Arrival in the timeline | Card `translateY(16px) → 0` + opacity; sender's avatar ring flashes once | `motion.medium` + `motion.easeEnter` | Fade 150 ms; scroll jumps |
| Paste arrives (scrolled away) | M11 | Nothing in the list; the pill enters and updates its text | pill `motion.short` + `motion.easeEnter` | Fade |
| Your own paste appears | M7 Send | Card moves from the composer to its slot | per M7 | per M7 |
| Incoming placeholder becomes a card | M10 Incoming progress (owned by [transfer](transfer.md)) | Content cross-fades; cards below move with FLIP | `motion.medium` + `motion.easeStandard` | Instant swap |
| Scroll to new via pill | M11 | Native `scrollTo({ behavior: "smooth" })` | browser | `behavior: "auto"` |
| Copied, saved, removed status | M16 Inline status / snackbar | Label cross-fade or snackbar | per `status` flag | Fade 150 ms |
| Remove from list | M19 Removal by the user | Opacity → 0, scale → 0.96; neighbours FLIP | `motion.short` + `motion.easeExit` | Fade; neighbours jump |
| Cap drops the oldest | M19 Removal by the app | No animation (off-screen at the top) | — | — |
| Card → viewer | M12 ([previews](previews.md#motion)) | — | — | — |

Animate only `transform` and `opacity`; neighbours move with FLIP, never a `height` transition on the list (principle 9). History loads (rejoin, reconnect) never animate.

## Accessibility

- The list is `role="feed"` with `aria-busy` while a batch is being inserted; each paste is an `<article>` with `aria-labelledby` (header) and `aria-describedby` (body summary), `aria-posinset` / `aria-setsize`.
- Accessible name per card: "{kind} from {device}, {time}" (e.g. "Link from Pixel 8, 2 minutes ago: example.com"). For your own: "You sent {kind} to Everyone, arrived on 2 of 3".
- Arrivals go through the app's single polite live region (11-adaptation §4): `receive.arrived`. Several within 2 s are combined (`receive.arrived-many`, 17 §4.3). Failures (rejected paste) use the assertive region only if the user was the intended recipient of a direct send.
- Buttons have text labels or `aria-label` ("Copy", "Open link to example.com", "Save invoice.pdf", "More actions for …").
- Images: `alt` = `preview.image-alt` ("Image from {device}: {name}"); no sender-provided alt exists, so none is trusted.
- One-time codes are read digit by digit: `aria-label` with spaces between digits.
- Hit targets per `size.target`; the menu button is never smaller than the target even when it looks smaller.
- Contrast: all text roles meet AA per `tokens.test.ts`; the program warning pairs the `warning` icon with `text` colour.
- The new-arrivals pill is a button, reachable by keyboard, and announced only once (the arrival itself is already announced).

## Acceptance checks

- `data-test="timeline"` has `role="feed"`; each `data-test="paste-card"` has `data-kind` equal to the expected kind for every text fixture in `TEXT_FIXTURES` and every binary fixture in `design-fixtures/`.
- With 3 pastes from one device within 5 min, one `data-test="group-header"` is rendered.
- `plain-whitespace` renders `data-test="whitespace-placeholder"`; `plain-otp` renders `data-test="otp"` and Copy writes exactly `483920`.
- `link-long`: `data-test="link-domain"` reads `example-shop.co.uk`; the card's scroll width equals its client width at 320 px.
- `hostile-unbroken` and `intl-combining`: no horizontal overflow at 320 px; nothing paints outside the card (screenshot check).
- `intl-emoji` clamped: the visible text ends on a complete grapheme.
- `hostile-html`: no `<img>`, `<script>` or `<a>` element is created inside the card; the text shows literally.
- `link-email-phone`: two links with `href` starting `mailto:` and `tel:`; no other schemes ever appear in any `href` in the timeline (test over all fixtures).
- Every `href` to an http(s) target equals `linkUrl(…)` of its source text.
- `invoice.pdf.exe` shows `data-test="program-warning"` and the extension chip `.exe`; the 250-character name ends with `end.txt` when truncated.
- `ملف عربي.txt` and all text bodies have `dir="auto"` or are inside `<bdi>`.
- `image-with-script.svg` is rendered only as `<img src="blob:…">`; no `<svg>`, `<object>`, `<embed>` or `<iframe>` exists in the timeline.
- `image-photo.heic` in Chromium shows `data-test="image-unsupported"` and a Save primary.
- `empty.txt` shows "Empty file", no preview element.
- Scrolled up + arrival → `data-test="new-pill"` appears, scroll position unchanged; tapping it scrolls the first unseen card into view.
- 101 arrivals → `data-test="capped-notice"` shows "1 older paste…"; the dropped paste's blob URL was revoked.
- Leaving the room empties the list and revokes every blob URL.
- `readIncomingPaste` returning null produces `data-test="rejected-row"` naming the sender.
- Remove → Undo within 10 s restores the card with the same blob URL; after 10 s the URL is revoked.
- No network request other than the app's own origin while rendering every fixture (Playwright request log).
- With `prefers-reduced-motion`, arrival animations use opacity only.
