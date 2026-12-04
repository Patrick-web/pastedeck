# Composer

**Workflows:** W1, W3, W4 (W6 for the recipient, W9 for refusals before sending). **Issues:** #39 paste/drop anywhere and type from content, #40 code language and formatted text, #33 send to one device, #28 size limit, #31 lost drafts and clipboard alerts, #32 per-device results (shown by [transfer](transfer.md)).

## Job

Get whatever the user has (typed text, a paste, a dropped file, a photo) ready to send in as few steps as possible, with the right type already chosen, and send it. The recipient is picked on the board ([presence](presence.md)), not in the composer. Once sent, the paste becomes a card in the timeline; everything after that is [transfer](transfer.md). Prototype: `PComposer.vue`.

## Anatomy

**Bar** (both layouts; compact: pinned under the timeline sheet; expanded: at the bottom of the timeline column):

```
┌──────────────────────────────────────────────┐ ← 1 px border-strong (region rule)
│ ┌──┐ ┌───────────────────────────────┐ ┌──┐ │
│ │ +│ │ Paste or type                 │ │ ➤│ │
│ └──┘ │ [▤ Code · TypeScript]         │ └──┘ │   type chip (only with text)
│      └───────────────────────────────┘      │
│ No one else here                             │ ← status line (only when Send can't act)
└──────────────────────────────────────────────┘
  attach   field (sunken well, grows to 180 px)   Send (ink fill)
```

**With attachments** (tray above the row):

```
│ ┌────┐┌────┐┌────┐┌────┐ +33              │  tray: square tiles, 1 px border, ✕ in a corner
│ │img ││img ││PDF ││ZIP │                  │  file tile: icon + EXT + size
│ └────┘└────┘└────┘└────┘                  │
│ 3 files · 4.1 MB                          │  summary (tabular)
```

| Part | Look |
|---|---|
| Attach (+) | Square 44 px (coarse) / 36 px (fine) secondary button. Opens a menu (`surface-overlay`, `border-strong`): Photo, File, (Camera on Android) |
| Field | `surface-sunken`, 1 px `border-strong` (fields need 3:1; `border` is under that in Mono and Paper), square. `--pd-font-ui`, body size (16 px minimum: Safari zooms smaller fields). Code type switches the field to `--pd-font-code` |
| Type chip | Square, 1 px `border`, `--pd-font-label` caption: kind icon + "Text" / "Code · {language}" / "Formatted". Tap cycles Text → Code → Formatted. Shown only when there is text |
| Send | Square icon button, ink fill (`accent` / `on-accent`). Disabled: `surface-sunken` with `text-muted` icon, still focusable |
| Status line | One line, caption, `text-secondary`, under the row; `role="status"` |
| Tray | Horizontal, wraps after 8 tiles into "+{n}" |
| Size meter | Appears at 10 KB of text: "12 KB" in tabular figures, right-aligned in the status line; plus a 20-cell stepped meter of the 200 KB text limit once past 150 KB |

**Prototype gaps:** the attach button class is `round` (the global zero-radius rule hides it; name it square); disabled reasons are full sentences ("Nobody else is here yet. Add a device first") and shown below the bar; they become the short words below. The prototype has no tray limit marks, meter or formatting toolbar yet.

## Content and data

