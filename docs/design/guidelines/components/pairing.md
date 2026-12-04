# Pairing

**Workflows:** W2 (first pairing), W1 (repeat: Rejoin), W7 (entry to hosting). **Issues:** #38 (room QR and scanning), #37 (remember the last room, Rejoin), #35 (stable identity, so "they've joined" names the same device every time).

## Job

Gets two devices into the same room in seconds: the device that has the room shows a QR code and four words; the other scans or types them. On repeat use, both devices tap Rejoin.

## Anatomy

**Start screen, compact** (no room in the link):

```
┌──────────────────────────────┐
│ Paste Deck                   │ ① title
│ Send text, links, photos and │ ② one-line promise
│ files between any two        │
│ devices. Nothing is stored.  │
│ ┌──────────────────────────┐ │
│ │ ↻ Rejoin                 │ │ ③ Rejoin card (only if a last room is known)
│ │ maple river tiger cloud  │ │
│ │ Last used 2 hours ago  ✕ │ │   ✕ = forget
│ └──────────────────────────┘ │
│ [ Create a room           ]  │ ④ primary
│ [ ⌗ Scan a code ] [ Type ]   │ ⑤ join: scan (if camera) and type
│ ──────────────────────────── │
│ Sharing with an audience?    │ ⑥ host an event (events.md owns what follows)
│ [ Host an event ]            │
│ Acceptable use               │ ⑦ link
└──────────────────────────────┘
```

**Code entry** (sheet on phones, inline on desktop):

```
┌──────────────────────────────┐
│ Type the four words          │ heading
│ [maple][river][tig|        ] │ ⑧ one field; finished words become chips
│   tiger  tight  timber       │ ⑨ suggestions from the word list
│ Shown on the other device,   │ ⑩ hint / error line
│ under its QR code.           │
│                    [ Join ]  │
└──────────────────────────────┘
```

**Pairing view** (inside a room with no other device; the main area of the shell):

```
┌──────────────────────────────┐
│ Waiting for another device   │ ⑪ heading + status
│ ┌────────────┐               │
│ │  ▓▓ QR ▓▓  │               │ ⑫ room QR (link with #code)
│ └────────────┘               │
│ maple                        │ ⑬ four words, one per line on compact,
│ river                        │    large enough to read across a table
│ tiger                        │
│ cloud                        │
│ Scan this code with the other│ ⑭ what to do, in two ways
│ device's camera, or type     │
│ these four words in Paste    │
│ Deck there.                  │
│ [ Share link ]  [ ⤢ Enlarge ]│ ⑮ share or copy; enlarge (read-aloud mode)
│ Add to Home Screen for next  │ ⑯ install hint (iOS Safari only, once)
│ time →                       │
└──────────────────────────────┘
```

**Expanded:** the start screen is a centred card (max 480 px). In a room, the QR and words live permanently in the sidebar (small QR, words in `type.title`); when alone, the main area shows the full pairing view too.

**Scanner** (`overlay`, full height):

```
┌──────────────────────────────┐
│ ✕               Scan a code  │
│ ┌──────────────────────────┐ │
│ │      camera preview      │ │ ⑰ preview with a square guide
│ │        ┌──────┐          │ │
│ │        └──────┘          │ │
│ └──────────────────────────┘ │
│ Point at the QR code on the  │ ⑱ status line
│ other device.                │
│ [ Type the words instead ]   │ ⑲ always-present fallback
└──────────────────────────────┘
```

## Content and data

