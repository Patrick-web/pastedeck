# Content and message catalogue

**Status:** Phase 1, rewritten 2026-12-04 for the one circuit-board look and its terse copy. Extends the Voice section of [principles](10-principles.md#voice). States are cited from the [state inventory](../research/01-state-inventory.md) as "(inventory §n)"; "gap n" is inventory §7.

Every string the app shows has a key here. Component specs refer to keys, not text. When a spec needs a string that isn't here, add it here first.

## 1. Labels, not explanations

The interface names things and states; it doesn't explain itself. A screen that needs a sentence to be understood is a design problem, not a copy problem.

**The rule:**

- **No helper sentences, hints, legends or captions** that explain the UI. No "What you send shows up here", no key to the drawing, no "Scan this with its camera, or…".
- **Short names and state words.** Titles are nouns ("Event", "Usage", "Host link"). Status is a word or a short line built from facts joined by " · " ("Live · 0 connected", "Offline · retry in 4 s", "Deleted 24 hours after it ends").
- **Inside the drawing, state words are UPPERCASE in Space Grotesk** (`--pd-font-label`), with tabular numbers: `CONNECTING`, `CAN'T CONNECT`, `RELAYED`, `RELAY`, `WAITING`, `SENDING 40%`, `SENT`, `ARRIVED`, `FAILED`, `RECEIVING 40%`, `LEFT`, `LEFT EARLY`, `PART 3/12`, `POSTING 40%`, `REFUSED`. Device names on packages are uppercase too (`PIXEL 8`). Uppercase is a style (`text-transform`), not the stored string: the catalogue holds sentence-case text, screen readers get sentence case.
- **Sentence case everywhere else:** titles, buttons, menu items, list rows, fields.
- **Keep only what's legally or privacy-required:**
  - the locker line `event.host.locker` "Encrypted · kept until it’s deleted";
  - the host-link warning `event.host.link-warning` "Anyone with it can post as you.";
  - the report link and the acceptable-use link.
- **One-sentence explanations only behind a tap.** The one in the room: tapping the relay via shows `peer.relayed-detail` "No direct route on this network; still end-to-end encrypted." Nothing explains itself unasked.
- **Screen readers get the full sentence.** Accessible names, `aria-valuetext` and the drawing's summaries (SR notes below) can say more than the visible label; the visible label stays short.
- **Failures are one short line:** what failed and on which device or cause ("Didn't arrive on Pixel 8"). The action button carries the next step ("Send again"); the text doesn't repeat it.

**Rules that still hold:**

| # | Rule | Do | Don't |
|---|---|---|---|
| 1 | **Plain words.** | "Can't reach Pixel 8" | "Peer connection failed" |
| 2 | **Specific.** What, which, how big. | "Too big · 100 MB per file" | "File too large" |
| 3 | **Name the device** with `{device}`. | "Arrived on MacBook" | "Delivered" |
| 4 | **Only what's true** (principle 3). "Sent" = handed over; "Arrived" only after an acknowledgement (#32); "Direct" only when measured (#36). | "Sent" | "Delivered" before it is |
| 5 | **Say whether anything happened** after a refusal. | "Not posted" | "Partial failure" |
| 6 | **No jargon.** Never: WebRTC, peer, socket, WebSocket, ICE, STUN, TURN, data channel, Durable Object, R2, token, hash, 4xx/5xx, payload, client. Use: device, room, connection, relay, link. | "Relayed" | "TURN fallback" |
| 7 | **Sentence case** (outside the drawing's state words). Proper names keep capitals (Paste Deck, iPhone, Wi-Fi). | "Host an event" | "Host An Event" |
| 8 | **No exclamation marks.** No "Oops", "Sorry", "Success", "Error:", "Please". | "Couldn't copy." | "Oops! Something went wrong!" |
| 9 | **Buttons are verbs** (Send, Copy, Save, Send again), never "Yes"; "OK" only to close a one-line explanation. | "End event" / "Cancel" | "Yes" / "No" |
| 10 | **Ellipsis "…"** (one character) only for work in progress ("Connecting…") and for a button or menu item that opens a further step ("End event…", "Delete…"). | "Loading…" | "Loading..." |
| 11 | **"You"** for the user; never "we" (except the report e-mail and the privacy page, where it means the people who run Paste Deck). | | "We couldn't…" |
| 12 | **Calm about relays and limits.** A relay is a state word, never a warning colour. | "RELAYED" | "Warning: slow mode" |
| 13 | **Never put received content in system text** (titles, notifications) beyond the device name and the content type. | Tab title "2 new · Paste Deck" | Tab title with the pasted text |

### Words

| Use | Not |
|---|---|
| room | session, channel, space |
| device, this device | peer, client, node, endpoint |
| send / sent | emit, push, upload (rooms) |
| post / posted (events) | send (events), publish |
| arrived | delivered, received successfully |
| save (a file) | download (rooms); events: **Download** is right, it really comes from the server |
| connected, connecting, offline | online, handshake, negotiating |
| relay, relayed | TURN, server, fallback |
| link | URL (except in the address bar sense) |
| four words, room code | passphrase, key, PIN |
| host link, attendee link | admin link, token, secret |
| locker (the event's encrypted store, in the drawing) | bucket, storage, cloud |
| event | broadcast, stream |
| deleted | purged, expired (as a verb; "expired" is a state name in code only) |

## 2. Before and after

Real changes from the prototype (`src/prototype/`, commits `f5e32d9`, `805bf15`). Use them as the pattern for every new string.

| Where | Before | After |
|---|---|---|
| Event expiry, live | Kept until 24 hours after the event ends (by Fri, Dec 11, 4:14 PM at the latest) | Deleted 24 hours after it ends |
| Event expiry, last hour | Deleted in 12 min. Download what you need now. | Deleted in 12 min |
| Host status, nobody yet | Live · waiting for people to join | Live · 0 connected |
| Room timeline, empty | What you send and receive shows up here, newest first. | Nothing yet |
| Attendee feed, empty | Nothing posted yet. New posts appear here as soon as the host shares them. | Nothing posted yet |
| Host posts, empty | What you post shows up here, newest first. Attendees get it too. | Nothing posted yet |
| Room offline banner | Connection lost. Reconnecting in 4 s… | Offline · retry in 4 s |
| Save your host link | It’s the only way back to hosting this event: posting, ending it and deleting it. We can’t send it to you again. | The only way back in. It can’t be sent again. |
| Host link warning | Anyone with this link can post as you. Don’t project it or share it. | Anyone with it can post as you. |
| Save step, Continue disabled | Copy it, share it, or tick the box first. | *(removed: the disabled Continue says it)* |
| Copy failed | Couldn’t copy. The link is selected: copy it with ⌘C or Ctrl+C. | Couldn’t copy. Copy the selected link. |
| End confirmation | No more posts. Everything stays until {date}, then it’s deleted for everyone. You can’t restart it. | Posting stops. Deleted {date}. Can’t be restarted. |
| Delete confirmation | Every post and file is deleted from our server for everyone, now. Attendees will see that you deleted it. This can’t be undone. | Deletes every post and file now. Can’t be undone. |
| Host deleted screen | Every post and file was deleted from our server for everyone. Attendees now see that the host deleted this event. | Every post and file is gone. |
| Attendee deleted screen | The host deleted it, so every post and file is gone from our server. Anything you already saved on this device is still yours. | Files you saved are still on this device. |
| Post from your phone, warning | Only on this screen. This code is your host link: anyone who scans it can post as you. Make sure it isn’t on the projector. | Host link. Anyone who scans it can post as you. |
| Post from your phone, QR shown | Scan with your phone’s camera. It becomes a second host device. This hides in 60 s. | Hides in 60 s |
| Present button | Shows the QR code, the count and your latest post on the projector. Never this panel. | *(removed)* |
| Live-files note | Files are shared live. Only people connected when you post a file get it. Text and links are kept for everyone. | Files are live only. Late joiners miss them. |
| Usage, posts used up | No posts left: this event has used all its posts | No posts left |
| Usage, attendees full | Full: new people can’t join until someone leaves | Full |
| Usage, nearly full | Nearly full: room for 12 more | 12 places left |
| Usage, storage nearly full | Nearly used up: 40 MB left | 40 MB left |
| Projector, deleted | This event has ended and everything was deleted | Event ended |
| Projector, ended | The event has ended. Everything stays until {date}. | Ended · deleted {date} |
| Pairing card | Scan this with its camera, or open Paste Deck on it and type: | Scan, or type: |
| Pairing card, waiting | Waiting for another device to join… | Waiting… |
| Room drawing | Places show who joined first, not distance. | *(removed: no legends)* |
| Room drawing key | Direct / Relayed / Sending / Sent legend | *(removed: no legends)* |
| Event drawing key | Upload to our server / One dot per person connected | *(removed: no legends)* |
| Attendee privacy line | Encrypted on the host’s device. Our server keeps it in a locker but can’t read it. | End-to-end encrypted |
| Relay explanation (behind a tap) | Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end. | No direct route on this network; still end-to-end encrypted. |
| Host title | Your event | Event |

## 3. Per platform

One wording everywhere. There are no per-skin variants: the `key@skin` overrides are gone. Only these differ:

| What | Apple (iOS, iPadOS, macOS) | Elsewhere |
|---|---|---|
| Keyboard glyphs in shortcuts and tooltips | ⌘V, ⌘↵ | Ctrl+V, Ctrl+Enter |
| Shortcut hints | Shown only with a keyboard or fine pointer | Same |
| Save a received file | iOS: "Save" opens the share sheet (Save to Files / Photos) | "Save" downloads, or the save picker where it exists |

Close is "Close" everywhere; a confirmation is the verb plus "Cancel" everywhere.

## 4. Numbers, sizes, times and variables

| Kind | Rule | Examples |
|---|---|---|
| **Sizes** | **Decimal** units (1 MB = 1,000,000 bytes) so limits read round, **(open, #28)**. ≤ 3 significant digits; one decimal under 10. Unit once in ranges. Exact bytes only under 1 KB. | "4.2 MB", "84 MB", "980 KB"; "2.1 of 4.2 MB" |
| **Limits** | From `MAX_SEND_BYTES` and `shared/plans.ts`, formatted. Never typed into a string. | "100 MB per file" |
| **Counts** | Digits always. Thousands separator from the locale. Tabular figures for anything that changes. | "37 connected", "1,204 posts" |
| **Plurals** | `Intl.PluralRules` with ICU-style messages. Never "file(s)". | "1 file", "3 files" |
| **Percent** | Allowed in state words (`SENDING 40%`, `POSTING 40%`), always floored so it never shows 100% before it's done. Screen readers get sizes in `aria-valuetext`. | "SENDING 40%" |
| **Parts** | Stored event files: `PART {n}/{total}`, one part per 8 MB. | "PART 3/12" |
| **Relative time (past)** | < 1 min "Just now"; < 60 min "{n} min ago"; today "{HH:mm}"; yesterday "Yesterday, {HH:mm}"; older: date. Locale time format. | "12 min ago" |
| **Relative time (future)** | Short: under 1 hour "in {n} min"; under 36 hours "tomorrow"; else "in {n} days", plus the date. | "Deleted tomorrow, Fri 5 Dec, 14:30" |
| **Durations** | Whole units from the plan value. | "24 hours", "7 days" |
| **Counts that change** | At most once a second (M20). | "Live · 42 connected" |

**Variables**

| Variable | Meaning | Source |
|---|---|---|
| `{device}` | A device's name ("Pixel 8"); "this device" for yourself | `src/room/device.ts`, #35 |
| `{devices}` | A list: "iPad and Pixel 8", "iPad, Pixel 8 and 2 others" (`Intl.ListFormat`, max 2 names) | |
| `{count}`, `{n}` | A number, with a plural rule | |
| `{size}`, `{max}`, `{received}`, `{total}` | Sizes | `formatBytes` |
| `{name}` | A file name, middle-truncated keeping the extension | |
| `{code}` | Room code, four words with spaces | `shared/roomCode.ts` |
| `{time}`, `{date}`, `{relative}` | Times, as above | |
| `{retention}` | `retentionAfterEnd` as a duration | `shared/plans.ts` |
| `{type}` | Paste type: "text", "a link", "code", "an image", "a file" | |
| `{seconds}`, `{percent}` | Numbers | |
| `{host}` | The site's host name | `location.host` |

## 5. Accessibility text

- Visible text is the accessible name unless a row's Notes give **SR:** text. SR text is where the full sentence lives: a package in the drawing reads "Pixel 8, phone, relayed, sending 40 percent", not "PIXEL 8 SENDING 40%".
- **Polite** live region: arrivals, delivery, the start and end of a transfer (never every percent), posts. **Assertive:** failures and refusals only.
- Batch polite messages within **2 s** into one ("3 new pastes from Pixel 8"); rules in [17 §4.3](17-accessibility-performance.md#43-rate-limiting-and-batching).
- Never announce attendee counts as they change; never announce every percent or step.

## 6. Catalogue

Key format: `<area>.<name>`. `<area>` is one of [app](#app), [pairing](#pairing), [room](#room), [peer](#peer), [send](#send), [transfer](#transfer), [receive](#receive), [timeline](#timeline), [preview](#preview), [event.host](#eventhost), [event.attendee](#eventattendee), [settings](#settings). `<name>` is kebab-case with at most one extra dotted group (`send.reason.alone`). Keys that only explained the UI are kept with **Removed: explanation** so specs that cite them resolve; don't show them. **Drawing** in Notes means the text is a state word on the board ([15](15-visualisation.md)), shown uppercase.

### app

| Key | When | Text | Notes |
|---|---|---|---|
| `app.name` | Page title; start screen | Paste Deck | The room code is never in the title |
| `app.title-new` | Tab hidden, new arrivals | {count} new · Paste Deck | Never the content (rule 13) |
| `app.offline` | `offline` event (#37) | Offline | Banner; retries pause |
| `app.reload` | Button when stuck after resume | Reload | |
| `app.drop-no-room` | Dragging over the start screen | Join a room first | Drop refused |
| `app.drop-not-connected` | Dragging while not connected | Not connected | Drop refused |
| `app.leave-mid-transfer` | Leave/back/close while files move | Leave and stop {count, plural, one {# file} other {# files}}? | Buttons `app.leave-anyway` / `app.stay`. `beforeunload` shows the browser's text |
| `app.leave-anyway` | Button | Leave and stop | |
| `app.stay` | Button | Stay | |
| `app.copied` | Clipboard write succeeded | Copied | Button label for 2 s (M16). SR: "Copied to clipboard" |
| `app.copy-failed` | Clipboard write rejected (gap 22) | Couldn't copy. Copy the selected text. | The text is selected in a read-only field |
| `app.clipboard-read-denied` | Paste button, read rejected (#31) | Can't read the clipboard | Inline under the field |
| `app.clipboard-empty` | Clipboard empty | Clipboard empty | |
| `app.bad-room-link` | `roomFromHash` null | No room code in that link | |
| `app.bad-event-link` | `eventFromHash` null | Incomplete event link | |
| `app.expand` / `app.collapse` | Sheet grabber as a button | Expand / Collapse | SR |
| `app.shortcuts` | Shortcuts overlay (`?`) | Keyboard shortcuts | |
| `app.acceptable-use` | Start screen, attendee footer and menu, Settings | Acceptable use | Links to `/acceptable-use.html`. Required |
| `app.undo` | After Remove, Forget, Cancel | Undo | 10 s, paused while focused or hovered (WCAG 2.2.1) |
| `app.close` / `app.cancel` / `app.done` / `app.try-again` / `app.ok` | Generic | Close / Cancel / Done / Try again / OK | `app.ok` only closes a one-line explanation (relay) |
| `app.more` | ⋯ button | More | SR name |

### pairing

| Key | When | Text | Notes |
|---|---|---|---|
| `pairing.intro` | Start screen | Send anything between two devices. Nothing is stored. | The one line on the start screen; it says what the product is |
| `pairing.create` | Start screen primary; full-room action | Create a room | |
| `pairing.scan` | Scan button (#38) | Scan | Only when a camera exists |
| `pairing.type` | Start screen | Type the words | |
| `pairing.code-title` | Code entry heading | Room code | |
| `pairing.code-label` | Code field label | Room code | SR: "Room code, four words" |
| `pairing.code-placeholder` | Code field | maple river tiger cloud | Example, not instruction |
| `pairing.code-hint` | Under the code field | — | Removed: explanation |
| `pairing.join` | Join button | Join | |
| `pairing.code-invalid` | Not a room code | Not a room code | Assertive. SR: "Not a room code. Room codes are four words." |
| `pairing.code-incomplete` | Fewer than four words | {count} of 4 words | |
| `pairing.code-too-many` | More than four words | {count} words · needs 4 | |
| `pairing.code-unknown-word` | A word not in the list | “{word}”: did you mean {suggestion}? | Without a close word: "“{word}” isn't a code word" |
| `pairing.event-link` | Event link pasted into the field | Event link | Button `pairing.open-event` |
| `pairing.open-event` | Button | Open event | |
| `pairing.check-words` | Valid code nobody is in | Nobody here · check the words | |
| `pairing.rejoin` | Last room remembered (Q1, #37) | Rejoin | SR: "Rejoin {code}, last used {relative}" |
| `pairing.rejoin-when` | Under Rejoin | {code} · {relative} | |
| `pairing.rejoin-empty` | Rejoined, no one there | Nobody here yet | Same view as the pairing view |
| `pairing.forget` | ✕ on the Rejoin card | Forget {code} | SR name |
| `pairing.forgotten` | After Forget | Forgot {code} | With `app.undo` |
| `pairing.waiting-title` | Empty room, pairing card | Add another device | Card heading (`PPairing`) |
| `pairing.waiting-body` | — | — | Renamed `pairing.scan-or-type` |
| `pairing.scan-or-type` | Pairing card, above the words | Scan, or type: | |
| `pairing.waiting` | Pairing card status | Waiting… | `role="status"`; static, nothing pulses (M4) |
| `pairing.socket` | Drawing, around the empty pairing card | J1 · EMPTY | Drawing silkscreen; `aria-hidden` |
| `pairing.who-can-join` | Under the four words | — | Removed: explanation |
| `pairing.qr-label` | Room QR | QR code to join {code} | SR |
| `pairing.code-readout` | The four words | {code} | SR: words separated by spaces |
| `pairing.copy-words` | Pairing card | Copy words | Copies the four words |
| `pairing.copy-link` | Room menu | Copy link | |
| `pairing.share-link` | `navigator.share` available | Share link | |
| `pairing.copied` | Copy succeeded | Copied | Button label 2 s |
| `pairing.share-text` | Share sheet text | Paste Deck room: {code} | The link is added by the share sheet |
| `pairing.read-aloud` | Enlarged words view | — | Removed: explanation (the view is just the words, large) |
| `pairing.scan-hint` | Scanner open | — | Removed: explanation |
| `pairing.scan-loading` | Decoder loading | Loading… | |
| `pairing.camera-why` | Before the permission prompt | Camera reads the QR code only | Privacy-required: the one line before a permission prompt |
| `pairing.camera-denied` | Camera permission refused | No camera access | Plus `pairing.type` as the action |
| `pairing.camera-failed` | Camera didn't start | Camera didn't start | |
| `pairing.scan-not-room` | QR isn't for Paste Deck | Not a Paste Deck code | Keeps scanning |
| `pairing.joined` | First other device joins | {device} joined | SR polite |
| `pairing.joined-other` | Joined a room with devices in it | — | SR only: "You're in with {devices}" |
| `pairing.install-hint` | iOS Safari, not installed | Add to Home Screen | Shown once, dismissible |
| `pairing.install-steps` | Install overlay | Share › Add to Home Screen | |
| `pairing.install-note` | Install overlay | — | Removed: explanation |
| `pairing.install` | `beforeinstallprompt` | Install Paste Deck | Room menu, Settings |

### room

| Key | When | Text | Notes |
|---|---|---|---|
| `room.eyebrow` | Room header, above the words | Room | |
| `room.code-label` | Room header | {code} | SR: "Room {code}" |
| `room.status` | Header status line | {count} devices | Joined with " · ": "{n} relayed", "{n} connecting", "room full". Alone: `room.status-alone` |
| `room.status-alone` | Header, no other device | Just you so far | |
| `room.connecting` | `connecting`, after 1.5 s | Connecting… | |
| `room.connecting-slow` | No `welcome` after 8 s | Still connecting | With `room.try-now` |
| `room.try-now` | Button | Try now | Resets the backoff |
| `room.reconnecting` | `reconnecting` (gap 3) | Reconnecting… | Header status line |
| `room.reconnecting-banner` | `reconnecting` | Offline · retry in {seconds} s | Banner, with `room.try-now`. The countdown isn't announced; the state is, once per outage |
| `room.reconnecting-long` | After attempt 4 | Offline · tried {attempt} times · retry in {seconds} s | |
| `room.transfers-stopped` | Socket dropped while files moved | — | Removed: explanation (each card says `transfer.room-lost`) |
| `room.reconnected` | `welcome` after reconnecting | Back | SR polite; visible 2 s |
| `room.resumed` | Back from background, socket closed (#37) | Reconnecting… | |
| `room.resume-stuck` | Still opening 8 s after resume | Stuck reconnecting | Button `app.reload` |
| `room.refused-busy` | 429 per-IP limit (#25) | Too many connections here · retry in {seconds} s | |
| `room.refused-origin` | 403 origin | Open Paste Deck at {host} | No retry |
| `room.full` | `room-full` | Room full · {max} devices | Action `pairing.create` |
| `room.leave` | Room menu | Leave | |
| `room.left` | Left | Left the room | SR only |
| `room.add-device` | Header QR button | Add a device | SR name; opens the pairing card as an overlay |
| `room.nothing-kept` | Room menu › About this room | Nothing is stored. Pastes go straight to the other devices, encrypted, or through a relay that can't read them. | Privacy text, behind a tap only (framing §1 wording) |

### peer

| Key | When | Text | Notes |
|---|---|---|---|
| `peer.this-device` | The chip in the middle of the board | YOU | Drawing. SR: "This is you, {device}" |
| `peer.rename` | Your chip's details, Settings | Rename | |
| `peer.you-are` | Settings | — | Removed: explanation (Settings shows the name field) |
| `peer.change` | Button | Change | |
| `peer.default-name` | Name generated once per device | {colour} {kind} | "Teal Mac", "Amber iPhone". Duplicates get " 2" |
| `peer.unnamed` | No name sent | Unnamed device | |
| `peer.connecting` | Link not open | CONNECTING | Drawing; package border dashed. SR: "{device}, connecting" |
| `peer.slow` | One attempt running 15 s (M5) | CONNECTING | Unchanged word; no "still". SR adds ", still connecting" |
| `peer.connected` | Link open, direct/relayed unknown (before #36) | — | No word: an idle direct package shows only its name |
| `peer.direct` | Host/srflx pair (#36) | — | No word (direct is the normal case). SR: "{device}, direct" |
| `peer.direct-detail` | — | — | Removed: explanation |
| `peer.relayed` | Relay pair (#36) | RELAYED | Drawing, idle package. The via on its trace reads `RELAY`. Neutral, never a warning colour |
| `peer.relay-via` | The via on a relayed trace | RELAY | Drawing; a button. SR: "{device} is relayed. What does that mean?" |
| `peer.relayed-detail` | Tap on the via | No direct route on this network; still end-to-end encrypted. | The one explanation behind a tap. Button `app.ok` |
| `peer.retrying` | Link failed, retrying (gap 6) | CONNECTING | SR: "{device}, trying again, attempt {attempt} of 3" |
| `peer.cant-connect` | 3 attempts failed, ~30 s **(open)** | CAN'T CONNECT | Drawing, danger tone; no trace drawn. SR: "{device}, can't connect" |
| `peer.no-relay` | Can't connect, no relay | — | Removed: explanation. SR adds ", no relay available" |
| `peer.blocked` | Can't connect, relay available | — | Removed: explanation |
| `peer.help` | — | — | Removed: no "Why?" link or troubleshoot sheet |
| `peer.fix-no-relay` / `peer.fix-blocked` / `peer.fix-vpn` | — | — | Removed: explanation |
| `peer.last-seen` | Our socket is reconnecting | — | Board dims; the banner says `room.reconnecting` |
| `peer.reconnecting` | Their socket dropped, within the grace (#35) | CONNECTING | |
| `peer.joined` | `peer-joined` | {device} joined | SR polite only; the package blinks once (M1) |
| `peer.joined-many` | Several joins in 2 s | {devices} joined | SR polite |
| `peer.left` | `peer-left` | LEFT | Drawing on the ghost package (dotted, fades after ~2.4 s). `LEFT EARLY` when a send to it failed. SR polite "{device} left" |
| `peer.left-early` | Left with a failed send | LEFT EARLY | Drawing, danger tone |
| `peer.returned` | Same device back after a drop (#35) | {device} is back | SR polite |
| `peer.add-device` | (+) / QR button | Add a device | |
| `peer.count` | Header status | {count} devices | See `room.status` |
| `peer.full` | 8 devices | Room full | Joined into `room.status` |

### send

`SendResult` values map to `send.empty`, `send.not-connected`, `send.no-peers`, `send.too-big`, `send.full` and `send.failed`. The composer prevents most of them; when one still comes back it shows as the reason line under the composer ([composer](components/composer.md)). In events, the `event.host.*` refusals are used.

| Key | When | Text | Notes |
|---|---|---|---|
| `send.composer-label` | Composer `form` name | Send | Events: `event.host.post-button` |
| `send.placeholder` | Composer, empty | Paste or type | No ellipsis (it's a label, not progress) |
| `send.type-text` / `send.type-formatted` / `send.type-code` / `send.type-files` | Type chip | Text / Formatted / Code / Files | |
| `send.detected.link` | Draft is one link (#39) | Link · {domain} | Chip |
| `send.detected.code` | Code, high confidence | Code · {language} | Chip |
| `send.detected.formatted` | Rich text pasted | Formatted | Chip; tap cycles the type |
| `send.suggest.code` / `send.suggest.formatted` | — | — | Removed: explanation (the chip shows the guess; tap to change) |
| `send.language` | Language chip (#40) | {language} | SR: "Language: {language}. Change" |
| `send.language.unknown` | Detector unsure | Plain text | Same label as timeline and previews |
| `send.formatted.literal` | HTML, images or tables in formatted text | Sent as plain text | |
| `send.code.hidden` | Bidi or zero-width characters | {count} hidden characters | Marked as in [previews](components/previews.md) |
| `send.code.no-highlight` | Over the highlighting thresholds | No colour · too long | |
| `send.size.near` | Text over 75 % of the limit | {size} of {max} | Warning icon |
| `send.size.text-over` | Text over the message limit | Too long · {size} of {max} | Button "Send as file" |
| `send.paste` | Paste button (touch, empty field) | Paste | |
| `send.add` | Attach button | Add photos or files | SR name for [+] |
| `send.attach.photo` / `send.attach.file` | Attach menu | Photo / File | |
| `send.button` | Send button | Send | Icon button; SR: "Send {count} files to {recipient}". Tooltip with fine pointer: "Send (⌘↵)" |
| `send.recipient-label` | — | — | The board is the recipient picker; SR name of the radiogroup is "Send to" |
| `send.recipient-everyone` | Chip in the middle, everyone picked | → ALL | Drawing, inverse video. SR: "Everyone: send to all {count} devices" |
| `send.recipient-one` | One package picked | → {DEVICE} | Drawing, on the chip; name shortened to fit |
| `send.recipient-sole` | Only one other device | → {DEVICE} | |
| `send.recipient-everyone-except` | Everyone, some can't connect | — | The board shows it (CAN'T CONNECT, no trace). SR adds "except {device}" |
| `send.recipient-gone` | Picked device left | {device} left | Reason line; Send disabled until the user picks. Button `send.recipient-use-everyone` |
| `send.recipient-use-everyone` | Button | Send to everyone | |
| `send.drop.everyone` | Drop overlay | Drop to send to everyone | |
| `send.drop.device` | Dragging over a package | Drop to send to {device} | |
| `send.drop.unreachable` | Over a package whose link isn't open | Not connected | Drop refused |
| `send.drop.folder` | Folder dropped | Folders can't be sent | |
| `send.limit` | Attachments tray | {max} per file | |
| `send.tray.summary` | Tray footer | {count, plural, one {# file} other {# files}} · {size} | |
| `send.over-limit` | Some items over the limit | {count} over {max} · won't be sent | |
| `send.tray.too-big` | Tile over the limit | Too big | SR: "{name}, {size}, too big, won't be sent" |
| `send.tray.heic` | HEIC tile | HEIC | Tag only |
| `send.tray.empty` | 0-byte tile | Empty | |
| `send.tray.more` | More than 8 tiles | +{count} | |
| `send.tray.clear` | Tray | Remove all | |
| `send.remove-item` | Tile ✕ | Remove | SR: "Remove {name}" |
| `send.shared` | Android share target launch | Shared from {app} | Without an app name: "Shared" |
| `send.preparing` | Large files being read | Preparing… | |
| `send.reason.connecting` | Room `connecting` | Connecting | Send disabled; typing allowed |
| `send.reason.reconnecting` | Room `reconnecting` | Reconnecting | Send disabled; draft kept |
| `send.reason.alone` | No other device | No one else here | Send disabled |
| `send.reason.empty` | Nothing in the composer | — | No line: the disabled Send button says it (SR: "Nothing to send") |
| `send.as-file` | Text over the limit | Send as file | Replaces Send |
| `send.reason.linking` | Devices present, no link open yet | Connecting to {device} / Connecting to {count} devices | Send enabled; the paste waits (`WAITING`) |
| `send.reason.linking-one` | Picked device not connected | Waits for {device} | Send enabled |
| `send.reason.all-too-big` | Every tile over the limit | Too big · {max} per file | Send disabled |
| `send.reason.offline` | Browser offline | Offline | Send disabled |
| `send.reason.event-ended` | Event ended (host composer) | Ended | Composer is replaced by the ended line; see `event.host.ended-box` |
| `send.leave-draft` | Leave with an unsent draft | Leave and lose the draft? | Buttons `room.leave` / `app.stay` |
| `send.empty` | `empty` | Nothing to send | Rare |
| `send.not-connected` | `not-connected` | Not sent · not connected | |
| `send.no-peers` | `no-peers` | Not sent · nobody here | |
| `send.too-big` | `too-big` | Too big · {max} per file | |
| `send.full` | `full` (event) | Not posted · event full | Events use `event.host.refused-*` |
| `send.failed` | `failed` | Not sent · connection dropped | Button `transfer.retry`; with a device: `transfer.peer-left` |
| `send.failed-many` | Several failures in 1 s | {count} not sent | Assertive, merged |

### transfer

Per device: the package's state word on the board and the trace's lit steps ([15 §3](15-visualisation.md#3-the-room-board)). Per paste: the card's delivery line ([transfer](components/transfer.md)).

| Key | When | Text | Notes |
|---|---|---|---|
| `transfer.device.connecting` | Recipient's link not open | WAITING | Drawing; hollow dashed marker at the chip. SR: "{device}, waiting to connect" |
| `transfer.device.queued` | Behind an earlier send | WAITING | Drawing |
| `transfer.device.busy` | Receiver busy (4 at once, #32) | WAITING | Not a failure; goes next |
| `transfer.device.unreachable` | Link not open after 30 s **(open)** | CAN'T CONNECT | |
| `transfer.device.sending` | Bytes going | SENDING {percent}% | Drawing; floored. SR via `aria-valuetext`: "{sent} of {total}" |
| `transfer.device.sent` | Handed over, no ack (before #32) | SENT | Drawing; hollow solid marker at the package |
| `transfer.arrived` | Ack from one device (#32) | ARRIVED | Drawing, success tone, then settles idle (~0.9 s). Card: "Arrived on {device}". SR polite |
| `transfer.device.no-ack` | No ack 30 s after the last byte **(open)** | SENT | Stays SENT; never upgrades without an ack |
| `transfer.refused-too-big` | Receiver refused, size | Too big for {device} | Card reason |
| `transfer.device.refused-invalid` | Receiver couldn't read it | {device} couldn't read it | |
| `transfer.cancelled-by-receiver` | Receiver cancelled (#41) | Cancelled by {device} | Neutral |
| `transfer.peer-left` | Device left mid-transfer | {device} left | Card reason; the ghost package reads LEFT EARLY. Button `transfer.retry` |
| `transfer.device.dropped` | Channel closed mid-file | FAILED | Drawing, danger tone; the lit steps stay where they stopped. Card: "Dropped at {percent}%" |
| `transfer.failed-word` | Any failure, on the board | FAILED | Drawing |
| `transfer.queued` | No recipient link open yet | Waiting… | Card |
| `transfer.sending` | Outgoing | Sending {percent}% | Card line with a stepped meter. SR polite once: "Sending {name} to {devices}" |
| `transfer.sending-many` | Several files | {done} of {count} files · {percent}% | |
| `transfer.time-left` | Over 10 MB, stable 3 s | {duration} left | |
| `transfer.sent` | Handed to every recipient (before #32) | Sent | Card. With one recipient: "Sent to {device}" |
| `transfer.arrived-all` | Ack from all | {count, plural, one {Arrived on {device}} other {Arrived on all #}} | SR polite, final only |
| `transfer.partly-going` | Some acked, others going | Arrived on {arrived} of {count} · sending | |
| `transfer.arrived-some` | Done; some failed | Arrived on {arrived} of {count} | Plus the first failure's reason |
| `transfer.failed` | Failed on one device | Didn't arrive on {device} | Assertive; button `transfer.retry` |
| `transfer.failed-all` | Failed everywhere | Didn't arrive | Plus the reason; assertive |
| `transfer.cancelled` | You cancelled (#41) | Cancelled · arrived on {arrived} of {count} | {arrived} = 0: "Cancelled" |
| `transfer.room-lost` | Room connection dropped mid-transfer | Stopped · offline | Assertive |
| `transfer.can-retry` | The device is back (#35) | {device} is back | With `transfer.retry` |
| `transfer.backgrounded` | Page hidden mid-transfer, links died | Stopped in the background | |
| `transfer.offline` | Browser offline mid-transfer | Stopped · offline | |
| `transfer.cancel` | ✕ on the card (#41) | Cancel | SR: "Cancel sending {name}" |
| `transfer.cancel-rest` | Delivery details | Cancel the rest | |
| `transfer.cancel-confirm` | ✕ on a card that arrived somewhere | Stop sending to {count} devices? | Buttons "Stop sending" / "Keep sending" |
| `transfer.retry` | Retry button (#41) | Send again | SR: "Send {name} again to {device}" |
| `transfer.retry-waiting` | Retry disabled, device not connected | Waiting for {device} | |
| `transfer.keep-open` | Over 10 MB, no wake lock | Keep this open | Once |
| `transfer.marker-count` | Several pastes on one trace | {count} | Inverse badge on the marker; drawing |

### receive

| Key | When | Text | Notes |
|---|---|---|---|
| `receive.arrived` | Paste arrives | {device} sent {type} | SR polite, batched. Visible as the card header (`timeline.from`) |
| `receive.arrived-many` | Several from one device in 2 s | {count} new from {device} | SR batch |
| `receive.arrived-mixed` | Several from several devices | {count} new | SR batch |
| `receive.while-away` | Back to a hidden tab | — | SR only: "While you were away: {count} pastes from {devices}" |
| `receive.unknown-sender` | Sender not known (before #34) | A device | Replaces `{device}` |
| `receive.unknown-left` | Sender has left | A device that left | Card header |
| `receive.announced` | `file-meta` accepted | {name} · {size} | Card placeholder. SR polite: "{device} is sending {name}, {size}" |
| `receive.receiving-from` | Package state word | RECEIVING {percent}% | Drawing; steps light from the package towards you |
| `receive.receiving` | Chunks arriving | Receiving {percent}% | Card line with a stepped meter. SR via `aria-valuetext`: "{received} of {total}" |
| `receive.batch` | A batch larger than what's arriving | {arrived} of {count} files | |
| `receive.stalled` | No chunk for 15 s **(open)** | Stalled | |
| `receive.damaged` | Bad chunk order or total | Damaged · ask {device} to resend | Stays until dismissed |
| `receive.sender-left` | Link closed mid-file (gap 10, #26) | Didn't arrive · {device} left | Assertive |
| `receive.room-lost` | Socket drop took the link | Didn't arrive · offline | |
| `receive.backgrounded` | Went to the background mid-file | Stopped in the background | |
| `receive.cancelled-by-sender` | Sender cancelled | Cancelled by {device} | |
| `receive.cancelled` | You cancelled | Cancelled | With `app.undo` |
| `receive.refused-too-big` | Over this device's limit | {name} too big · {size} of {max} | Coalesced per sender |
| `receive.rejected` | `readIncomingPaste` rejected (gap 11) | Couldn't show this | Low-key row; no content |
| `receive.title` | Hidden tab while receiving | {percent}% · Paste Deck | Desktop only |

### timeline

| Key | When | Text | Notes |
|---|---|---|---|
| `timeline.title` | Timeline header / sheet header | Timeline | With the count badge (`timeline.count`) |
| `timeline.count` | Header badge | {count} | SR: "{count} pastes" |
| `timeline.latest` | Compact sheet header, one line | {who} sent {type} · {relative} | "You sent a link · 2 min ago" |
| `timeline.session-note` | — | — | Removed: explanation |
| `timeline.empty` | No pastes | Nothing yet | The empty room shows the pairing card instead |
| `timeline.from` | Card header | {device} · {time} | SR: "From {device}, {time}" |
| `timeline.from-you` | Own paste | You → {recipient} · {time} | {recipient}: "Everyone" or a device name |
| `timeline.just-now` / `timeline.minutes-ago` | Times | Just now / {n} min ago | §4 |
| `timeline.show-more` / `timeline.show-less` | Clamped text | Show all / Show less | |
| `timeline.copy` | Primary or menu | Copy | |
| `timeline.open` | Link primary | Open | SR: "Open link to {domain}" |
| `timeline.view` | Images, data files | View | Several images: "View all" |
| `timeline.play` | Video, audio | Play | |
| `timeline.save` | Files and images | Save | |
| `timeline.save-all` | Group card | Save all | |
| `timeline.remove` | Menu | Remove | |
| `timeline.removed` | After Remove | Removed | With `app.undo` |
| `timeline.saved` | Save finished | Saved | Several: "Saved {count}" |
| `timeline.download-started` | `<a download>` | Saving… | |
| `timeline.file-meta` | File card | {size} · {kind} | No extension: "{size} · no file type" |
| `timeline.code-meta` | Code card bar | {language} · {count} lines | |
| `timeline.new-pill` | Scrolled away, new arrival | ↓ {device} sent {type} | SR: "New: {device} sent {type}. Go to it" |
| `timeline.new-pill-many` | Several | ↓ {count} new | |
| `timeline.filter-all` / `-text` / `-code` / `-media` / `-files` | Filter, 10+ pastes | All / Text / Code / Media / Files | |
| `timeline.filtered` | Filter on | {filter} · Show all | |
| `timeline.filter-empty` | No matches | No {filter} | |
| `timeline.capped` | Oldest dropped (#27) | {count} older removed · keeps {max} | |
| `timeline.leave-confirm` | Leave with a non-empty list | Leave and clear the list? | The list is cleared on Leave |
| `timeline.released` | Blob released over the memory limit | No longer on this device | **(open)** |

### preview

| Key | When | Text | Notes |
|---|---|---|---|
| `preview.close` | Viewer | Close | Same everywhere |
| `preview.cant-preview` | Unknown kind | No preview | Save stays available |
| `preview.failed` | Worker or parser threw | Couldn't preview | |
| `preview.code.too-long` | Over the highlighting thresholds | Plain · too long to colour | |
| `preview.code.hidden-characters` | Bidi or zero-width controls | {count} hidden characters | Warning icon; marked in the code |
| `preview.text.whitespace-only` | Whitespace-only text | Only spaces | `text-secondary` |
| `preview.text.truncated` | Text file over 1 MB | First 1 MB | |
| `preview.image.unsupported` | `<img>` error, HEIC | Can't show here | |
| `preview.media.unsupported` | `<video>`/`<audio>` error | Can't play here | |
| `preview.pdf.open` | PDF, desktop | Open | |
| `preview.pdf.hint` | — | — | Removed: explanation (the open-in-new-tab icon says it) |
| `preview.csv.truncated` | CSV over 500 rows | 500 of {count} rows | |
| `preview.file.binary` | Text file that isn't text | Not text | |
| `preview.file.program` | Program extension | Program · .{ext} | Warning icon with `text` colour. SR: "Program file. Only open it if you trust {device}" |
| `preview.file.empty` | 0 bytes | Empty file | |
| `preview.file.no-type` | No extension | No file type | |
| `preview.archive.count` | ZIP listed | {count} items · {size} unpacked | |
| `preview.archive.bomb` | Claimed size / file size > 100 | Expands to {size} | |
| `preview.archive.paths` | `..` or absolute paths | Unsafe paths | |
| `preview.archive.unreadable` | Bad directory | Can't list | |
| `preview.link.http` | `http:` | Not secure | |
| `preview.link.user-info` | `URL.username` set | Real site: {domain} | |
| `preview.save-failed` | Save rejected | Couldn't save | |
| `preview.wrap` / `preview.line-numbers` | Code viewer toggles | Wrap / Line numbers | |
| `preview.image-alt` | Image `alt` | Image from {device}: {name} | |

### event.host

All limits are formatted from `planLimits(plan)`; see [events](components/events.md).

| Key | When | Text | Notes |
|---|---|---|---|
| `event.host.intro` | Start screen | Host an event: people scan once and get everything you post. | The one line under "Host an event"; it says what it is |
| `event.host.create` | Button | Host an event | |
| `event.host.aup-agree` | Under the button | Hosting means you agree to the acceptable-use rules. | Legally required; "acceptable-use rules" links to `/acceptable-use.html` |
| `event.host.bot-check` | Turnstile overlay | Checking you're not a bot | Title and SR name |
| `event.host.bot-check-failed` | Widget error or 403 | Bot check failed | With `app.try-again` |
| `event.host.creating` | Creating | Creating… | |
| `event.host.create-rate-limited` | 429 | Too many events · try again in a minute | |
| `event.host.create-unavailable` | 503 | Events aren't available here | |
| `event.host.create-failed` | 400, 500, network | Couldn't create the event | With `app.try-again` |
| `event.host.save-link-title` | After creating | Save your host link | |
| `event.host.save-link-body` | After creating | The only way back in. It can’t be sent again. | |
| `event.host.link-warning` | Next to the host link, always | Anyone with it can post as you. | Privacy-required; warning icon |
| `event.host.save-link-done` | Checkbox | Saved | Continue enables once copied, shared or ticked |
| `event.host.save-link-continue` | Button | Continue | Disabled until one of the three; no hint line |
| `event.host.host-link` | Panel section | Host link | |
| `event.host.title` | Header | Event | |
| `event.host.connecting` | `connecting` | Connecting… | |
| `event.host.live` | `live` | Live · {count} connected | Count changes at most once a second (M20) |
| `event.host.live-empty` | Live, 0 attendees | Live · 0 connected | |
| `event.host.ended` | `ended` | Ended · {count} connected | |
| `event.host.expiry-live` | Expiry line, live (gap 20) | Deleted {retention} after it ends | |
| `event.host.expiry-ended` | Expiry line, ended | Deleted {relative}, {date} | "Deleted tomorrow, Fri 5 Dec, 14:30" |
| `event.host.expiry-soon` | Under 1 hour left | Deleted in {minutes} min | Warning icon; updates once a minute |
| `event.host.attendee-link` | Panel section | Attendee link | |
| `event.host.qr-label` | Panel QR | QR code for the attendee link | SR |
| `event.host.copy-attendee-link` | Button | Copy | SR: "Copy attendee link" |
| `event.host.share-attendee-link` | Button | Share | |
| `event.host.present` | Panel button | Present | With a `P` key cap |
| `event.host.present-hint` | — | — | Removed: explanation |
| `event.host.live-files-mode` | welcome `files: "live"` | Files are live only. Late joiners miss them. | Warning icon, in the attendee-link section |
| `event.host.posts-title` | Posts column / list header | Your posts | With a count badge |
| `event.host.posts-empty` | No posts yet | Nothing posted yet | |
| `event.host.post-button` | Composer | Post | |
| `event.host.posting` | Post in flight | Posting {percent}% | Card. Drawing: `POSTING {percent}%` for text and live files, `PART {n}/{total}` for stored files; "+{n}" when several are posting |
| `event.host.posted` | Echo received (#30) | Posted | |
| `event.host.refused-word` | Refused post, on the board | REFUSED | Drawing, danger tone, ~3 s |
| `event.host.not-posted` | Card, refused | Not posted | Plus the reason |
| `event.host.shared-live` | Live file, all frames handed over | Shared live · {count} connected | Not "arrived" |
| `event.host.live-file-no-one` | Live mode, 0 attendees, file chosen | Nobody connected · post anyway? | Buttons "Post anyway" / `app.cancel` |
| `event.host.refused-posts-full` | Out of posts | Not posted · no posts left | |
| `event.host.refused-storage-full` | Upload 507 | Not posted · file space full | Text and links still work (the composer keeps them enabled) |
| `event.host.refused-live-full` | Live frames refused | Stopped · live sharing used up | |
| `event.host.refused-too-big` | File over `maxFileSize` | Too big · {max} per file | Before sending |
| `event.host.refused-live-too-big` | Over `maxLiveFileSize` | Too big to share live · {max} | |
| `event.host.refused-post-too-big` | Post too long | Too long · post it as a file | |
| `event.host.refused-rate-limited` | `rate-limited` | Not posted · too fast | |
| `event.host.refused-ended` | `event-ended` or 410 | Not posted · ended | |
| `event.host.refused-not-host` | Upload 403 | Not posted · host link no longer works | |
| `event.host.upload-failed` | Network failed twice, 5xx | Not posted · upload failed | With `app.try-again` |
| `event.host.live-file-stopped` | Closed during live frames | Didn't finish | Share again |
| `event.host.reconnecting` | `reconnecting` | Reconnecting… | |
| `event.host.compose-disabled-reconnecting` | Composer while reconnecting | Reconnecting… | Draft kept |
| `event.host.wrong-host-link` | `not-host` | Host link doesn't match | Action "Open as attendee" |
| `event.host.usage-title` | Panel section | Usage | |
| `event.host.usage-posts` | List row (`PListItem` inline) | Posts · {used} of {max} | Stepped 20-cell meter below |
| `event.host.usage-posts-hint` | — | — | Removed: explanation |
| `event.host.usage-posts-low` | ≥ 90 % | {count, plural, one {# post left} other {# posts left}} | Warning icon |
| `event.host.usage-posts-full` | 100 % | No posts left | |
| `event.host.usage-storage` | Row (stored files) | Storage · {used} of {max} | |
| `event.host.usage-storage-low` | ≥ 90 % | {size} left | |
| `event.host.usage-storage-full` | 100 % | Full · text and links still work | |
| `event.host.usage-live` | Row (live files) | Live sharing · {used} of {max} | |
| `event.host.usage-live-full` | 100 % | Full · text and links still work | |
| `event.host.usage-attendees` | Row | Connected · {count} of {max} | |
| `event.host.usage-attendees-low` | ≥ 90 % | {count} places left | |
| `event.host.usage-attendees-full` | 100 % | Full | |
| `event.host.end` | Controls list | End event… | |
| `event.host.end-confirm-title` | Dialog | End the event? | |
| `event.host.end-confirm-body` | Dialog | Posting stops. Deleted {date}. Can’t be restarted. | {date} = min(now + retention, live expiresAt) |
| `event.host.end-confirm-action` | Button | End event | Focus starts on Cancel |
| `event.host.empty` | Your posts, none yet | Nothing posted yet | |
| `event.host.ended-box` | Replaces the composer after End | Ended. Nothing more can be posted. | Plus the expiry line |
| `event.host.delete` | Controls list, danger row | Delete… | |
| `event.host.delete-confirm-title` | Dialog | Delete the event now? | |
| `event.host.delete-confirm-body` | Dialog | Deletes every post and file now. Can’t be undone. | |
| `event.host.delete-confirm-action` | Destructive button | Delete | Focus starts on Cancel |
| `event.host.leave` | Controls list | Leave | |
| `event.host.leave-confirm-uploading` | Leave while posting | Leave and stop posting? | |
| `event.host.left` | After Leave | Left · still running | Inverse toast. SR: "You left. The event keeps running; open your host link to come back" |
| `event.host.deleted` | Deleted by you | Event deleted | Body `event.host.deleted-body` |
| `event.host.deleted-body` | Under the title | Every post and file is gone. | |
| `event.host.expired` | Time ran out | Event ended | Plus `event.host.deleted-body` |
| `event.host.taken-down` | Admin takedown | Removed for breaking the acceptable-use rules | Link to the rules; required |
| `event.host.not-found` | `unknown-event` | No event at this link | |
| `event.host.another` | Final states | Host another event | |
| `event.host.phone-handoff-title` | Dialog | Post from your phone | |
| `event.host.phone-handoff-body` | Before showing the host QR | Host link. Anyone who scans it can post as you. | Warning icon; button "Show the code" |
| `event.host.phone-handoff-timer` | QR shown | Hides in {seconds} s | |
| `event.host.locker` | Drawing label under the locker chip | Encrypted · kept until it’s deleted | Privacy-required; the deletion time is the expiry line |
| `event.host.locker-ref` | Drawing silkscreen | U2 · LOCKER | `aria-hidden` |
| `event.host.locker-live` | Drawing, live files mode | Files pass through live, not kept | Second line under the locker; hidden in the strip variant |
| `event.host.locker-gone` | Drawing, expired | Deleted · nothing kept | |
| `event.host.chip-you` / `event.host.chip-host` | Host chip on the board | YOU / HOST | Host's own screen: YOU; projector and attendees: HOST |
| `event.host.presenter-cta` | Projector heading | Scan to get everything I share | `<h1>` |
| `event.host.presenter-count` | Projector | {count} connected | At most once a second |
| `event.host.presenter-waiting` | Count 0 | 0 connected | Same pattern as the host status |
| `event.host.presenter-full` | At `maxAttendees` | Full | |
| `event.host.presenter-latest` | Projector | Latest · {title} · {relative} | |
| `event.host.presenter-no-posts` | No posts | Nothing posted yet | |
| `event.host.presenter-ended` | Ended | Ended · deleted {date} | |
| `event.host.presenter-gone` | Expired/deleted | Event ended | |
| `event.host.presenter-hint` | Hidden after 5 s | P to close · F full screen | Keys, not a sentence |
| `event.host.presenter-qr-label` | Projector QR | QR code for this event's link | SR |

### event.attendee

| Key | When | Text | Notes |
|---|---|---|---|
| `event.attendee.title` | Header | Event | |
| `event.attendee.connecting` | `connecting` | Connecting… | |
| `event.attendee.loading-history` | `items` decrypting | Loading… | SR when done: "{count} posts" |
| `event.attendee.empty` | No posts | Nothing posted yet | |
| `event.attendee.live` | `live` | Live · {count} connected | 0 attendees: "Live" |
| `event.attendee.ended` | `ended` | Ended | Count hidden after the end **(open)** |
| `event.attendee.expiry-live` | Expiry line, live | Deleted {retention} after it ends | Lock icon |
| `event.attendee.expiry-ended` | Ended | Deleted {relative}, {date} | |
| `event.attendee.expiry-soon` | Under 1 hour left | Deleted in {minutes} min | Warning icon; updates once a minute |
| `event.attendee.privacy` | Under the strip | End-to-end encrypted | Privacy-required |
| `event.attendee.new-post` | `item` | New post: {type} | SR polite, batched |
| `event.attendee.new-posts-pill` | Scrolled away | ↑ {count, plural, one {# new post} other {# new posts}} | |
| `event.attendee.download` | File waiting | Download | SR: "Download {name}, {size}" |
| `event.attendee.downloading` | Downloading and decrypting | Downloading {percent}% | Card, stepped meter. SR via `aria-valuetext`: "{received} of {total}" |
| `event.attendee.decrypting` | — | — | Removed: explanation (one meter covers download and decryption) |
| `event.attendee.saved` | After download | Saved | |
| `event.attendee.download-gone` | 404 (gap 18) | Deleted | |
| `event.attendee.download-network` | Network error | Download stopped | Action `app.try-again` |
| `event.attendee.download-damaged` | Wrong size or decrypt failure | Damaged · can't open | |
| `event.attendee.live-file-arriving` | Live file arriving | Receiving {percent}% | |
| `event.attendee.live-file-failed` | Live file stalled/broken | Didn't arrive | Live files can't be fetched again |
| `event.attendee.live-file-missed` | Live file in history | Shared live, not kept | |
| `event.attendee.capped` | More posts than kept (#27) | Newest {count} | |
| `event.attendee.undecryptable-some` | Some items fail to decrypt | {count, plural, one {# post} other {# posts}} couldn't be opened | |
| `event.attendee.wrong-key` | Nothing decrypts (gap 17) | Can't open · incomplete link | |
| `event.attendee.reconnecting` | `reconnecting` | Reconnecting… | |
| `event.attendee.full` | `event-full` | Full · try again soon | Action `app.try-again` |
| `event.attendee.expired` | Time ran out | Event ended | Body `event.attendee.gone-body` |
| `event.attendee.deleted` | Deleted by host (gap 19) | This event was deleted | Body `event.attendee.gone-body` |
| `event.attendee.gone-body` | Under the deleted/expired title | Files you saved are still on this device. | |
| `event.attendee.taken-down` | Takedown | Removed for breaking the acceptable-use rules | Required |
| `event.attendee.not-found` | `unknown-event` | No event at this link | |
| `event.attendee.report` | Menu and footer | Report this event | Required |
| `event.attendee.report-hint` | Footer, under the report link | Opens your email app with this event’s id only. | Privacy-required (says what is sent) |
| `event.attendee.report-email-subject` | `mailto:` subject | Report: Paste Deck event {id} | |
| `event.attendee.report-email-body` | `mailto:` body | Event id: {id}\n\nWhat's wrong with this event?\n\n(If you want us to see what was posted, you can paste the full link you were given.) | "us" allowed here (rule 11) |
| `event.attendee.leave` | Menu | Leave | |
| `event.attendee.left` | After Leave | Left the event | SR only |

### settings

| Key | When | Text | Notes |
|---|---|---|---|
| `settings.title` | Settings; gear button name | Settings | |
| `settings.section.device` / `.appearance` / `.sound` / `.remembered` / `.about` | Section headers | This device / Appearance / Sound / Remembered / About | |
| `settings.device-name` | Name field label | Name | |
| `settings.device-name-hint` | — | — | Removed: explanation |
| `settings.name-count` | Counter from 30 characters | {count}/{max} | {max} = 40 |
| `settings.name-reset` | Saved blank | Back to {device} | |
| `settings.name-saved` | Saved | Saved | Needs `rename` (#35) to reach the room |
| `settings.name-saved-later` | — | — | Removed: explanation (same "Saved") |
| `settings.theme` | Theme control | Theme | |
| `settings.theme.mono` | Option (default) | Mono | Black and white; follows light/dark |
| `settings.theme.phosphor` | Option | Phosphor | Dark only |
| `settings.theme.amber` | Option | Amber | Dark only |
| `settings.theme.paper` | Option | Paper | Light only |
| `settings.theme.hue` | Option | Signature colour | Shows the hue swatches |
| `settings.theme.follows` / `.dark-only` / `.light-only` | Value shown on a theme row | Light / dark · Dark only · Light only | |
| `settings.colour` | Row shown with Signature colour | Colour | Opens the 12 hue swatches |
| `settings.scheme` | Light/dark control | Light / Dark / System | Disabled with a fixed-scheme theme (Phosphor, Amber, Paper); the row then shows the theme's scheme |
| `settings.scheme-system` / `-light` / `-dark` | Options | System / Light / Dark | |
| `settings.style` / `settings.appearance-match` / `settings.appearance-signature` / `settings.style-hint` | — | — | Removed: no skins |
| `settings.accent` | Hue swatches (Signature colour only) | Colour | **(open)** British or US spelling |
| `settings.accent-system` / `settings.accent-signature` | — | — | Removed: no skins |
| `settings.hue.red` … `settings.hue.rose` | Swatch names (0–330° in 30° steps) | Red / Orange / Amber / Lime / Green / Teal / Cyan / Blue / Indigo / Violet / Pink / Rose | Also the colour word in `peer.default-name` |
| `settings.sound` | Switch | Sound on arrival | |
| `settings.sound-hint` | — | — | Removed: explanation |
| `settings.haptics` | Switch (Android) | Vibrate on arrival | Only where `navigator.vibrate` exists |
| `settings.last-room` | Row | Last room | |
| `settings.last-room-sub` | Row value | {code} · {relative} | |
| `settings.forget` | Button | Forget | |
| `settings.forgotten` | After Forget | Forgot {code} | With `app.undo` |
| `settings.no-last-room` | Nothing remembered | None | |
| `settings.forget-all` | Privacy page button, confirm action | Forget everything | |
| `settings.forget-all-confirm` | Dialog | Reset name, last room and settings on this device? | Buttons `settings.forget-all` / `app.cancel` |
| `settings.forgot-all` | Confirmed | Reset · now {device} | |
| `settings.no-storage` | `localStorage` throws | Settings won't be kept | |
| `settings.privacy` | Section and page title | Privacy | |
| `settings.privacy-lead` | Privacy page lead | Pastes go straight to the other devices, encrypted. If a direct connection isn't possible, they pass through a relay, still encrypted end to end; the relay can't read them. Nothing is stored. | Privacy text, on its own page (behind a tap). Events table under it ([settings](components/settings.md)) |
| `settings.version` | About | Version {version} | |

## 7. Checking it

- A Vitest test keeps a `MESSAGES` table (`src/content/messages.ts`, Phase 2) in step with this catalogue: every key used exists, no key is unused, and no **Removed** key is used.
- A lint check fails on banned words in message text (rule 6 list, "Oops", "!", "(s)", "...").
- A length check flags visible strings over 60 characters outside the privacy and legal keys (`event.host.locker`, `event.host.link-warning`, `event.host.aup-agree`, `event.attendee.report-*`, `room.nothing-kept`, `settings.privacy-lead`, `peer.relayed-detail`).
- Limits in messages are only ever variables; a test renders `send.limit` and `event.host.usage-*` with a changed plan and expects the new numbers.

## Open questions

1. **Decimal MB** (#28): change `MAX_SEND_BYTES` and `plans.ts` sizes to decimal multiples so "100 MB" is exact.
2. **Per-file or total send limit** (#28): decides `send.limit` and `send.over-limit`.
3. **Spelling** in the UI: British ("colour") as in the docs, or US.
4. **Localisation:** English only for now; keys and ICU plurals keep the door open. Uppercase state words need a per-locale check (`text-transform` is wrong for some scripts).
5. **Attendee count** shown to attendees after the event ends.
6. Timeouts for `peer.cant-connect` (3 attempts or 30 s?) and `transfer.device.unreachable` (30 s?), pending retry limits in `mesh.ts`.