| Value | Source today | Change needed |
|---|---|---|
| Text body | `TextUploader`/`CodeUploader`, lost on tab switch | One draft object, kept across type changes (#31) |
| Type | `activePasteBox` tab | Detected from content (#39); the type chip overrides |
| Paste type sent | `text` / `code` / `image` / `file` (`src/pastes/types.ts`) | Links as `text` (receiver detects). Formatted = `text` + `format: "markdown"`; code gets `language` (#40) |
| Attachments | `createSelection` (`src/pastes/selection.ts`) | Per-file limit, round units (#28) |
| Size limit | `MAX_SEND_BYTES` = 10⁸ bytes | Shown as "100 MB" (#28) |
| Text limit | 200 KB per message (`MAX_CONTROL_BYTES`) | Shown by the meter |
| Recipient | Everyone with an open channel | Everyone or one device (#33), read from the board |
| Room and link state | `RoomStatus`, `mesh.state.connected` | Drives Send's disabled reasons |

**Fixtures:** detection: `plain-short`, `plain-otp`, `plain-address` (text), `link-long`, `link-bare` (link), `link-mixed`, `link-email-phone` (text), every `code-*` (code + language), `markdown-notes`, `markdown-table`, `intl-*` (text), `hostile-html` (plain text), `hostile-bidi` (code, characters revealed). Size: `large-json`, `large-log`. Tray: the image fixtures, `image-photo.heic`, `image-with-script.svg`, `no-extension`, `empty.txt`, `invoice.pdf.exe`, `ملف عربي.txt`, `🎉 party plan 🎉.txt`, the 250-character name, `size-at-limit.bin`, `size-over-limit.bin`, `many/`.

## States

Send's accessible name and the status line use the same short words.

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Empty | Nothing drafted | Placeholder; Send disabled, no status line | Type, paste, attach, drop | `send.placeholder` "Paste or type"; Send name `send.reason.empty` "Nothing to send" |
| Room connecting | `connecting` | Send disabled | Draft | `send.reason.connecting` "Connecting" |
| Reconnecting | `reconnecting` | Send disabled; draft kept | Draft | `send.reason.reconnecting` "Reconnecting" |
| Offline | `offline` (#37) | Send disabled | Draft | `send.reason.offline` "Offline" |
| Room full | `full` | Composer hidden; shell shows the full state | — | — |
| Alone | No peers | Send disabled | Draft | `send.reason.alone` "No one else here" |
| Devices still linking | Peers listed, no channel open | Send **enabled**; status line | Send: the paste waits (WAITING on the board) | `send.reason.linking` "Connecting to {device}" / "Connecting to {count} devices" |
| Picked device not linked | Recipient's link not open | Send enabled; status line | Send (waits) | `send.reason.linking-one` "Waits for {device}" |
| Picked device left | Recipient left | Send disabled; one-tap fix in the status line. Never widened to everyone silently | Send to everyone; pick another | `send.recipient-gone` "{device} left" + `send.recipient-use-everyone` "Send to everyone" |
| Typing | Text | Field grows to 180 px, then scrolls | Send; change type | — |
| Link | Whole draft is one URL `linkUrl` accepts | Type chip "Link" | Send | `send.detected.link` "Link" |
| Code (high) | Behaviour 3 | Chip "Code · {language}", field monospace | Change language; cycle type | `send.detected.code` "Code · {language}" |
| Code (medium) | Behaviour 3 | Stays Text; chip shows "Text" with a second chip "Code?" | Tap "Code?" to switch | `send.suggest.code` "Code?" |
| Language unsure | Below threshold | "Code · Plain text" | Pick a language | `send.language.unknown` "Plain text" |
| Formatted pasted | Clipboard `text/html` with allowed elements | Chip "Formatted"; formatting shown | Cycle to Text | `send.detected.formatted` "Formatted" |
| Markdown suggested | ≥ 2 Markdown block markers | Second chip "Format?" | Tap to switch | `send.suggest.formatted` "Format?" |
| Unsupported markup | HTML, images, tables in Formatted | Shown literally | — | — (no note) |
| Hidden characters in code | Bidi or zero-width characters | Marked inline in `warning` (same as previews); status line | Remove; send anyway | `send.code.hidden` "{count} hidden characters" + "Remove" |
| Too long to highlight | Over 100 KB, 5,000 lines or a 5,000-char line | Plain monospace | Send | — |
| Text near limit | > 150 KB | Meter visible, `warning` icon | Trim | `send.size.near` "{size} of {max}" |
| Text over limit | > 200 KB (`large-json`) | Send replaced by "Send as file"; meter cells all lit, `danger` | Send as file; trim | `send.size.text-over` "Too long · {size} of {max}" + `send.as-file` "Send as file" |
| Attachments fine | Files picked, dropped, pasted | Tray; summary | Remove; add; send | `send.tray.summary` "{count} files · {size}"; tile remove (SR) `send.remove-item` "Remove {name}" |
| Attachment over limit | > 100 MB (`size-over-limit.bin`) | Tile with `danger` border and "TOO BIG"; not counted | Remove | `send.tray.too-big` "TOO BIG"; summary adds `send.over-limit` "{count} over {max}" |
| All over limit | Every tile too big | Send disabled | Remove | `send.reason.all-too-big` "Too big · {max} per file" |
| HEIC | `.heic` | Tile shows "HEIC" | Keep | — |
| Empty file | 0 bytes | Tile shows "0 B" | Keep or remove | — |
| Double extension | `invoice.pdf.exe` | Middle-truncated name; icon from the last extension | — | — |
| Many | > 8 tiles | 7 tiles + "+{n}" tile; tapping it opens the full grid (sheet/dialog) with Remove all | Remove any | `send.tray.more` "+{count}"; `send.tray.clear` "Remove all" |
| Clipboard read denied | Paste chip, `read*` rejects | Status line | Paste with keyboard | `app.clipboard-read-denied` "Can't read the clipboard · use {shortcut}" |
| Clipboard empty | Nothing usable | Status line | — | `app.clipboard-empty` "Clipboard empty" |
| Folder dropped | Directory entry | Ignored, status line **(open: zip it?)** | — | `send.drop.folder` "Folders can't be sent" |
| Share received (Android) | `share_target` launch | App opens in the last room with the items in the tray | Send | — |
| Preparing | Large files being read | Send disabled until the card appears | Wait | `send.preparing` "Preparing" |
| Sent | Send accepted | Composer clears; card appears in the timeline; trace lights on the board | Compose the next | — (the card and board carry it) |
| Event host, live | Host, `live` | Same composer; Send labelled "Post" | Post | `event.host.post-button` "Post" |
| Event ended | `ended` | Composer replaced by a one-line ended box (events.md) | — | `event.host.ended` "Ended" |
| Event reconnecting | `reconnecting` | Post disabled | Draft | `send.reason.reconnecting` "Reconnecting" |
| Event file over plan | > plan's file limit | As over limit, with the plan's number | Remove | `event.host.refused-too-big` "TOO BIG · {max}" |

If `empty`, `not-connected`, `no-peers` or `too-big` still comes back after Send (a race), it shows in the status line (`send.not-connected` "Not connected", `send.no-peers` "No one else here", `send.too-big` "Too big", `send.failed` "Failed") and the draft is kept.

## Behaviour

1. **Paste anywhere (#39).** A document-level `paste` (when focus isn't in another field) puts the clipboard into the composer and focuses the field. Text goes at the caret; files go to the tray. No clipboard permission needed.
2. **Drop anywhere (#39).** Dropping on the window adds to the tray with the current recipient. Dropping on a package on the board (shell.md) adds the files and **sends at once to that device only**. Dropped text goes into the field.
3. **Detection** runs on paste, drop, share and pick, never on typing (the type never flips under the user's fingers).

   | Content | Result |
   |---|---|
   | Files, all `image/*` | Images in the tray |
   | Other or mixed files | Files in the tray |
   | One URL or bare domain that `linkUrl` accepts | Text, chip "Link" |
   | Prose with links, emails, phone numbers | Text |
   | `text/html` with allowed elements beyond paragraphs | Formatted |
   | Plain text with ≥ 2 Markdown block markers | Text + "Format?" |
   | Code | Code by score |

   **Code score** (tune against fixtures **(open)**): *deterministic high*: valid JSON object/array, shebang, `diff --git` / `@@` hunks, a stack trace. *High*: ≥ 2 lines and two of: consistent indentation on 30 % of lines; a line ending `{`, `;`, `:` followed by an indented line; keywords at line starts; bracket density > 3 per 100 characters. *Medium*: a 200+ character unbroken line with code punctuation, or one high signal. *Low*: everything else, including `intl-*` and `plain-address`. High → Code; medium → Text + "Code?"; low → Text.
4. **Type chip overrides.** Cycling the chip always wins; detection stops for that draft until it's cleared. Switching keeps the same characters (Formatted → Text keeps the Markdown source).
5. **Language.** Bundled detector limited to bundled grammars (#40). Long-press or right-click the chip (or the chip's ▾ on pointer) opens a searchable menu, most likely first, "Plain text" at the top. A hand-picked language is kept for the session.
6. **Formatted text (Q7, #40).** Sent as Markdown. Markdown shortcuts format as typed; keyboard shortcuts on pointer devices; a square-button toolbar above the keyboard (compact) or above the field (expanded) when the type is Formatted.

   | Element | Keyboard | Typed |
   |---|---|---|
   | Heading 1–3 | ⌘/Ctrl+Alt+1…3 | `# ` … `### ` |
   | Bold / Italic / Strike | ⌘/Ctrl+B / I / Shift+X | `**x**`, `*x*`, `~~x~~` |
   | Inline code / Code block | ⌘/Ctrl+E / Alt+C | `` `x` ``, ```` ``` ```` |
   | Bulleted / Numbered list (3 levels) | ⌘/Ctrl+Shift+8 / 7 | `- `, `1. ` |
   | Quote | ⌘/Ctrl+Shift+9 | `> ` |
   | Link (http/https via `linkUrl`) | ⌘/Ctrl+K in the field | `[text](url)` |

   Not in the subset (stays literal): raw HTML, images, tables **(open)**, task lists, footnotes, rules, colours. The receiver renders the same subset as an allow-listed node tree ([previews](previews.md)). **(open)** Editor: minimal structured editor vs textarea + preview.
7. **Code editing.** `--pd-font-code`, ≥ 16 px on iOS. `autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" translate="no"`; never change a character. Tab inserts a tab (or the detected indent unit); Shift+Tab outdents; **Esc then Tab** (or Ctrl+M) leaves the field. Line numbers from 2 lines; wrap off by default. Highlighting lazy, off over 50 KB. Hidden characters revealed, never silently removed. **(open)** iOS Smart Punctuation in code fields.
8. **Tray.** Pick order. Tile: thumbnail (`<img>` with a blob URL, SVG included) or `fileIcon` by last extension + EXT label, size via `formatBytes`, ✕. Over-limit tiles are marked and not sent. Removing frees the preview URL. Long-press/right-click: Remove, Send only this **(open)**.
9. **Size meter.** Hidden under 10 KB. 20 cells for 0–200 KB, lit = floor(bytes / 200 KB × 20). "Send as file" turns the draft into `paste.txt` (or `.json`, or the language's extension). **(open)** chunk large text natively instead.
10. **Picking.** iOS: + opens the system picker directly (`<input type="file" multiple>`, no `accept`). Android: menu with Photo (`image/*,video/*`), Camera (`capture="environment"`), File. Pointer devices: file dialog (`showOpenFilePicker` where available). A Paste chip appears inside the empty field on touch devices.
11. **Recipient.** Not shown in the composer (the board's chip says "→ ALL" / "→ {DEVICE}"). In the rail layout and in events there is nothing extra either.
12. **Send.** ⌘/Ctrl+Enter or the button (tooltip `send.button` "Send (⌘↵)" / "Send (Ctrl+Enter)"). With both attachments and text: attachments first, then the text, grouped as one send **(open: grouping, timeline.md)**. The composer clears at once and keeps focus; on compact, a sheet at full drops to mid. The composer never says "Sent".
13. **Keyboard.** Enter adds a line **(open: "Enter sends" setting)**. ⌘/Ctrl+K focuses. ⌘/Ctrl+Shift+V pastes plain. Esc closes a menu; else blurs (in Code, first ends Tab-inserts-tab).
14. **Drafts (#31).** One per room: text, type, language, tray. Kept across type changes and reconnects; text also in `sessionStorage` **(open)**. Leaving with a draft asks once: `send.leave-draft` "Discard draft and leave?" + `room.leave` "Leave" / `app.stay` "Stay" (files in flight take precedence, shell.md).
15. **Keyboard and safe areas (phones).** `interactive-widget=resizes-content`; on iOS follow `visualViewport` to keep the bar on the keyboard. Keyboard hidden: pad `env(safe-area-inset-bottom)`; shown: no inset. The formatting toolbar rides on the keyboard and scrolls sideways.

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Place | Pinned under the timeline sheet, full width | Bottom of the timeline column |
| Formatting toolbar | Above the keyboard | Above the field |
| Many-tiles grid, language list | Sheet | Popover / dialog |

| Aspect | Touch | Pointer |
|---|---|---|
| Sizes | Buttons 44 px | 36 px controls, 32 px minimum targets |
| Attach | iOS: system picker in one tap. Android: menu with Camera | File dialog; drop; paste files |
| Paste | Paste chip in the empty field | ⌘/Ctrl+V anywhere |
| Share in | Android `share_target` (installed) | `file_handlers` (installed Chromium) |
| Haptics | Android only, none here | — |

## Motion

| Trigger | What moves | Token | Reduced motion |
|---|---|---|---|
| Field grows | Nothing animates (instant, like a native field) | — | — |
| Tray appears (M6) | Tray opacity + `translateY(8px)`; list above shifts with FLIP | `--pd-motion-medium` `ease-enter` | Fade 150 ms |
| Tile added / removed (M19) | Opacity; neighbours jump | `--pd-motion-short` | Same |
| Attach menu (M15) | Opacity + `translateY(4px)` | `--pd-motion-short` | Fade |
| Send (M7) | Composer clears at once; the card enters in the timeline; the board's trace starts lighting step by step | Card: `--pd-motion-medium`; trace: `--pd-motion-step` | Card fades 150 ms; trace steps still change |
| Send enabled | Fill swaps | Instant | Same |

No springs, no shake, nothing in the composer loops.

## Accessibility

- `<form aria-label="Send">` (events: "Post"). Field `aria-label` "Paste or type", `aria-describedby` → status line, size meter, type chip.
- Type chip: a button "Type: {type}. Change". Suggestion chips ("Code?", "Format?") are buttons named "Send as code" / "Show formatted".
- Send's accessible name includes count and recipient: "Send 3 files to everyone", "Send to Teal Mac". Disabled: `aria-disabled="true"`, stays focusable, name ends with the reason ("Send, no one else here").
- Detection changes announced once, politely ("Code, TypeScript").
- Code field: `aria-multiline="true"`; Tab behaviour and the Esc-then-Tab escape in its description; line numbers `aria-hidden`.
- Formatting toolbar: `role="toolbar"`, roving tabindex, `aria-pressed`.
- Tray: a list; tile names "{name}, {size}" plus "too big, won't be sent". Focus moves to the next tile after a removal, or to + when empty.
- Size meter: `role="meter"` with `aria-valuenow` bytes, `aria-valuemax` 200 KB, `aria-valuetext` "{size} of {max}".
- Warnings carry an icon and a word, never colour alone.

## Acceptance checks

- A document-level paste with nothing focused fills `data-test="composer-field"` and focuses it.
- Fixtures give the expected type: `code-ts` → Code/TypeScript, `code-json` → Code/JSON, `code-diff` → Code/Diff, `code-stacktrace` → Code, `code-minified` → `data-test="suggest-code"`, `link-long` / `link-bare` → chip "Link", `link-mixed`, `plain-address`, `intl-rtl`, `intl-cjk`, `hostile-html` → Text, `markdown-notes` → `data-test="suggest-formatted"`.
- Typing code-like text never changes the type; after a chip choice, pasting more doesn't either.
- Cycling Text → Code → Formatted and back keeps the exact characters and the tray.
- `code-shell` and `code-python-tabs` round-trip byte for byte; Tab inserts `\t`; Esc then Tab leaves.
- Formatted: shortcuts produce the Markdown above; `<script>`, `![x](y)` and a table stay literal; no `javascript:` link.
- `size-over-limit.bin` shows `data-test="tray-too-big"` and isn't counted; `size-at-limit.bin` is accepted; limits read "100 MB".
- `large-json` shows `data-test="send-as-file"` and the meter has 20 lit cells.
- At 120 KB the meter shows 12 lit cells (floor), never rounded up.
- `many/` shows 7 tiles and "+33"; Remove all frees every preview URL.
- No peers: Send is `aria-disabled`, `data-test="send-reason"` reads "No one else here" (no longer sentence). Peers connecting: Send enabled.
- Picked device left: Send `aria-disabled` with "{device} left"; `data-test="send-to-everyone-instead"` fixes it in one tap.
- Send clears the composer and a card with the same id appears in the timeline.
- ⌘/Ctrl+Enter sends; Esc blurs without losing the draft.
- The field, buttons, chips and tiles all have `border-radius: 0`.
- With the iOS keyboard open, the bar's bottom equals the visual viewport's bottom; closed, it clears `safe-area-inset-bottom`.
- Reduced motion: no transform animations on tray, send or tiles.