| Value | Source |
|---|---|
| New room code | `newRoomCode()` (`shared/roomCode.ts`) |
| Typed code | `normalizeRoomCode` accepts any case, spaces or punctuation. Must also accept a pasted **link**: take the `#fragment` first (`roomFromHash`), then fall back to the text. Small change to add |
| Word suggestions | The same filtered BIP-39 list (`WORDS`, 1,975 words). Export it read-only. Every BIP-39 word is unique by its first four letters, so four letters always pick exactly one word |
| Last room, last used | `localStorage` `pd.lastRoom = { code, at }`, written on every successful `welcome` (#37). Only on this device; never sent anywhere |
| Room link | `{origin}/#{code}`; the QR encodes exactly this |
| QR code | `qrcode` package (already bundled), rendered locally to SVG, error correction M |
| Camera, decoder | `getUserMedia`; `BarcodeDetector` when present, else a bundled decoder (e.g. zxing-wasm) loaded lazily the first time the scanner opens (PR §7, consequence 4) |
| Who joined | `peer-joined` with name and stable id (#35) |
| Installed or not | `matchMedia("(display-mode: standalone)")`, `navigator.standalone` (iOS) |
| Install prompt | `beforeinstallprompt` (Android, desktop Chromium) |

Check against: a 4-word code whose words are long (`abandon` is short; try `mechanic hospital universe category`) at 320 px; a pasted full link; a pasted link with tracking (`?utm…#code`); a code typed with capitals, commas and double spaces; an event link pasted into the code field; dark mode QR legibility on every skin.

## States

### Start screen

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Start, first time | No code in link, no last room (inventory §2.6 start screen) | ①②④⑤⑥⑦ | Create a room; Scan; Type; Host an event | `app.name`: "Paste Deck"; `pairing.intro`: "Send text, links, photos and files between any two devices. Nothing is stored." `pairing.create`: "Create a room"; `pairing.scan`: "Scan a code"; `pairing.type`: "Type the words"; `event.host.intro` (events.md) `event.host.create`: "Host an event"; `app.acceptable-use`: "Acceptable use" |
| Last room known | `pd.lastRoom` set, no code in link (#37) | Rejoin card ③ first, above Create; it's the primary button | Rejoin; Forget (✕); or anything else | `pairing.rejoin`: "Rejoin"; `pairing.rejoin-when`: "{code} · last used {relative}"; `pairing.forget` (accessible name): "Forget {code}" |
| Rejoining | Rejoin tapped | Goes straight to the room (shell: `room.connecting`) | Leave | — |
| Last room now empty | Rejoined and `welcome` has no peers (inventory §6: looks the same as alone) | Pairing view, with a Rejoin-specific line: the other device should tap Rejoin too | Wait; share; scan from the other side | `pairing.rejoin-empty`: "Nobody's here yet. On your other device, open Paste Deck and tap Rejoin, or scan this code." |
| Forgot last room | ✕ on the card | Card collapses; inline confirmation where the card was | Undo (10 s, 17 §1) | `pairing.forgotten`: "Forgot {code}." Button `app.undo`: "Undo" |
| Opened from a bad link | `#…` that isn't a room or event (inventory §2.6, §6 "why a link didn't open") | Start screen plus an error line above Create | Type the words; Create | `app.bad-room-link`: "That link doesn't have a room code in it. Type the four words instead." |
| Creating an event | Host tapped (inventory §2.6 hosting) | Owned by [events](events.md) | — | `event.host.*` |
| No camera | `enumerateDevices` has no video input, or no `getUserMedia` | Scan button hidden; Type is full width | Type | — |
| Offline at start | `navigator.onLine === false` | Create and Rejoin still work (they'll wait); a note under them | — | `app.offline` (shell.md) |

### Code entry

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Empty | Opened | Heading, labelled field with placeholder, hint below | Type, paste | Heading `pairing.code-title`: "Type the four words". Label `pairing.code-label`: "Room code". Placeholder `pairing.code-placeholder`: "maple river tiger cloud". Hint `pairing.code-hint`: "The four words are shown on the other device, under its QR code." |
| Typing a word | Letters | Up to 3 suggestions that start with the typed letters | Tap a suggestion; keep typing | — |
| Word unambiguous | 4 letters typed (no two list words share their first four letters; checked) or the only match. The roughly 100 three-letter words (`act`, `air`…) are accepted as typed when followed by a space | The word completes as ghost text; space, dash, Tab or Enter accepts it and makes a chip | Accept; Backspace edits the chip back to text | — |
| Unknown word | A word (≥ 3 letters) with no match in the list | That chip/word underlined in `danger`; closest word offered | Tap the suggestion; edit | `pairing.code-unknown-word`: "“{word}” isn't one of the words. Did you mean {suggestion}?" |
| Too few words | Join with fewer than 4 | Error line; focus stays in the field | Keep typing | `pairing.code-incomplete`: "A room code has four words. You have {count}." |
| Too many words | More than 4 (e.g. pasted a sentence) | Error line | Edit | `pairing.code-too-many`: "A room code has four words. You have {count}." |
| Pasted a room link | Paste of `{origin}/#code` | Four chips filled at once; Join enabled | Join | — |
| Pasted an event link | Paste of an event link | Offer to open it instead | Open the event | `pairing.event-link`: "That's an event link." Button `pairing.open-event`: "Open the event" |
| Valid | Four list words | Join enabled (it's disabled-looking but still pressable before, so errors explain themselves) | Join (Enter) | `pairing.join`: "Join" |
| Joined a room nobody's in | Typed four valid words with a typo that is also a word (e.g. "tight" for "tiger") | The pairing view, with the words large: the check is comparing them to the other screen | Leave and retype | Pairing view adds `pairing.check-words`: "Nobody's here yet. Check the four words match the other screen." |

### Room QR, share, read-aloud

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Waiting, alone | `connected`, no peers (inventory §2.1 connected alone) | Pairing view ⑪–⑯ | Share; Copy; Enlarge; draft a paste (the composer stays, but Send is disabled with `send.reason.alone`, composer.md) | `pairing.waiting-title`: "Waiting for another device"; `pairing.waiting-body`: "Scan this code with the other device's camera, or type these four words in Paste Deck there." Under the words: `pairing.who-can-join`. QR `pairing.qr-label`, words `pairing.code-readout`. Buttons `pairing.share-link`, `pairing.copy-link` |
| Waiting, still connecting | Shell `connecting` | Pairing view already shows QR and words (the code is known before the socket opens) with the shell banner if slow | Same | — |
| Enlarged (read-aloud) | Enlarge, or tap the words | `overlay` covering the screen: QR as large as fits, the four words in `type.largeTitle`, high contrast, screen kept awake (Wake Lock where available) | Close (back) | `pairing.read-aloud`: "Read these out, or let them scan." |
| Shared | Share link (`navigator.share` where `canShare`) | System share sheet | — | Share text `pairing.share-text`: "Join my Paste Deck room: {code}" + link |
| Copied | Copy link (no Web Share, or desktop) | `status` flag: label on the button changes for 2 s | — | `pairing.copied`: "Link copied" |
| Copy failed | `clipboard.writeText` rejects (inventory §2.9, §7.22) | `status` flag error, plus the link selected in a read-only field to copy by hand | Copy by hand | `app.copy-failed`: "Couldn't copy. It's selected: press {shortcut} to copy it." |
| Room full (8) | 8 devices joined | QR hidden in the sidebar; one line instead | — | `peer.full`: "Room full: {max} devices, the most a room can hold." |
| Not alone | First peer joined | Pairing view gives way to the timeline (the "they've joined" moment below); QR stays available from the room menu and the sidebar | Show QR from the menu | — |
| Offline | Shell `offline` | QR and words stay (they're local); banner explains | — | `app.offline` |

### They've joined

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| On the device that waited | `peer-joined` while alone | The QR shrinks away; the joiner's avatar lands in the presence row from where the QR was; a one-line heading for 3 s; the timeline's empty state follows | Send | `pairing.joined`: "{device} joined. You can send now." |
| On the device that joined | `welcome` with peers | The room opens; the existing devices' avatars land one by one; same heading | Send | `pairing.joined-other`: "{count, plural, one {You're in with {device}.} other {You're in with {device} and # others.}}" |
| Link still connecting | Peer listed but data channel not open | The avatar lands in its connecting state (presence.md); the heading waits until the link opens, for up to 5 s, then shows anyway | — | Same as above, once connected |

### Scanner

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Asking permission | First open; permission `prompt` | Before the browser prompt, one line says why | Allow (browser prompt) | `pairing.camera-why`: "Paste Deck uses the camera only to read the QR code. Nothing is recorded." |
| Loading decoder | `BarcodeDetector` missing, decoder chunk loading | Preview runs; status line says "Getting ready…" (≤ 1 s usually) | Type instead | `pairing.scan-loading`: "Getting the scanner ready…" |
| Scanning | Camera on | Preview with guide square | Point; Type instead | `pairing.scan-hint`: "Point your camera at the QR code on the other device." |
| Found a room | Decoded a link to this origin with a valid code | Guide turns `success`; overlay closes; joins | — | — |
| Found an event | Decoded an event link to this origin | Opens the event | — | — |
| Found something else | Another site's link or non-link text | Status line names what it was; keeps scanning | Keep scanning | `pairing.scan-not-room`: "That QR code isn't for a Paste Deck room." |
| Denied | Permission `denied` | No preview; how to turn it on for this platform | Type instead | `pairing.camera-denied`: "Paste Deck can't use the camera. Allow it in {settings}, or type the four words." ({settings} names the place per platform) |
| Camera busy or failed | `NotReadableError`, `OverconstrainedError` | Message | Try again; Type instead | `pairing.camera-failed`: "The camera didn't start. Another app may be using it." |
| No camera | No video input | Scanner not offered (Scan hidden) | — | — |
| Lost permission (iOS) | Standalone app asks again after a hash change or relaunch (WebKit bug 215884, PR §7) | Same as asking permission | Allow | `pairing.camera-why` |

### Install guidance

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| iOS Safari, in a room, not installed | First time a paste arrives or is sent in this browser, not standalone, not dismissed before | A one-line hint under the pairing view or in the room menu; opens an `overlay` with three steps and a picture of the Share button | Show me how; Not now (never shown again automatically) | `pairing.install-hint`: "Add Paste Deck to your Home Screen to open it faster next time." Steps `pairing.install-steps`: "1. Tap Share. 2. Tap Add to Home Screen. 3. Open Paste Deck from your Home Screen." Note `pairing.install-note`: "Do it while you're in this room: the Home Screen app keeps its own memory, so it won't know this room otherwise." |
| Android / desktop Chromium | `beforeinstallprompt` fired, same moment rule | "Install" item in the room menu and a one-time hint | Install (system prompt) | `pairing.install`: "Install Paste Deck" |
| Installed app, first open, nothing remembered | Standalone, no `pd.lastRoom` | Start screen with Scan first (the other device can show its QR) | Scan | Start screen copy |

**(open)** Does iOS use the current URL (with `#code`) or the manifest `start_url` for a page added from inside a room? PR §7.5 assumes the current URL carries over; if `start_url` wins, the installed app opens on the start screen and the user scans once. Verify on a device in Phase 2.

## Behaviour

**Start**

1. If the link has a valid room code, skip the start screen (shell.md). If it has an event link, events.md takes over.
2. With a last room known, Rejoin is the first focusable control and the primary button; Create a room becomes secondary. Rejoin never happens without a tap (framing §9 Q1).
3. Create a room creates a code, pushes `#code` (one history entry) and shows the pairing view.
4. Scan is shown only when a camera exists (`scan` flag). On desktop it's a secondary text button, since most desktops have no rear camera and the phone is the one that scans.

**Code entry**

1. One text field with `autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" enterkeyhint="go"`.
2. Space, dash, comma, Tab or Enter after a valid word turns it into a chip. Backspace at the start of an empty segment reopens the last chip as text.
3. Suggestions: up to 3 words starting with the typed letters, as a list under the field (`role="listbox"`). Arrow keys move, Enter or Tab picks. Tapping picks.
4. On paste: run `roomFromHash` on the pasted text if it looks like a URL, otherwise `normalizeRoomCode`. If that gives a code, fill all four chips. If it's an event link, offer to open the event.
5. Join validates; errors appear in the line under the field and focus stays in the field.

**Pairing view**

1. Shown in the main area whenever the room has no other device: after Create, after Rejoin into an empty room, and when the last other device leaves (then the heading says who left, presence.md).
2. The QR is drawn at the largest size that leaves the words visible without scrolling, at least 160 px, with a quiet zone of 4 modules, on a light `surfaceSunken` well in both schemes (QR scanners struggle with inverted codes).
3. Words: compact, one word per line in `type.largeTitle`; medium and up, two lines of two. Lowercase, letter-spaced slightly, monospace digits not needed (letters only).
4. Share link uses `navigator.share` on touch devices where available; on desktop, Copy link is primary (sharing to yourself on a desktop is rare). Both are in the room menu too.
5. The pairing view is calm: nothing loops. The ripple behind the QR runs 2 times when the view opens (M4, under 5 s for WCAG 2.2.2) and stops for good the moment anyone joins (analogues X2, principle 6).

**They've joined**

1. Both screens react within the same moment (analogues A2): the waiting device on `peer-joined`, the joining device on `welcome`.
2. The joiner's avatar animates from the QR's position to its place in the presence row (expanded: into the sidebar device list).
3. Android: `vibrate(15)` if haptics are on (settings.md). Optional sound if on.
4. The heading lasts 3 s, then the timeline's empty state shows.

**Rejoin across devices (W1)**

1. Both devices remember the same last room, so the usual repeat flow is: open the app on both, tap Rejoin on both. The first one in sees `pairing.rejoin-empty`; the second one triggers "they've joined" on both.
2. If the room was taken over by someone else in between (practically impossible with 43.8 bits, but the room may be full), the shell's full state applies.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Start screen | Large title, inset grouped buttons, Rejoin as a filled card | Display-style title, filled tonal Rejoin card, Expressive buttons (`size.control` 40, round) | Centred card 480 px, `type.title`, compact buttons; Type the words is inline (no sheet) | The "table" with an empty seat (15-visualisation) |
| Code entry | `overlay` sheet, medium detent, keyboard up | `overlay` bottom sheet | Inline under the buttons | follows family |
| Scanner | `overlay` sheet, large detent | Full-screen `overlay` | `overlay` dialog (only with a camera) | follows family |
| Copy feedback | `status`: inline label | `status`: snackbar "Link copied" | `status`: inline label | follows family |
| Read-aloud view | Full-screen cover, swipe down to close | Full-screen dialog | Full-window, Esc closes | Display font for the words |
| Join moment | `motion.spring` landing, no haptic | Expressive spring + `vibrate(15)` | `motion.spring`, shorter | Avatar takes a seat at the table (15-visualisation) |

## Motion

Moments are defined in [13-motion](../13-motion.md); the Signature seat animation in [15-visualisation](../15-visualisation.md).

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Rejoin card appears / is forgotten (M19) | `opacity`, `scale` 0.96; neighbours close the gap (FLIP) | enter `motion.medium` + `motion.easeEnter`; leave `motion.short` + `motion.easeExit` | Fade 150 ms |
| Chip forms from a word | `transform: scale` 0.96 → 1 | `motion.short` + `motion.easeStandard` | None |
| Invalid code (M17) | Field shake on ios, mac, signature; outline + supporting text on android, windows | `motion.long`, linear keyframes; message `motion.short` | No shake; message fades |
| Waiting for the first device (M4) | One ring pulses from the QR edge, **2 pulses** on appear and 2 more on return to the page or a touch, then still | `motion.long` × 4 per pulse, `motion.easeExit` | None |
| They've joined (M3, with M1 for the avatar) | Pairing well shrinks into the presence row where the avatar lands; timeline fades in. View Transition `pairing-well` | `motion.long` with `motion.spring` (ios, android, signature); `motion.long` + `motion.easeStandard` (desktop) | Crossfade 150 ms |
| Scanner found | Guide colour to `success`, `scale` 1 → 0.95 | `motion.short` | Colour only |
| Read-aloud view, scanner, code-entry sheet (M13/M14) | `overlay` open | per flag | Fade 150 ms |

## Accessibility

- Start screen: `<h1>` `app.name`; Rejoin button accessible name "Rejoin {code}, last used {relative}" (`pairing.rejoin`).
- Code field: `<label>` `pairing.code-label` (SR "Room code, four words"); chips are text inside the field's accessible value (screen readers hear "maple river tiger"), not separate buttons. Suggestions use `role="combobox"` + `role="listbox"` with `aria-activedescendant`. Errors in `aria-describedby`, announced assertively.
- QR: `<img role="img">` named `pairing.qr-label`. The words next to it are real text, so they're read and selectable.
- Words are read as words, not letters: no `letter-spacing` large enough to make screen readers spell them; separate words with spaces in the DOM.
- "They've joined" is announced politely: `pairing.joined` on the device that waited, `pairing.joined-other` on the one that joined.
- Scanner: preview is `aria-hidden`; the status line is a polite live region; "Type the words instead" is always reachable and first in focus order after Close.
- Read-aloud view keeps contrast ≥ 7:1 for the words (they're read from a distance).
- Targets at `size.target`; chips' remove affordance is Backspace, not a tiny ✕.

## Acceptance checks

- With `pd.lastRoom` set and no hash, `data-test="rejoin"` is the first button and shows the four words; nothing connects until it's pressed.
- Rejoin into an empty room shows `pairing.rejoin-empty`.
- `data-test="forget-last-room"` removes `pd.lastRoom`; `data-test="undo"` within 5 s restores it.
- Typing `mapl` completes to `maple`; typing `ti` offers at most three list words starting with `ti`; every 4-letter prefix of a list word completes to exactly one word (unit test over the whole list).
- Pasting `https://…/?utm=x#maple-river-tiger-cloud` fills four chips.
- `MAPLE, River  tiger-cloud` joins `maple-river-tiger-cloud`.
- An unknown word shows `pairing.code-unknown-word` with a suggestion; fewer than four shows `pairing.code-incomplete` with the count.
- An event link pasted shows `data-test="open-event"`.
- The pairing view renders `data-test="room-qr"` whose decoded value equals `{origin}/#{code}` (decode in test with the bundled decoder).
- `data-test="room-words"` contains exactly the four words, space-separated.
- Copy failure shows `app.copy-failed` and a selected read-only field, never an `alert()`.
- On `peer-joined` while alone, the pairing view unmounts and `pairing.joined` is announced in the polite region.
- Scanner: denied permission shows `pairing.camera-denied` and `data-test="type-instead"`; a decoded non-Paste-Deck URL shows `pairing.scan-not-room` and keeps scanning.
- Scan button is absent when `enumerateDevices` returns no video input.
- iOS install hint shows at most once and never in standalone mode.
- Reduced motion: no `transform` animation on the join moment.
