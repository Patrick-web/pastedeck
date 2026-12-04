# Pairing

**Workflows:** W2 (first pairing), W1 (repeat: Rejoin), W7 (entry to hosting). **Issues:** #38 (room QR and scanning), #37 (remember the last room, Rejoin), #35 (stable identity, so the join names the same device every time).

## Job

Gets two devices into the same room in seconds: the device that has the room shows a QR code and four words; the other scans or types them. On repeat use, both tap Rejoin.

## Anatomy

**Start screen, compact** (no room in the link):

```
┌──────────────────────────────┐
│ PASTE DECK                   │ ① title (label face)
│ Send anything to any device. │ ② one-line promise
│ Nothing is stored.           │
│ ┌──────────────────────────┐ │
│ │ ↻ Rejoin                 │ │ ③ Rejoin row (only if a last room is known)
│ │ maple river tiger cloud  │ │    PListItem as="button", trailing ✕ = forget
│ │ 2 h ago               ✕  │ │
│ └──────────────────────────┘ │
│ [■ Create a room          ]  │ ④ primary (ink fill)
│ [ Scan ]  [ Type the words ] │ ⑤ secondary (outlined)
│ ──────────────────────────── │ strong rule
│ [ Host an event ]            │ ⑥ events.md owns what follows
│ Acceptable use               │ ⑦ link
└──────────────────────────────┘
```

Expanded: the same column, centred, max 480 px, on `bg`.

**Code entry** (sheet on compact, inline under the buttons on expanded):

```
┌──────────────────────────────┐
│ Room code                    │ label
│ [maple][river][tig|        ] │ ⑧ one field; finished words become square chips
│  tiger  tight  timber        │ ⑨ suggestions (a dense horizontal PList)
│ Unknown word: “tigr”         │ ⑩ error line (only when there is one)
│                    [■ Join ] │
└──────────────────────────────┘
```

