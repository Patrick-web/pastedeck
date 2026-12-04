# Composer

**Workflows:** W1, W3, W4 (and W6 for the recipient, W9 for refusals before sending) **Issues:** #39 paste/drop anywhere and type from content, #40 code language and formatted text, #33 send to one device, #28 size limit, #31 lost drafts and clipboard alerts, #32 per-device results (shown by [transfer](transfer.md))

## Job

Get whatever the user has (typed text, a paste, a dropped file, a photo) ready to send in as few steps as possible, with the right type already chosen, and send it to everyone or to one device. Once sent, the paste leaves the composer and becomes a card in the timeline; everything after that is [transfer](transfer.md).

## Anatomy

**Compact (collapsed bar)**, always visible at the bottom on phones (`primaryAction`):

```
┌──────────────────────────────────────────────┐
│ ⓘ Connecting to MacBook…                     │ ← reason line (only when Send can't act)
├──────────────────────────────────────────────┤
│ [+]  [ Paste or type…            ] [To ▾] [➤]│
└──────────────────────────────────────────────┘
  │        │                          │      └ Send button
  │        └ field (grows to 5 lines, then expands)
  │                                   └ recipient chip (avatar stack or one avatar)
  └ attach button
  safe-area-inset-bottom below
```

**Expanded** (tap the field's expand handle, paste more than 5 lines, attach anything, or pick a type). On phones it fills the space above the keyboard; on desktop it grows upward over the timeline, up to 60 % of the window.

```
┌──────────────────────────────────────────────┐
│ To: [● Everyone ▾]                    [⤡]    │ ← recipient chip, collapse button
│ [ Text | Formatted | Code | Files ]          │ ← typePicker (fallback, see Behaviour 4)
│ ┌ suggestion ───────────────────────────────┐│
│ │ Looks like code · [Send as code] [×]      ││ ← intent suggestion (medium confidence)
│ └───────────────────────────────────────────┘│
│ ┌ editor ───────────────────────────────────┐│
│ │  1 │ export function linkUrl(text) {      ││  code: gutter + monospace
│ │  2 │ ⇥ const url = text.trim();           ││
│ │    │                                      ││
│ └───────────────────────────────────────────┘│
│ [TypeScript ▾]  wrap ☐   12 lines · 1.2 KB   │ ← language chip, wrap toggle, size meter
│ ┌ tray ─────────────────────────────────────┐│
│ │ [img] [img] [pdf] [⚠ zip]  +36 more       ││ ← attachments tray
│ └───────────────────────────────────────────┘│
│ [+]                     3 files · 4.1 MB  [Send]│
└──────────────────────────────────────────────┘
```

**Formatting toolbar** (type *Formatted*): on phones it sits directly above the soft keyboard; on desktop it sits above the editor.

```
[ B ][ I ][ S̶ ][ ‹› ][ 🔗 ][ H ][ • ][ 1. ][ ❝ ][ {} ]
 bold ital strike code link head list numbered quote code block
```

**Drop overlay** (desktop and tablets with a pointer), over the whole window while dragging:

```
┌───────────────────────────────────────────────┐
│ sidebar devices light up as targets           │
│            Drop to send to everyone           │
│            (or onto a device to send only     │
│             to it)                            │
└───────────────────────────────────────────────┘
```

Parts: reason line, attach button (`send.add`), Paste chip (`send.paste`), field/editor, expand handle (`app.expand` / `app.collapse`), recipient chip (`send.recipient-label`), Send button (`send.button`), typePicker (`send.type-text`, `send.type-formatted`, `send.type-code`, `send.type-files`), suggestion banner, language chip (`send.language`), wrap toggle, size meter, formatting toolbar, attachments tray (tile: thumbnail or icon, name, size, note, remove), drop overlay.

## Content and data

| Value | Source today | Change needed |
|---|---|---|
| Text body | `TextUploader`/`CodeUploader` `pasteText`, lost on tab switch (inventory §2.3 "selection lost on tab switch") | One draft object in the composer, kept across type changes and collapse (#31) |
| Type | `activePasteBox` tab (`UploadContainer.vue`) | Suggested from content (#39); `typePicker` overrides |
| Paste type sent | `text` / `code` / `image` / `file` (`src/pastes/types.ts`) | Links are sent as `text`; the receiver detects links. Formatted text is `text` with `format: "markdown"`; code gets an optional `language` (#40) |
| Attachments | `createSelection` in `src/pastes/selection.ts`, total-based `skipped` | Per-file limit and round units (#28, **(open)** until decided) |
| Size limit | `MAX_SEND_BYTES` = 10⁸ bytes, shown as "95.37 MB" (inventory §4) | Show as "100 MB" (SI units, #28) |
| Text limit | 200 KB as one JSON message (`MAX_CONTROL_BYTES`, `src/transfer/protocol.ts`) | Shown in the size meter before sending (Behaviour 9) |
| Recipients | Everyone with an open data channel (`mesh.send`) | Everyone or one device id (#33); device names and avatars from [presence](presence.md) |
| Room and link state | `RoomStatus` (`src/room/connection.ts`), `mesh.state.connected` | Same; drives Send's disabled reasons |

**Fixtures to check against** (`src/design/fixtures.ts`, `design-fixtures/`):
- Detection: `plain-short`, `plain-otp`, `plain-address` (must stay text), `link-long`, `link-bare` (link), `link-mixed`, `link-email-phone` (text with links, not "link"), `code-ts`, `code-python-tabs`, `code-stacktrace`, `code-json`, `code-shell`, `code-diff`, `code-minified` (code, each with its language), `markdown-notes`, `markdown-table` (formatted suggestion), `intl-*` (must stay text), `hostile-html` (stays plain text; never formatted), `hostile-bidi` (code, characters revealed).
- Size: `large-json` (1.5 MB, over the text limit), `large-log` (20,000 lines).
- Tray: `image-photo-landscape.png`, `image-screenshot-tall.png`, `image-panorama.png`, `image-tiny.png`, `image-transparent.png`, `image-photo.heic`, `image-with-script.svg`, `no-extension`, `empty.txt`, `invoice.pdf.exe`, `ملف عربي.txt`, `🎉 party plan 🎉.txt`, the 250-character name, `size-at-limit.bin`, `size-over-limit.bin`, `many/` (40 files).

## States

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Empty, idle | Room open, nothing drafted | Bar with placeholder; Send disabled (no reason line: the empty field is the reason) | Type, paste, attach, drop | `send.placeholder`: "Paste or type…" (touch); "Paste, type or drop files…" (pointer) |
| Room connecting | `RoomStatus` `connecting` (inventory §2.1) | Composer usable; reason line; Send disabled | Draft; Leave | `send.reason.connecting`: "Joining the room… You can write now and send when it's ready." |
| Room reconnecting | `reconnecting` (inventory §2.1) | Reason line; Send disabled; draft kept | Draft | `send.reason.reconnecting`: "Reconnecting to the room. Your draft is safe." |
| Room full | `full` (inventory §2.1) | Composer hidden (#31, gap 21); [shell](shell.md) shows the full-room screen | — | — |
| Alone in the room | Connected, no peers (inventory §2.1 "connected, alone") | The timeline is the pairing view; composer usable, Send disabled with reason | Draft; show QR | `send.reason.alone`: "No other device here yet. Open this room on another device to send." |
| Devices present, none reachable yet | Peers listed, no data channel open (inventory §2.2 "connecting") | Send **enabled**; reason line | Send: the paste waits as a card (transfer `queued`) | `send.reason.linking`: "{count, plural, one {Connecting to {device}…} other {Connecting to # devices…}}" |
| Chosen device not reachable | Recipient is one device whose link isn't open | Send enabled; reason line | Send (waits), or change recipient | `send.reason.linking-one`: "Connecting to {device}. It'll send as soon as it's connected." |
| Chosen device left | Recipient left the room (inventory §2.2 "peer left") | The chip keeps the device, crossed out; Send **disabled** with the reason and a one-tap button. Never widened to everyone silently: something meant for one device mustn't reach the room on a quick ⌘V ⌘↩ (same rule as [presence](presence.md#recipient)) | Tap "Send to everyone instead", pick another device, or wait for it to come back (#35) | `send.recipient-gone`: "{device} left. Send to everyone instead?" Button `send.recipient-use-everyone`: "Send to everyone instead" |
| Typing text | Text in the field | Field grows to 5 lines, then expands | Send; switch type | — |
| Text detected as link | Whole draft is one URL or bare domain (Behaviour 3) | Link chip under the field: domain and middle-truncated URL; type stays Text | Send | `send.detected.link`: "Link to {domain}" |
| Detected as code (high) | Behaviour 3 | Type switches to Code; language chip shows the guess; brief "Detected" label | Send; change language; switch back | `send.detected.code`: "Detected {language} code" |
| Detected as code (medium) | Behaviour 3 | Stays Text; suggestion banner | Accept or dismiss | `send.suggest.code`: "Looks like code. Send as code?" / buttons "Send as code", "Keep as text" |
| Language unsure | Code type, detector below threshold | Chip says "Plain text" | Pick a language | `send.language.unknown`: "Plain text" |
| Formatted text pasted | Clipboard has `text/html` from a rich app (Behaviour 3) | Type Formatted; formatting shown; a one-time note | Undo to plain text | `send.detected.formatted`: "Kept the formatting. Paste as plain text: {shortcut}" with button "Use plain text" |
| Markdown suggested | Plain text with 2 or more markdown block markers | Suggestion banner | Accept or dismiss | `send.suggest.formatted`: "This looks like Markdown. Show it formatted?" / "Format it", "Keep as text" |
| Unsupported markup | Raw HTML, `![image](…)`, tables in Formatted text (Behaviour 6) | Shown as literal text in the editor, with a footnote | — | `send.formatted.literal`: "HTML, images and tables are sent as plain text." |
| Code: hidden characters | Bidi controls or zero-width characters in code (`hostile-bidi`) | Characters shown as markers in the `warning` colour (same rendering as [previews](previews.md)); note under the editor | Remove them; send anyway | `send.code.hidden`: "This code has {count} hidden characters that can change how it reads. They're marked." |
| Code: too long to highlight | Draft over the viewer's thresholds (100 KB, 5,000 lines or a 5,000-character line, [previews](previews.md#code)) | Plain monospace, no colours; note | Send | `send.code.no-highlight`: "Too long to colour here. It's sent exactly as it is." |
| Text near limit | Draft over 150 KB (75 % of 200 KB) | Size meter turns `warning` with icon | Keep typing; trim | `send.size.near`: "{size} of {max}" |
| Text over limit | Draft over 200 KB as one message (inventory §2.3 "too-big"; fixture `large-json`) | Send replaced by "Send as file"; meter `danger` | Send as a `.txt`/`.json` file (transfer shows progress) or trim | `send.size.text-over`: "Too long for one paste: {size} of {max}. Send it as a file instead?" / button "Send as file" |
| Attachments, all fine | Files picked, dropped or pasted | Tray; footer "3 files · 4.1 MB" and the limit; Send "Send 3" | Remove; add more; send | `send.tray.summary`: "{count, plural, one {# file} other {# files}} · {size}"; `send.limit`: "Up to {max} per file"; tile remove `send.remove-item` |
| Attachment over limit | File over 100 MB (#28; `size-over-limit.bin`) | Tile faded with `danger` outline and note; not counted in Send | Remove it | `send.tray.too-big`: "Too big: {max} per file. This one is {size}." Footer `send.over-limit`: "{count, plural, one {# file is} other {# files are}} over {max} and won't be sent." |
| All attachments over limit | Every tile over limit | Send disabled with reason | Remove | `send.reason.all-too-big`: "Nothing here can be sent: each file must be {max} or less." |
| HEIC attachment | `image/heic` or `.heic` (`image-photo.heic`) | Tile note (info, not a warning) | Keep; convert **(open)** | `send.tray.heic`: "HEIC photo: it may not preview on Windows or Android, but it can still be saved." |
| SVG attachment | `image/svg+xml` (`image-with-script.svg`) | Thumbnail through `<img>` only, like any image | — | — |
| Empty file | 0 bytes (`empty.txt`) | Tile note | Keep or remove | `send.tray.empty`: "Empty file (0 bytes)" |
| Double extension | Name ends in an executable or mismatched extension (`invoice.pdf.exe`) | Name truncated in the middle so the real extension shows; the icon follows the **last** extension | — | — |
| Many attachments | More than 8 tiles (`many/`) | Tray shows 7 tiles and a "+33" tile; tapping it opens the full list as a grid (`overlay`) | Remove any; Clear all | `send.tray.more`: "+{count} more"; `send.tray.clear`: "Remove all" |
| Picking (iOS) | Tap + | System picker opens straight away (Photo Library, Take Photo, Choose File) | — | — |
| Picker cancelled | User closes the picker without choosing | Nothing changes | — | — |
| Clipboard read denied | "Paste" chip, `readText`/`read` rejects (inventory §2.9, #31) | Inline note under the field; no `alert` | Paste with the keyboard or long-press | `app.clipboard-read-denied`: "Paste Deck can't read your clipboard. Paste with {shortcut}, or touch and hold the field and choose Paste." |
| Clipboard empty | Read succeeds with nothing usable | Inline note | — | `app.clipboard-empty`: "Your clipboard is empty." |
| Paste with nothing usable | `paste` event with no text and no files | Nothing changes | — | — |
| Drag over window | `dragenter` with files (#39) | Drop overlay; devices become targets | Drop on the window or a device | `send.drop.everyone`: "Drop to send to everyone"; `send.drop.device`: "Drop to send to {device}" |
| Drag over a device that can't receive | Device link not open | Device target dimmed; label | Drop elsewhere | `send.drop.unreachable`: "{device} isn't connected yet" |
| Drop of a folder | Directory entry in the drop | Ignored with a note **(open: zip it?)** | — | `send.drop.folder`: "Folders can't be sent. Drop the files inside it." |
| Share received (Android) | `share_target` launch (`shareIn`) | App opens in the last room (or the Rejoin screen) with the shared items in an expanded composer | Pick recipient; send | `send.shared`: "Shared from another app" |
| Draft kept | Type switched, composer collapsed, room reconnected | Same content after the change | — | — |
| Preparing | Send pressed with large attachments; files being read into memory (`buildFilePaste`) | Send shows a small spinner, disabled, at most until the first card appears | Wait | `send.preparing`: "Preparing…" |
| Handed to the timeline | Send accepted | Composer clears and collapses; the new card appears in the timeline (see transfer) | Compose the next | (none here; the card carries the status) |
| Event host, can post | Event `live`, host (inventory §2.7) | Same composer; no recipient chip (posts go to everyone) | Post | `event.host.post-button`: "Post" |
| Event host, can't post | Event `ended` / `reconnecting` (inventory §2.7, gap 21) | `ended`: composer hidden. `reconnecting`: Send disabled with reason | — | `event.host.compose-disabled-reconnecting`: "Reconnecting to your event. Your draft is safe." |
| Event: file over plan limit | File over the plan's `maxFileSize` (or `maxLiveFileSize` in live mode) (inventory §2.3 "too-big", event) | Same as "attachment over limit", with the plan's number | Remove | `event.host.refused-too-big`: "Too big: events take files up to {max}." / live: `event.host.refused-live-too-big` |
| Offline | Browser `offline` (#37) | Reason line, Send disabled | Draft | `send.reason.offline`: "You're offline. Your draft is safe; send when you're back online." |
| Reduced motion | `prefers-reduced-motion` | Expand/collapse and type switch fade instead of moving | Same | — |

The results `empty`, `not-connected`, `no-peers` and `too-big` (inventory §2.3) no longer appear *after* pressing Send: the composer prevents them up front with the disabled reasons above. If one still comes back (a race), it is shown in the reason line as `send.empty`, `send.not-connected`, `send.no-peers`, `send.too-big` (text: `send.size.text-over`), `send.full` or `send.failed`, and the draft is kept.

## Behaviour

1. **Paste anywhere (#39).** A document-level `paste` handler runs when focus isn't in another text field (search, rename). It puts the clipboard into the composer, expands it and focuses the editor. Text replaces an empty draft or is inserted at the caret; files go to the tray. ⌘/Ctrl+V with focus on a timeline card or nowhere does the same. No clipboard permission is needed (PR §7).
2. **Drop anywhere (#39).** Dragging files over the window shows the drop overlay. Dropping on the window adds the files to the tray **and** opens the composer with the current recipient. Dropping onto a device (sidebar in the expanded layout, presence row elsewhere) adds them and sets the recipient to that device, then sends at once (analogues A5: drop on a person is the desktop signature). Dropped text (from another app) goes into the editor. Esc or leaving the window cancels the overlay.
3. **Intent detection.** Runs on paste, drop, share and pick. **Not** on typing: what the user types stays Text unless they switch it, so the type never flips under their fingers.

   | Content | Result | Confidence rule |
   |---|---|---|
   | Files, all `image/*` (including SVG and HEIC) | Images in the tray | MIME type: always |
   | Files, any other or mixed | Files in the tray | Always |
   | One URL or bare domain, nothing else (after trim), that `linkUrl` accepts | Text with a link chip | Always (deterministic) |
   | Text with links inside prose, emails, phone numbers | Text | Links are found by the receiver |
   | Clipboard `text/html` from a rich app, with headings, lists, emphasis or links | Formatted (converted to the subset, Behaviour 6) | When the HTML has at least one allowed element beyond plain paragraphs; otherwise Text |
   | Plain text with 2 or more Markdown block markers (`# `, `- `, `1. `, `> `, a fence) | Text, with a "Format it" suggestion | Medium only; never automatic |
   | Code | Code with a language | Score, below |

   **Code score** (lines and signals; thresholds tuned against the fixtures in Phase 2 **(open)**):
   - *Deterministic, high:* valid JSON object or array; starts with a shebang; `diff --git` or `@@ -n,n +n,n @@` lines; a stack trace (two or more lines like `at fn (file:line:col)` or `File "…", line n`).
   - *High:* 2 or more lines **and** at least two of: consistent leading indentation on 30 % of lines; a line ending in `{`, `;`, `:` followed by an indented line; language keywords at line starts (`function`, `const`, `def`, `import`, `class`, `return`, `fn`, `package`…); balanced brackets with a density over 3 per 100 characters.
   - *Medium:* one long line with no spaces for 200+ characters and code-like punctuation (`code-minified`), or exactly one of the high signals.
   - *Low:* anything else, including everything in `intl-*`, `plain-address` and prose.

   High → type becomes Code. Medium → Text plus a suggestion. Low → Text.
4. **Overrides (`typePicker`).** The type control in the expanded composer is always available and always wins: once the user picks a type for a draft, detection stops for that draft until it's cleared. Types: *Text*, *Formatted*, *Code*, *Files* (Files shows the tray and the pickers; it's where Images and Files tabs went, since the tray handles both). Switching between Text, Formatted and Code keeps the same characters (Formatted → Text keeps the Markdown source, Behaviour 6). Switching to Files keeps the text body; text and attachments can be drafted together (Behaviour 12).
5. **Language (Code).** The guess comes from a small bundled detector limited to the bundled grammars (#40). The chip opens a searchable list (`menu`), most likely first, then alphabetical, with "Plain text" at the top. A language picked by hand is kept for the next code paste in this session. Sent as the optional `language` field; the receiver still validates it (#40).
6. **Formatted text (Q7, #40).** Sent as Markdown with `format: "markdown"`. The editor shows the formatting live; Markdown syntax typed with a shortcut turns into formatting as it's typed.

   | Element | Toolbar | Keyboard | Markdown shortcut (typed) |
   |---|---|---|---|
   | Heading (levels 1–3 only; deeper becomes 3) | H (cycles 1→2→3→off) | ⌘/Ctrl+Alt+1…3 | `# `, `## `, `### ` at line start |
   | Bold | B | ⌘/Ctrl+B | `**text**` |
   | Italic | I | ⌘/Ctrl+I | `*text*` or `_text_` |
   | Strikethrough | S̶ | ⌘/Ctrl+Shift+X | `~~text~~` |
   | Inline code | ‹› | ⌘/Ctrl+E | `` `text` `` |
   | Code block (with optional language) | {} | ⌘/Ctrl+Alt+C | ```` ``` ```` + Enter |
   | Bulleted list (3 levels) | • | ⌘/Ctrl+Shift+8 | `- ` or `* ` at line start |
   | Numbered list (3 levels) | 1. | ⌘/Ctrl+Shift+7 | `1. ` at line start |
   | Quote | ❝ | ⌘/Ctrl+Shift+9 | `> ` at line start |
   | Link (http/https only, checked with `linkUrl`) | 🔗 opens a small link field | ⌘/Ctrl+K inside the editor | `[text](url)`; pasting a URL over selected text links it |

   **Not in the subset:** raw HTML (shown literally, never parsed), images `![…](…)` (literal text), tables (pipe text stays literal) **(open: `markdown-table` fixture; a table is the one common case we lose)**, task lists, footnotes, horizontal rules, underline, colours, font sizes. Pasted rich HTML is converted to the subset and everything else is dropped to plain text. Tab and Shift+Tab indent and outdent list items. Esc then Tab leaves the editor. The receiver renders the same subset as an allow-listed node tree ([previews](previews.md)); never peer HTML.

   **(open)** Editor build: a live-styled editor (for example a minimal ProseMirror/Tiptap schema with only these nodes) against a textarea with Markdown and a Preview toggle. The live editor matches Q7 better but costs bundle size; decide against the budget in [17-accessibility-performance](../17-accessibility-performance.md).
7. **Code editor.**
   - Monospace `type.code` with `font.mono`. On iOS `type.code` is 16 px ([12 §4](../12-tokens.md#4-type)), because Safari zooms the page into fields under 16 px.
   - `autocapitalize="off"`, `autocorrect="off"`, `autocomplete="off"`, `spellcheck="false"`, `translate="no"`. The app never changes a character: no smart quotes, dashes or trimming. Whether iOS's keyboard still applies Smart Punctuation in such a field is **(open)**, to test on device; if it does, the editor shows a note when it sees curly quotes typed (not pasted) in code.
   - **Tab** inserts a tab (or the draft's detected indent unit, shown as "Tabs" / "2 spaces" next to the language chip); with a multi-line selection it indents the lines; **Shift+Tab** outdents. **Esc then Tab** (or Ctrl+M to toggle) moves focus out, so keyboard users are never trapped; a hint shows on first focus on desktop.
   - Line numbers in a gutter once there are 2 or more lines. Wrap is **off** by default with horizontal scroll; the wrap toggle is remembered per device.
   - Highlighting is lazy (grammar loaded on first use) and runs off the main thread or in idle chunks; over 50 KB it's off (state table).
   - Hidden bidi and zero-width characters are revealed, never removed silently.
8. **Attachments tray.** Tiles keep pick order. Each tile: thumbnail (images, through `<img>` with a blob URL, including SVG) or the file-type icon (`fileIcon`, by last extension), name truncated in the middle so the extension stays, size with `formatBytes`, and a remove button. Tiles over the limit are marked before sending and aren't sent; Send counts only what will go ("Send 3", "3 files · 4.1 MB"). Removing a tile frees its preview URL (`selection.ts`). Long-press or right-click on a tile opens a `menu`: Remove, Send only this **(open)**.
9. **Size meter.** Hidden for short text. Appears at 10 KB as "12 KB" in `textSecondary`, turns `warning` at 150 KB and blocks at 200 KB with "Send as file", which turns the draft into a file attachment named `paste.txt` (or `paste.json`, `paste.{ext}` from the language) and sends it as a normal file with progress. **(open)**: whether large text should instead be chunked natively (fixture finding 1); this spec works either way.
10. **Picking (`shareIn`).**

    | Skin | Attach button (+) | Also |
    |---|---|---|
    | ios | One tap opens the system picker directly: `<input type="file" multiple>` with no `accept`, which offers Photo Library, Take Photo and Choose File. No in-app menu (iOS has no share target, so this is the main way in, PR §7) | Long-press the field for the system Paste |
    | android | `menu` with Photos and videos (`accept="image/*,video/*"`, Photo Picker), Camera (`capture="environment"`), Files (no `accept`) | Share into Paste Deck (`share_target`, installed only) |
    | desktop | Opens the file dialog (`showOpenFilePicker` where available, else `<input>`) | Drop anywhere; paste files; `file_handlers` when installed |

    A **Paste** chip shows inside an empty field on touch devices. It reads the clipboard (text, and images where `clipboard.read` allows); on iOS that costs a tap on the system "Paste" callout (PR §7), so the chip is a convenience, not the main path.
11. **Recipient chip (Q3, #33).** Default **Everyone**: an avatar stack of the reachable devices. Tapping opens a `menu` listing Everyone, then each device with its avatar, name and connection state from [presence](presence.md); devices whose link isn't open are listed but marked "Connecting…". Choosing a device shows its avatar and name in the chip ("To MacBook"). With exactly one other device the chip shows that device and doesn't open a menu. The choice lasts until changed or until the room is left. If that device leaves, the choice is **not** reset: Send is disabled with `send.recipient-gone` and a one-tap `send.recipient-use-everyone` (decision 3, same as [presence](presence.md#recipient)). Dropping onto a device sets it for that send only. In event mode there's no chip.
12. **Send.** ⌘/Ctrl+Enter or the button. Order when the draft has both: attachments first, then the text, as separate pastes grouped as one send in the timeline **(open: align grouping with [timeline](timeline.md))**. On send, the composer immediately clears, collapses and returns focus to the field; the paste appears in the timeline as an outgoing card whose state is described in [transfer](transfer.md). The composer never shows "Sent" itself.
13. **Keyboard.** ⌘/Ctrl+Enter sends. Enter adds a new line (pastes are often multi-line) **(open: offer "Enter sends" in settings for chat-style users)**. ⌘/Ctrl+K focuses the composer from anywhere. ⌘/Ctrl+Shift+V pastes as plain text. Esc: closes an open menu or suggestion; else collapses the expanded composer (draft kept); else blurs. In Code, Esc first ends "Tab inserts a tab" (Behaviour 7). Alt+↑/↓ moves through the type options when the picker has focus.
14. **Drafts (#31).** One draft per room: text body, type, language, recipient and tray. Kept across type switches, collapse, the overlay closing, and room reconnects. Text (not files) is also kept in `sessionStorage` so a reload doesn't lose it **(open)**. Cleared only when sent or when the user clears it. Leaving the room with a non-empty draft asks once with `confirm`: `send.leave-draft`: "Leave the room? Your unsent draft will be lost." / `room.leave`, `app.stay`. Only one confirmation per Leave; files in flight take precedence ([shell](shell.md#shell-level-states)).
15. **Soft keyboard and safe areas (phones).**
    - Viewport meta `interactive-widget=resizes-content` (Chrome on Android) and `viewport-fit=cover`. On iOS, follow `visualViewport` resize and scroll events to keep the bar pinned directly above the keyboard, without the page jumping.
    - With the keyboard hidden, the bar pads `env(safe-area-inset-bottom)`; with it shown, no inset (the keyboard covers the home indicator).
    - The expanded composer's height is the visual viewport minus the compact room header; the editor scrolls inside it (`overscroll-behavior: contain`). The timeline stays pinned to its newest item while the keyboard opens.
    - The formatting toolbar rides on top of the keyboard and scrolls sideways if it doesn't fit; it never covers the field's caret line.
    - Landscape phones: the composer collapses to one line plus Send while the keyboard is up.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Bar | Floating bar on `surfaceRaised` with a light blur, field radius `radius.field`, Send as a filled circle | Tonal `surface` bar; field fully round; Send as a filled icon button; extended FAB "Send" when the bar is collapsed by scrolling (`primaryAction`) | Composer docked under the timeline, always expanded to at least 3 lines; Send as a default push button with "⌘↩"/"Ctrl+Enter" hint | Bar as a "hand of cards" tray; Send as the hue-filled button ([15-visualisation](../15-visualisation.md)) |
| `typePicker` | Segmented control | Connected button group | Segmented (`mac`), SelectorBar (`windows`) | Segmented in Signature tokens |
| Attach (+) | Opens the system picker in one tap | `menu`: Photos and videos, Camera, Files | File dialog | Follows the device family |
| Recipient menu, language menu | Pull-down menu | Menu | Menu / context menu | Follows the device family |
| Formatting toolbar | Above the keyboard (input accessory style) | Above the keyboard, Material floating toolbar | Above the editor, with shortcut tooltips | Follows the device family |
| Refusals and notes | Inline reason line (`status`) | Inline reason line; snackbar only for a race refusal after Send | Inline, plus footer status (`mac`) / InfoBar (`windows`) for refusals | Inline |
| Drop overlay | iPad with pointer only | Not used | Full-window overlay; sidebar devices as targets | Overlay; seats around the table as targets |
| Density | `size.target` 44 | 48 | 28/32, 44 with a coarse pointer | 44 |

## Motion

All tokens are per skin ([12-tokens §7](../12-tokens.md#7-motion)); the moments are named in [13-motion](../13-motion.md).

| Trigger | What moves | Token | Reduced motion |
|---|---|---|---|
| Expand / collapse (M6) | Layout changes once; the move is a FLIP `transform`, never a `height` animation (13 §9 P2); timeline stays pinned | `motion.spring` (interruptible, follows a drag on the handle) | Cross-fade, 150 ms |
| Type detected or switched | Language chip / suggestion banner appear; editor background changes to `surfaceSunken` for code | `motion.short`, `easeEnter` | Instant, no movement |
| Tile added | Tile scales from 0.9 and fades in from where it came from (picker or drop point) | `motion.medium`, `easeEnter` | Fade, `motion.short` |
| Tile removed | Tile fades and the row closes the gap | `motion.short`, `easeExit` then `easeStandard` | Fade only |
| Drop overlay | Fade in; target devices lift | `motion.short` | Fade only |
| Send enabled (a device connects) | Button fills with accent | `motion.short`, `easeStandard` | Colour change only |
| Send | Draft lifts off into the timeline as the new card: the "send" moment ([13-motion](../13-motion.md); Signature: the card is dealt toward a seat, [15-visualisation](../15-visualisation.md)) | `motion.spring` | Composer clears; the card fades in, `motion.short` |
| Reason line | Slides down above the bar | `motion.short`, `easeEnter` | Fade |

## Accessibility

- The bar is a `form` named `send.composer-label` ("Send"; events: "Post"). The field has a visible label for screen readers ("Paste or type", via `aria-label` when no visible label fits) and `aria-describedby` pointing at the reason line, the size meter and the detected type.
- The `typePicker` is a `radiogroup`; the recipient chip is a button with `aria-haspopup="menu"` and the name "Send to: Everyone" / "Send to: MacBook".
- Send's accessible name includes the count and recipient: "Send 3 files to everyone". When disabled, it stays focusable (`aria-disabled="true"`) so the reason can be read.
- Detection changes are announced politely once ("Detected TypeScript code. Change type with the type buttons."). Refusals in the reason line are polite too; they are not errors yet, since nothing was sent.
- Code editor: `role="textbox" aria-multiline="true"`, with the Tab behaviour explained in `aria-describedby` and the Esc-then-Tab escape. Line numbers are `aria-hidden`.
- Formatting toolbar: `role="toolbar"`, roving tabindex, buttons are toggles with `aria-pressed`; every action has a keyboard shortcut listed in its tooltip and accessible description.
- Tray: a `list`; each tile names its file, size and any note ("invoice.pdf.exe, 29 bytes"; "size-over-limit.bin, 100 MB, too big, won't be sent"). Remove buttons are named "Remove {file}". Focus moves to the next tile after a removal, or to the attach button when the tray empties.
- Drop: the drop overlay is not the only way; every drop has a picker equivalent.
- Targets meet `size.target`; toolbar buttons too, even when that makes the toolbar scroll.
- Warning and danger notes always carry an icon and words, never colour alone.

## Acceptance checks

- `data-test="composer-field"` receives a document-level paste when nothing else is focused; the composer expands and focuses.
- Pasting each fixture gives the expected type: `code-ts` → Code/TypeScript, `code-json` → Code/JSON, `code-diff` → Code/Diff, `code-stacktrace` → Code, `code-minified` → suggestion, `link-long` and `link-bare` → Text with `data-test="link-chip"`, `link-mixed`, `plain-address`, `intl-rtl`, `intl-cjk`, `hostile-html` → Text, `markdown-notes` → `data-test="suggest-formatted"`.
- Typing (not pasting) code-like text never changes the type.
- After a manual `typePicker` choice, pasting more into the same draft doesn't change the type.
- Switching Text → Code → Formatted → Files and back keeps the exact characters and the tray (#31).
- The code editor never changes a character: `code-shell` and `code-python-tabs` round-trip byte for byte from paste to the sent paste; Tab inserts `\t`; Esc then Tab moves focus out.
- Formatted text: each toolbar button and Markdown shortcut produces the Markdown in Behaviour 6; `<script>`, `![x](y)` and a table stay literal; a `javascript:` link is not created.
- `size-over-limit.bin` shows `data-test="tray-too-big"` and isn't counted in Send; `size-at-limit.bin` is accepted; the limit reads "100 MB".
- `large-json` shows `data-test="send-as-file"` and no "Send" until converted.
- `many/` shows 7 tiles and "+33 more"; Remove all frees every preview URL.
- With no peers, Send is `aria-disabled` and `data-test="send-reason"` says why; with peers connecting, Send is enabled.
- When the chosen device leaves, Send becomes `aria-disabled` with `send.recipient-gone`; the recipient is not reset; `data-test="send-to-everyone-instead"` sets it to Everyone in one tap and enables Send.
- On send, the composer clears and a card with the same id appears in the timeline.
- ⌘/Ctrl+Enter sends; Esc collapses without losing the draft.
- On an iOS-sized viewport with the keyboard open, the bar's bottom edge equals the visual viewport's bottom (Playwright with a resized visual viewport); with it closed, the bar clears `safe-area-inset-bottom`.
- Reduced motion: no transform animations on expand, send or tile add.