**Pairing card** (`PPairing.vue`). On the board when alone it sits in a dashed socket labelled `J1 · EMPTY` under your chip ([15 §3](../15-visualisation.md#3-the-room-board)); from the Add a device button it opens in a sheet (compact) or dialog (expanded).

```
     ┌─────────────────┐
     │ YOU · Amber iPhone│        your chip (pin-1 square, label face)
     └─────────────────┘
 J1 · EMPTY
┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐  dashed socket, border-strong
  ┌────────┐ Add another device   ⑪ heading
  │ ▓ QR ▓ │ Scan, or type:       ⑫ one label
  │        │ maple river          ⑬ four words, label face, large
  └────────┘ tiger cloud
             Waiting…             ⑭ status
             [ Share link ] [ Copy words ]  ⑮
└ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘
```

- The QR sits on a square white well (`#ffffff` with black modules in every theme, quiet zone 4 modules, 1 px `border`), because scanners fail on inverted or tinted codes. No rounded frame.
- Words: `--pd-font-label`, lowercase, one word per line on compact widths under 360 px, two per line otherwise. Real text, selectable.
- Buttons are secondary (transparent, 1 px `border`). Share link is first on touch devices with `navigator.share`; Copy link replaces it elsewhere. Copy words copies the four words with spaces.

**Scanner** (full-height sheet on compact, dialog on expanded; only when a camera exists):

```
┌──────────────────────────────┐
│ Scan                       ✕ │
│ ┌──────────────────────────┐ │
│ │      camera preview      │ │ ⑯ preview with a square guide (corner marks, 0/90°)
│ └──────────────────────────┘ │
│ Point at the QR code         │ ⑰ status line
│ [ Type the words ]           │ ⑱ always-present fallback
└──────────────────────────────┘
```

**Prototype gap:** `PPairing` has no Copy link fallback and its buttons do nothing; the waiting dot pulses twice; make it static (M4: nothing moves while waiting).

## Content and data

| Value | Source |
|---|---|
| New room code | `newRoomCode()` (`shared/roomCode.ts`) |
| Typed code | `normalizeRoomCode` accepts any case, spaces or punctuation. Must also accept a pasted **link**: `#fragment` first (`roomFromHash`), then the text |
| Word suggestions | The filtered BIP-39 list (`WORDS`, 1,975 words), exported read-only. Four letters always pick exactly one word |
| Last room | `localStorage` `pd.lastRoom = { code, at }`, written on every `welcome` (#37). Never sent anywhere |
| Room link | `{origin}/#{code}`; the QR encodes exactly this |
| QR code | `qrcode` package (bundled), rendered locally to SVG, error correction M, `shape-rendering="crispEdges"` |
| Camera, decoder | `getUserMedia`; `BarcodeDetector` when present, else a bundled decoder loaded the first time the scanner opens |
| Who joined | `peer-joined` with name and stable id (#35) |
| Installed or not | `matchMedia("(display-mode: standalone)")`, `navigator.standalone` |
| Install prompt | `beforeinstallprompt` |

Check against: `mechanic hospital universe category` at 320 px; a pasted full link; `?utm…#code`; capitals, commas and double spaces; an event link in the code field; QR legibility in Phosphor and Amber (white well).

## States

### Start screen

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| First time | No code, no last room | ①②④⑤⑥⑦ | Create; Scan; Type; Host an event | `app.name` "Paste Deck"; `pairing.intro` "Send anything between two devices. Nothing is stored."; `pairing.create` "Create a room"; `pairing.scan` "Scan"; `pairing.type` "Type the words"; `event.host.create` "Host an event"; `app.acceptable-use` "Acceptable use" |
| Last room known | `pd.lastRoom` set (#37) | Rejoin row ③ above Create, styled primary (inverse on focus/hover) | Rejoin; Forget; anything else | `pairing.rejoin` "Rejoin"; `pairing.rejoin-when` "{code} · {relative}"; `pairing.forget` (SR) "Forget {code}" |
| Rejoining | Rejoin tapped | Straight to the room (shell: Connecting) | Leave | — |
| Last room empty | Rejoined and `welcome` has no peers | Board with the pairing card; heading changes | Wait; share | `pairing.rejoin-empty` "Rejoin on the other device" |
| Forgot | ✕ on the row | Row replaced by a one-line row with Undo for 10 s | Undo | `pairing.forgotten` "Forgot {code}" + `app.undo` "Undo" |
| Bad link | `#…` isn't a room or event | Error line above Create | Type; Create | `app.bad-room-link` "No room code in that link" |
| No camera | No video input | Scan hidden; Type is full width | Type | — |
| Offline | `navigator.onLine === false` | Create and Rejoin still work (they wait) | — | `app.offline` "Offline" |

### Code entry

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Empty | Opened | Label, field with placeholder | Type, paste | `pairing.code-label` "Room code"; `pairing.code-placeholder` "maple river tiger cloud" |
| Typing | Letters | Up to 3 suggestions | Pick; keep typing | — |
| Word unambiguous | 4 letters, or the only match; 3-letter words accepted when followed by a space | Ghost completion; space, dash, Tab or Enter makes a chip | Accept; Backspace reopens | — |
| Unknown word | ≥ 3 letters, no match | That word underlined in `danger`; closest word offered | Pick; edit | `pairing.code-unknown-word` "Unknown word: “{word}”" + suggestion button "{suggestion}" |
| Too few / too many | Join with ≠ 4 words | Error line; focus stays | Edit | `pairing.code-incomplete` / `pairing.code-too-many` "{count} of 4 words" |
| Pasted a room link | `{origin}/#code` | Four chips at once | Join | — |
| Pasted an event link | Event link | Offer to open it | Open the event | `pairing.event-link` "Event link" + `pairing.open-event` "Open event" |
| Valid | Four list words | Join enabled (always pressable, so errors show) | Join (Enter) | `pairing.join` "Join" |
| Joined an empty room | Valid words nobody is in | Board with the pairing card, heading changed | Leave and retype | `pairing.check-words` "Nobody here · check the words" |

### Pairing card

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Waiting, alone | `connected`, no peers | Card in the socket on the board | Share; Copy words; draft (Send disabled, composer.md) | `pairing.waiting-title` "Add another device"; `pairing.scan-or-type` "Scan, or type:"; `pairing.waiting` "Waiting…"; `pairing.share-link` "Share link"; `pairing.copy-words` "Copy words"; QR `pairing.qr-label` (SR) "QR code to join {code}" |
| Still connecting | Shell `connecting` | Card already shows QR and words (known before the socket opens) | Same | — |
| Enlarged | Tap the words | Full-screen overlay: QR as large as fits, words at large-title size, screen kept awake (Wake Lock) | Close (back) | — (no caption) |
| Shared | Share link | System share sheet | — | `pairing.share-text` "Join my Paste Deck room: {code}" + link |
| Copied | Copy words / Copy link | Button label swaps for 2 s | — | `app.copied` "Copied" |
| Copy failed | `clipboard.writeText` rejects | Words selected in a read-only field | Copy by hand | `app.copy-failed` "Couldn't copy" |
| Room full | 8 devices | Add a device button hidden; card replaced by one line | — | `peer.full` "Room full · {max} devices" |
| Not alone | First peer joins | Card leaves the board; the device's package appears (below); card stays reachable from Add a device | — | — |
| Offline | Shell `offline` | QR and words stay (local) | — | — |

### They've joined

| State | Trigger | What the user sees | Copy |
|---|---|---|---|
| On the device that waited | `peer-joined` while alone | The socket and card go; the board draws your chip and the new package D1 with its trace; the package blinks once (inverse, 2 steps, M1) | `pairing.joined` (SR, polite) "{device} joined" |
| On the device that joined | `welcome` with peers | The room opens with the board already drawn | `pairing.joined-other` (SR) "In with {device}" / "In with {device} and {count} others" |
| Link still connecting | Peer listed, channel not open | The package is dashed with CONNECTING and a dotted ratsnest line (15 §3) | — |

No heading toast: the board is the confirmation.

### Scanner

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Asking permission | First open | One line above the browser prompt | Allow | `pairing.camera-why` "Camera reads the code only. Nothing recorded." (privacy line, kept) |
| Loading decoder | Decoder chunk loading | Preview; status word | Type instead | `pairing.scan-loading` "Loading…" |
| Scanning | Camera on | Preview, guide | Point; Type | `pairing.scan-hint` "Point at the QR code" |
| Found a room / event | Valid link to this origin | Guide goes `success`; closes; joins or opens the event | — | — |
| Found something else | Other site or text | Status line; keeps scanning | — | `pairing.scan-not-room` "Not a Paste Deck code" |
| Denied | Permission denied | No preview; where to allow it | Type instead | `pairing.camera-denied` "Camera blocked · allow it in {settings}" |
| Camera failed | `NotReadableError`, `OverconstrainedError` | Message | Try again; Type | `pairing.camera-failed` "Camera didn't start" |

### Install guidance

| State | Trigger | What the user sees | Copy |
|---|---|---|---|
| iOS Safari, not installed | First send or arrival, not standalone, not dismissed | One row in the room menu; opens a dialog with three numbered steps | `pairing.install-hint` "Add to Home Screen"; `pairing.install-steps` "1. Share · 2. Add to Home Screen · 3. Open it from there"; `pairing.install-note` "Do it inside this room so it remembers it." |
| Android / desktop Chromium | `beforeinstallprompt` | "Install" in the room menu | `pairing.install` "Install Paste Deck" |
| Installed, nothing remembered | Standalone, no `pd.lastRoom` | Start screen with Scan first | — |

**(open)** Does an iOS Home Screen app added inside a room keep `#code` or use `start_url`? Verify on a device.

## Behaviour

1. A valid room code in the link skips the start screen (shell.md); an event link hands over to events.md.
2. With a last room, Rejoin is the first focusable control; Create a room becomes secondary (outlined). Rejoin never happens without a tap (framing §9 Q1).
3. Create a room makes a code, pushes `#code` and shows the board with the pairing card.
4. Scan shows only when a camera exists. On expanded layouts it's secondary.
5. Code field: `autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" enterkeyhint="go"`. Space, dash, comma, Tab or Enter after a valid word makes a chip; Backspace at an empty segment reopens the last chip. Suggestions are a listbox (arrows move, Enter/Tab pick). Paste runs `roomFromHash` on URL-like text, else `normalizeRoomCode`.
6. The pairing card is still: "Waiting…" is a word, and nothing pulses or loops (M4).
7. Both screens react to a join in the same moment: the waiting device on `peer-joined`, the joiner on `welcome`. Android: `vibrate(15)` if haptics are on.
8. Repeat use (W1): both devices remember the same room; open and tap Rejoin on both. The first sees `pairing.rejoin-empty`, the second triggers the join on both.

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Code entry | Sheet | Inline under the buttons |
| Pairing card from Add a device | Sheet | Dialog |
| Scanner | Full-height sheet | Dialog (only with a camera) |
| Share link vs Copy link | Share link when `navigator.share` exists | Copy link first |

| Aspect | Touch | Pointer |
|---|---|---|
| Targets | 44 px | 32 px; chips' remove is Backspace, not a tiny ✕ |
| Enlarged words | Swipe down or back closes | Esc closes |

## Motion

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Rejoin row forgotten (M19) | Opacity; neighbours jump into place | `--pd-motion-short` | Same |
| Waiting (M4) | Status dot: 2 blinks, then still | `steps(2)`, 2 times | None |
| They've joined (M3, M1) | Card leaves (opacity); package and trace drawn; package blinks inverse once | `--pd-motion-step` steps | Package appears; no blink |
| Scanner found | Guide colour to `success` | Instant | Same |
| Sheets and dialogs (M13, M14) | Owned by the overlay | — | Fade 150 ms |

No shake on a bad code (M17): the error line is the signal.

## Accessibility

- Start screen `<h1>` `app.name`. Rejoin's accessible name: "Rejoin {code}, last used {relative}".
- Code field: `<label>` "Room code"; chips are part of the field's value (read as "maple river tiger"). `role="combobox"` + `role="listbox"` with `aria-activedescendant`. Errors via `aria-describedby`, announced assertively.
- QR: `role="img"` named `pairing.qr-label`. The words are real text with spaces in the DOM; letter-spacing never so wide that screen readers spell them.
- Joins are announced politely (`pairing.joined`, `pairing.joined-other`).
- Scanner preview `aria-hidden`; status line polite; "Type the words" first after Close.
- Enlarged words: contrast ≥ 7:1 (primary ink on `bg` meets it in every theme).
- Targets at `--pd-size-target`.

## Acceptance checks

- With `pd.lastRoom` and no hash, `data-test="rejoin"` is the first button; nothing connects until it's pressed.
- Rejoin into an empty room shows `pairing.rejoin-empty`.
- `data-test="forget-last-room"` removes `pd.lastRoom`; `data-test="undo"` within 10 s restores it.
- `mapl` completes to `maple`; every 4-letter prefix of a list word completes to exactly one word.
- Pasting `https://…/?utm=x#maple-river-tiger-cloud` fills four chips; `MAPLE, River  tiger-cloud` joins `maple-river-tiger-cloud`.
- An unknown word shows `pairing.code-unknown-word` with a suggestion; three words show "3 of 4 words".
- An event link shows `data-test="open-event"`.
- `data-test="room-qr"` decodes to `{origin}/#{code}`; its well is `#ffffff` in every theme.
- `data-test="room-words"` contains exactly the four words, space-separated.
- The pairing card contains no text beyond: heading, "Scan, or type:", the words, "Waiting…", the two buttons.
- Copy failure selects the words in a read-only field; never an `alert()`.
- On `peer-joined` while alone, the card unmounts, a seat `D1` appears and `pairing.joined` is announced politely.
- Scanner: denied shows `pairing.camera-denied` and `data-test="type-instead"`; a non-Paste-Deck URL keeps scanning.
- Scan is absent with no video input.
- iOS install hint shows at most once and never in standalone mode.
- Reduced motion: no blink on join, no waiting-dot animation.
