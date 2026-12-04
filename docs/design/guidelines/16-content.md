# Content and message catalogue

**Status:** Phase 1 draft, December 2026. Extends the Voice section of [principles](10-principles.md#voice). States are cited from the [state inventory](../research/01-state-inventory.md) as "(inventory §n)"; "gap n" is inventory §7.

Every string the app shows has a key here. Component specs refer to keys, not text. When a spec needs a string that isn't here, add it here first.

## 1. Voice rules

Write like a calm person standing next to the user (principles, Voice).

| # | Rule | Do | Don't |
|---|---|---|---|
| 1 | **Plain.** Everyday words. | "Couldn't reach Pixel 8" | "Peer connection failed" |
| 2 | **Specific.** Say what, which, how big, how long. | "Too big: 100 MB per file" | "File too large" |
| 3 | **Name the device.** Use `{device}`, not "the other device" or "peer". | "Arrived on MacBook" | "Delivered" |
| 4 | **Say what happened, then the next step.** Failures: what failed, why if known, what to do. | "Pixel 8 left before the file finished. Send again?" | "Transfer failed" |
| 5 | **Only say what's true** (principle 3). "Sent" = handed over; "Arrived" only after an acknowledgement (#32); "Direct" only when measured (#36). | "Sent" | "Delivered" before it is |
| 6 | **Say whether anything happened.** After a refusal, say "Nothing was sent" or what *was* sent. | "Sent to iPad. Pixel 8 wasn't connected yet." | "Partial failure" |
| 7 | **No jargon.** Never in UI text: WebRTC, peer, socket, WebSocket, ICE, STUN, TURN, data channel, Durable Object, R2, token, hash, 4xx/5xx codes, "payload", "client". Use: device, room, connection, relay, link. | "Through a relay" | "TURN fallback" |
| 8 | **Sentence case** for everything: titles, buttons, menu items, labels. Proper names keep their capitals (Paste Deck, iPhone, Wi-Fi). See §3 for the one **(open)** exception. | "Create a room" | "Create A Room" |
| 9 | **No exclamation marks.** No "Oops", "Whoops", "Uh-oh", "Sorry", "Success", "Error:", "Please". | "Couldn't copy." | "Oops! Something went wrong!" |
| 10 | **Short.** Status words 1–3 words. Messages ≤ 2 sentences. Buttons are verbs (Send, Copy, Save, Try again), never "OK" or "Yes" when a verb fits. | "End event" / "Cancel" | "OK" / "No" |
| 11 | **Ellipsis "…"** (one character) only for: work in progress ("Sending…"), and a button or menu item that opens a further step before acting ("End event…", "Delete…"). | "Connecting…" | "Connecting..." (three dots) |
| 12 | **Address the user as "you"**, the app as "Paste Deck" (never "we", except in the privacy text where it means the people who run it). | "You can rejoin from the start screen." | "We couldn't…" |
| 13 | **Calm about relays and limits.** A relay isn't a failure; a limit isn't a punishment. | "Connected through a relay. Still private: it's encrypted end to end." | "Warning: slow mode" |
| 14 | **Never put received content in system text** (titles, alerts, notifications) beyond the sender's device name and the content type, except where the user asked to see it. | Tab title "2 new · Paste Deck" | Tab title with the pasted text |

### Words

| Use | Not |
|---|---|
| room | session, channel, space |
| device, this device | peer, client, node, endpoint |
| send / sent | emit, push, upload (rooms) |
| post / posted (events) | send (events), publish |
| arrived | delivered, received successfully |
| save (a file) | download (rooms); events: **Download** is right, it really comes from the server |
| connected, connecting, reconnecting | online, handshake, negotiating |
| relay, through a relay | TURN, server, fallback |
| link | URL (except in the address bar sense) |
| four words, room code | passphrase, key, PIN |
| host link, attendee link | admin link, token, secret |
| event | broadcast, stream |
| deleted | purged, expired (as a verb in UI text; "expired" is fine as a state word only in code) |

## 2. Numbers, sizes, times and variables

| Kind | Rule | Examples |
|---|---|---|
| **Sizes** | **Decimal** units (1 MB = 1,000,000 bytes) so limits read round, **(open, #28)**. ≤ 3 significant digits; one decimal under 10. Unit once in ranges. Exact bytes only under 1 KB. | "4.2 MB", "84 MB", "1.2 GB", "980 KB", "512 bytes"; "2.1 of 4.2 MB" |
| **Limits** | From `MAX_SEND_BYTES` and `shared/plans.ts`, formatted. Never typed into a string. If #28 keeps binary limits (100 MiB), show "100 MB" only if the limit is exactly 100,000,000 bytes; otherwise the honest "104.9 MB". | "Up to 100 MB per file" |
| **Counts** | Digits always (not "three"). Thousands separator from the locale. | "37 connected", "1,204 posts" |
| **Plurals** | `Intl.PluralRules` with ICU-style messages: `{count, plural, one {# file} other {# files}}`. Never "file(s)". | "1 file", "3 files" |
| **Relative time (past)** | < 1 min "Just now"; < 60 min "{n} min ago"; today "{HH:mm}"; yesterday "Yesterday, {HH:mm}"; older: date. Locale time format. | "Just now", "12 min ago", "14:30" |
| **Relative time (future)** | `Intl.RelativeTimeFormat`, `numeric: "auto"`; under 1 hour in minutes; under 48 hours in hours; else date. Always pair with the absolute date for deletions. | "in 23 hours (Fri 5 Dec, 14:30)" |
| **Durations** | Whole units from the plan value. | "24 hours", "7 days" |
| **Percent** | Only for screen readers and when size is unknown. Visible progress uses sizes. | SR: "45 percent" |
| **Keys and shortcuts** | Per platform: ⌘ on Apple, Ctrl elsewhere; written "⌘V" / "Ctrl+V". | "Press ⌘C to copy" |

**Variables used in the catalogue**

| Variable | Meaning | Source |
|---|---|---|
| `{device}` | A device's name ("Pixel 8", "MacBook"); "this device" for yourself | `src/room/device.ts`, #35; Settings device name |
| `{devices}` | A list: "iPad and Pixel 8", "iPad, Pixel 8 and 2 others" (`Intl.ListFormat`, max 2 names then "and {n} others") | |
| `{count}`, `{n}` | A number, with a plural rule | |
| `{size}`, `{max}`, `{received}`, `{total}` | Sizes, formatted as above | `formatBytes` |
| `{name}` | A file name, middle-truncated keeping the extension ("very-long-na…me.pdf") | |
| `{code}` | Room code, four words with spaces | `shared/roomCode.ts` |
| `{time}`, `{date}`, `{relative}` | Times, as above | |
| `{retention}` | `retentionAfterEnd` as a duration | `shared/plans.ts` |
| `{type}` | Paste type as a noun phrase: "text", "a link", "code", "an image", "a file" | |
| `{seconds}`, `{percent}` | Numbers | |
| `{host}` | The site's host name | `location.host` |

## 3. Wording per skin

Same meaning everywhere; only these conventions differ. Components get the right variant through the key's per-skin override (`key@ios`) where listed.

| Convention | ios | android | mac | windows | signature |
|---|---|---|---|---|---|
| Settings entry | "Settings" | "Settings" | "Settings…" in the app menu, ⌘, | "Settings" | "Settings" |
| Close a sheet that edits | "Cancel" (leading) / "Done" (trailing) | Back arrow + "Save" when needed; otherwise no button | "Cancel" / "Done" | "Cancel" / "Save" | as family |
| Close a viewer | "Done" | Back arrow (SR "Close") | "Close", Esc | "Close", Esc | as family |
| Confirm a destructive action | Action sheet: destructive verb, then "Cancel" | Dialog: "Cancel" then verb, text buttons | Dialog: verb + "Cancel" | Dialog: verb (primary) + "Cancel" | as family |
| Capitalisation | Sentence case. **(open)** Apple's HIG uses title case for alert and action-sheet buttons ("End Event"); we keep sentence case unless testing shows it reads as foreign | Sentence case (Material 3) | Sentence case; **(open)** title case in menus ("Copy Link") as macOS does | Sentence case (Fluent) | Sentence case |
| Menu items that ask before acting | — | — | Trailing "…" ("Delete…") | Trailing "…" | as family |
| Context menu / more button name | "More" (SR), ⋯ | "More options" (SR), ⋮ | Right-click menu; ⋯ "More" | Right-click; ⋯ "More options" | as family |
| Save a file | "Save" → share sheet ("Save to Files") | "Save" | "Save…" (opens picker) | "Save as…" | as family |
| Transient status | Inline on the item | Snackbar text + one action ("Send again") | Inline + footer status | Inline + InfoBar title/message | as family |
| Colour scheme option | "Automatic" | "System default" | "Auto" | "Use system setting" | "Automatic" |
| Keyboard hints | — (hidden without a keyboard) | — | ⌘ symbols | Ctrl+ | by device |

## 4. Accessibility text

- Visible text is the accessible name unless a row's Notes give **SR:** text. Use SR text when the visible text depends on layout (icons, a dot, a number alone) or when a live-region announcement needs more context.
- **Polite** live region: arrivals, delivery, the start and end of a transfer (never percentages), posts. **Assertive**: failures and refusals only.
- Batch announcements: polite messages within a **2 s** window are merged into one ("3 new pastes from Pixel 8"); the rules are in [17 §4.3](17-accessibility-performance.md#43-rate-limiting-and-batching).
- Never announce attendee counts as they change; never announce every percent.

## 5. Catalogue

Key format: `<area>.<name>`. `<area>` is one of [app](#app), [pairing](#pairing), [room](#room), [peer](#peer), [send](#send), [transfer](#transfer), [receive](#receive), [timeline](#timeline), [preview](#preview), [event.host](#eventhost), [event.attendee](#eventattendee), [settings](#settings). `<name>` is kebab-case and may have **one** extra dotted group (`send.reason.alone`, `preview.archive.bomb`). Names follow the inventory's state names or `SendResult` values. The room connection (socket) states are `room.*`, never `app.*`. A per-skin variant adds `@skin` (`settings.scheme-system@android`). "Was" in Notes gives today's text (inventory §5). **(no spec yet)** marks a key for an inventory state that no component spec shows yet.

### app

| Key | When | Text | Notes |
|---|---|---|---|
| `app.name` | Everywhere; page title; start screen heading | Paste Deck | Was "Paste Deck" (`RoomPicker.vue:4`). The room code is never put in the title ([shell](components/shell.md)) |
| `app.title-new` | Tab hidden, new arrivals (inventory §6 "arrival you notice") | {count} new · Paste Deck | Never the content (rule 14). Cleared when the tab is visible |
| `app.offline` | `offline` event (inventory §2.9, #37) | You're offline. Paste Deck reconnects when you're back. | Retries pause. Was "Connection lost. Reconnecting…" |
| `app.reload` | Button when stuck after resume | Reload | |
| `app.drop-no-room` | Dragging over the start screen | Join or create a room first, then drop it here. | Drop refused |
| `app.drop-not-connected` | Dragging while the room isn't connected | Not connected to the room yet. Try again in a moment. | Drop refused |
| `app.leave-mid-transfer` | Leave, back or close while files move either way (analogues A13) | {count, plural, one {# file is} other {# files are}} still on their way to {devices}. Leave and stop them? | Buttons `app.leave-anyway` / `app.stay`. The one Leave confirmation when files are moving (shell.md). `beforeunload` shows the browser's own text |
| `app.leave-anyway` | Confirmation button | Leave and stop | |
| `app.stay` | Confirmation button | Stay | |
| `app.copied` | Clipboard write succeeded | Copied | SR: "Copied to clipboard". Inline for 2 s (M16). Was "Copied" (`RoomBar.vue:18`, `EventBar.vue:43`) |
| `app.copy-failed` | Clipboard write rejected (inventory §2.9, gap 22) | Couldn't copy. It's selected: press {shortcut} to copy it. | Touch: "Couldn't copy. Touch and hold to copy it." The text or link is selected in a read-only field. Was `alert("Error copying")` (card) and nothing (links) |
| `app.clipboard-read-denied` | Paste chip, `clipboard.read*()` rejected (inventory §2.9, #31) | Paste Deck can't read your clipboard. Paste with {shortcut}, or touch and hold the field and choose Paste. | Inline under the field, no `alert`. Was `alert({browser error})` (`TextUploader.vue:36`) |
| `app.clipboard-empty` | Paste chip, clipboard empty | Your clipboard is empty. | |
| `app.bad-room-link` | `roomFromHash` null (inventory §2.6, §6 "why a link didn't open") | That link doesn't have a room code in it. Type the four words instead. | Was: nothing (start screen) |
| `app.bad-event-link` | `eventFromHash` null | That event link is incomplete. Scan the QR code again, or ask for the whole link. | Was: nothing |
| `app.expand` / `app.collapse` | Composer expand handle; a sheet's grabber used as a button (13 §5) | Expand / Collapse | |
| `app.shortcuts` | Keyboard shortcuts overlay (`?`) | Keyboard shortcuts | |
| `app.acceptable-use` | Start screen, attendee footer and menu, Settings | Acceptable use | Links to `/acceptable-use.html`. Was "Acceptable use" |
| `app.undo` | After Remove, Forget, Cancel | Undo | Available for 10 s and paused while focused or hovered (17 §1, WCAG 2.2.1) |
| `app.close` / `app.cancel` / `app.done` / `app.try-again` | Generic | Close / Cancel / Done / Try again | Close and Done per skin (§3) |
| `app.more` | ⋯ / ⋮ button | More | SR per skin, §3 |

### pairing

| Key | When | Text | Notes |
|---|---|---|---|
| `pairing.intro` | Start screen (inventory §2.6) | Send text, links, photos and files between any two devices. Nothing is stored. | Was "Send text and code between your devices. Put them in the same room: create one here, then join it from the other device with the same four words." |
| `pairing.create` | Start screen primary; full-room action | Create a room | Was "Create a room" |
| `pairing.scan` | Scan button (#38) | Scan a code | Only when a camera exists |
| `pairing.type` | Start screen | Type the words | Opens code entry |
| `pairing.code-title` | Code entry heading | Type the four words | Was "Or join one" |
| `pairing.code-label` | Code field label | Room code | SR: "Room code, four words". New (field had only a placeholder) |
| `pairing.code-placeholder` | Code field | maple river tiger cloud | Was the same |
| `pairing.code-hint` | Under the code field | The four words are shown on the other device, under its QR code. | |
| `pairing.join` | Join button | Join | Was "Join" |
| `pairing.code-invalid` | Not a room code (inventory §2.6 "code typed, invalid") | That isn't a room code. Room codes are four words, like maple river tiger cloud. | Assertive. Was "That isn't a room code. A room code is four words, like maple river tiger cloud." |
| `pairing.code-incomplete` | Join with fewer than four words | A room code has four words. You have {count}. | |
| `pairing.code-too-many` | More than four words (a pasted sentence) | A room code has four words. You have {count}. | |
| `pairing.code-unknown-word` | A word not in the list | “{word}” isn't one of the words. Did you mean {suggestion}? | Without a close word: "“{word}” isn't one of the words. Check the spelling." |
| `pairing.event-link` | Event link pasted into the code field | That's an event link. | Button `pairing.open-event` |
| `pairing.open-event` | Button | Open the event | |
| `pairing.check-words` | Typed a valid code nobody is in | Nobody's here yet. Check the four words match the other screen. | Added to the pairing view |
| `pairing.rejoin` | Last room remembered (inventory §6, Q1, #37) | Rejoin | SR: "Rejoin {code}, last used {relative}". Secondary line `pairing.rejoin-when` |
| `pairing.rejoin-when` | Under Rejoin | {code} · last used {relative} | |
| `pairing.rejoin-empty` | Rejoined, no one there (inventory §6 "last room empty") | Nobody's here yet. On your other device, open Paste Deck and tap Rejoin, or scan this code. | Same view as the pairing view |
| `pairing.forget` | ✕ on the Rejoin card | Forget {code} | SR name |
| `pairing.forgotten` | After Forget | Forgot {code}. | With `app.undo` |
| `pairing.waiting-title` | Empty room = pairing view (inventory §2.1 "connected, alone") | Waiting for another device | No spinner forever: the ripple stops (M4) |
| `pairing.waiting-body` | Pairing view | Scan this code with the other device's camera, or type these four words in Paste Deck there. | |
| `pairing.who-can-join` | Under the four words | Only devices with these four words can join. | [15 §2.5](15-visualisation.md#25-privacy-made-visible) |
| `pairing.qr-label` | Room QR (#38) | QR code for this room | SR. The words next to it are read separately |
| `pairing.code-readout` | The four words | {code} | SR: words separated by spaces so they're read as words |
| `pairing.copy-link` | Pairing view, room menu | Copy link | Was "Copy link" (`RoomBar.vue:18`) |
| `pairing.share-link` | Pairing view, room menu, `navigator.share` available | Share link | |
| `pairing.copied` | Copy link succeeded | Link copied | Inline 2 s or snackbar (`status`) |
| `pairing.share-text` | Share sheet text | Join my Paste Deck room: {code} | The link is added by the share sheet |
| `pairing.read-aloud` | Enlarged (read-aloud) view | Read these out, or let them scan. | |
| `pairing.scan-hint` | Scanner open | Point your camera at the QR code on the other device. | |
| `pairing.scan-loading` | Decoder chunk loading | Getting the scanner ready… | |
| `pairing.camera-why` | Before the permission prompt | Paste Deck uses the camera only to read the QR code. Nothing is recorded. | |
| `pairing.camera-denied` | Camera permission refused | Paste Deck can't use the camera. Allow it in {settings}, or type the four words. | {settings}: "Settings › Safari › Camera" on iOS, "this site's settings" elsewhere |
| `pairing.camera-failed` | `NotReadableError`, `OverconstrainedError` | The camera didn't start. Another app may be using it. | |
| `pairing.scan-not-room` | QR isn't for Paste Deck | That QR code isn't for a Paste Deck room. | Keeps scanning |
| `pairing.joined` | First other device joins (analogues A2) | {device} joined. You can send now. | On the device that waited; SR polite |
| `pairing.joined-other` | Joined a room with devices in it | {count, plural, one {You're in with {device}.} other {You're in with {device} and # others.}} | On the device that joined; SR polite |
| `pairing.install-hint` | iOS Safari, not installed | Add Paste Deck to your Home Screen to open it faster next time. | Shown once |
| `pairing.install-steps` | Install overlay | 1. Tap Share. 2. Tap Add to Home Screen. 3. Open Paste Deck from your Home Screen. | |
| `pairing.install-note` | Install overlay | Do it while you're in this room: the Home Screen app keeps its own memory, so it won't know this room otherwise. | |
| `pairing.install` | `beforeinstallprompt` (Android, desktop Chromium) | Install Paste Deck | Room menu, Settings |

### room

| Key | When | Text | Notes |
|---|---|---|---|
| `room.code-label` | Room header or sidebar | {code} | SR: "Room {code}". Was `{room code}` (`RoomBar.vue:11`) |
| `room.connecting` | `connecting` (inventory §2.1), after 1.5 s | Connecting to the room… | Was "Connecting…" |
| `room.connecting-slow` | No `welcome` after 8 s | Still connecting. Check your Wi-Fi or mobile data. | With `room.try-now` |
| `room.try-now` | Button | Try now | Resets the backoff. New (gap 2) |
| `room.reconnecting` | `reconnecting` (inventory §2.1, gap 3) | Connection lost. Trying again in {seconds} s. | Countdown not announced; the state is, once per outage. Was "Connection lost. Reconnecting…" |
| `room.reconnecting-long` | After attempt 4 | Still can't reach the room (tried {attempt} times). Trying again in {seconds} s. | |
| `room.transfers-stopped` | Socket dropped while files moved (inventory §1.1, gap 3) | Files that were on their way stopped. You can send them again once you're back. | Banner line; the cards say `transfer.room-lost` |
| `room.reconnected` | `welcome` after reconnecting | Back in the room. | SR polite; visible 2 s |
| `room.resumed` | Tab back from the background with a closed socket (inventory §2.9, #37) | Reconnecting after Paste Deck was in the background… | iOS suspends connections in background tabs |
| `room.resume-stuck` | Socket still opening 8 s after resume (WebKit bug, PR §7) | Paste Deck is stuck reconnecting. Reload to rejoin {code}. | Button `app.reload` |
| `room.refused-busy` | 429 per-IP limit (gap 1, #25) | Too many connections from this network right now. Trying again in {seconds} s. | One retry after 60 s. Needs the client to tell 429 from a drop (shell.md, open). Was "Connection lost. Reconnecting…" |
| `room.refused-origin` | 403 origin (gap 1) | This page can't open rooms. Open Paste Deck at {host}. | No retry |
| `room.full` | `room-full` (inventory §2.1) | This room is full: {max} devices at most. Ask someone to leave it, or create a new room. | Action `pairing.create`. {max} from `worker/roomLogic.ts:5`, move to `shared/` **(open)**. Was "This room is full. Create a new one." |
| `room.leave` | Room menu | Leave | Was "Leave" |
| `room.left` | `closed` by Leave (inventory §2.1) | Left the room | SR only (the view changes). Was "Left the room" |
| `room.nothing-kept` | Room menu → About this room | Nothing is stored. Pastes go straight to the other devices, encrypted; if a direct connection isn't possible, they pass through a relay that can't read them. The room is gone when the last device leaves. | Framing §1 wording |

### peer

| Key | When | Text | Notes |
|---|---|---|---|
| `peer.this-device` | Your own row (inventory §2.2 "peer identity") | You | SR: "{device}, this device". New (you had no avatar) |
| `peer.you-are` | Your own row, Settings | You are known as {device} in rooms. | |
| `peer.change` | Button on your own row | Change | Opens the name field |
| `peer.default-name` | Name generated once per device | {colour} {kind} | "Teal Mac", "Amber iPhone", "Green Android", "Rose iPad", "Indigo Windows PC". Colour from `settings.hue.*`, kind from the UA (`src/room/device.ts`). Duplicates get " 2" ([presence](components/presence.md)). Was "iPhone", "Android", … |
| `peer.unnamed` | A device that sends no name (older clients) | Unnamed device | **(no spec yet)**. Was "Unnamed device" |
| `peer.connecting` | In room, link not open (inventory §2.2) | Connecting… | SR: "{device}, connecting". Was tooltip "{name} (connecting…)" |
| `peer.slow` | One attempt running for 15 s (M5) | Still connecting… | With `peer.help` |
| `peer.connected` | Link open, direct/relayed unknown (before #36) | Connected | Was the code's "direct" (gap 7) |
| `peer.direct` | `getStats()` says host/srflx pair (#36) | Direct | SR: "{device}, connected directly" |
| `peer.direct-detail` | Device details | Connected directly. Pastes go straight to {device}, encrypted. | |
| `peer.relayed` | Relay candidate pair (#36) | Relayed | Neutral, never a warning colour |
| `peer.relayed-detail` | Device details; first relayed link in a session | Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end. | From principles, Voice |
| `peer.retrying` | Link failed, retrying (inventory §2.2, gap 6) | Trying again ({attempt} of 3)… | Distinct from first connect |
| `peer.cant-connect` | 3 attempts failed, ~30 s **(open)** (gap 6, X3) | Can't reach {device} | Reason `peer.no-relay` or `peer.blocked`; action `peer.help` |
| `peer.no-relay` | Can't reach, room had no relay (inventory §2.1 "STUN only", gap 5) | Your networks don't allow a direct connection, and no relay is available right now. | |
| `peer.blocked` | Can't reach, relay available | Couldn't reach {device}. One of the networks may be blocking it. | |
| `peer.help` | Link next to the status (analogues A12) | Why? | Opens the troubleshoot sheet |
| `peer.fix-no-relay` | Troubleshoot sheet | Try putting both devices on the same Wi-Fi, or turn Wi-Fi off on the phone to use mobile data. | |
| `peer.fix-blocked` | Troubleshoot sheet | Work and school networks sometimes block direct connections. Try another network, or a phone hotspot. | |
| `peer.fix-vpn` | Troubleshoot sheet | If either device uses a VPN, try turning it off for a moment. | |
| `peer.last-seen` | Our socket is reconnecting (inventory §2.2 "all links dropped") | Waiting for the room… | Avatars stay, greyed |
| `peer.reconnecting` | Their socket dropped, within the grace (#35) | Reconnecting… | |
| `peer.joined` | `peer-joined` (inventory §2.1) | {device} joined | SR polite. Was: nothing |
| `peer.joined-many` | Several joins within the 2 s window | {devices} joined | SR polite |
| `peer.left` | `peer-left` (inventory §2.2) | {device} left | SR polite. Was: nothing |
| `peer.returned` | Same device back after a drop (#35) | {device} is back | **(no spec yet)**: presence keeps the avatar during the grace instead (`peer.reconnecting`). Today it returns as a new device (gap 4) |
| `peer.add-device` | Sidebar row, (+) | Add a device | Opens the room QR |
| `peer.count` | Sidebar header | Devices · {count} of {max} | |
| `peer.full` | 8 devices: sidebar line instead of the QR | Room full: {max} devices, the most a room can hold. | |

### send

`SendResult` values map to `send.empty`, `send.not-connected`, `send.no-peers`, `send.too-big`, `send.full` and `send.failed`. The composer prevents most of them before sending; when one still comes back (a race) it shows in the reason line ([composer](components/composer.md)). `sent` has no composer text: the card shows `transfer.*`. In events, the `event.host.*` refusals are used instead.

| Key | When | Text | Notes |
|---|---|---|---|
| `send.composer-label` | Composer `form` name | Send | Events: `event.host.post-button` |
| `send.placeholder` | Composer, empty (inventory §2.3 "composing") | Paste or type… | With a fine pointer: "Paste, type or drop files…". Was "Paste or Write text..." / "paste or write code..." |
| `send.type-text` / `send.type-formatted` / `send.type-code` / `send.type-files` | `typePicker` fallback (inventory §2.3) | Text / Formatted / Code / Files | Was tabs "Text", "Images", "Files", "Code" |
| `send.detected.link` | Draft is one link (#39) | Link to {domain} | Link chip |
| `send.detected.code` | Code detected, high confidence | Detected {language} code | |
| `send.detected.formatted` | Rich text pasted | Kept the formatting. Paste as plain text: {shortcut} | Button "Use plain text" |
| `send.suggest.code` | Code, medium confidence | Looks like code. Send as code? | Buttons "Send as code", "Keep as text" |
| `send.suggest.formatted` | Two or more Markdown markers | This looks like Markdown. Show it formatted? | Buttons "Format it", "Keep as text" |
| `send.language` | Code language chip (#40) | {language} | SR: "Language: {language}. Change" |
| `send.language.unknown` | Detector unsure | Plain text | Same label as timeline and previews |
| `send.formatted.literal` | HTML, images or tables in formatted text | HTML, images and tables are sent as plain text. | |
| `send.code.hidden` | Bidi or zero-width characters in code | This code has {count} hidden characters that can change how it reads. They're marked. | Same markers as [previews](components/previews.md) |
| `send.code.no-highlight` | Draft over the highlighting thresholds ([previews](components/previews.md#code)) | Too long to colour here. It's sent exactly as it is. | |
| `send.size.near` | Text over 75 % of the limit | {size} of {max} | Warning icon |
| `send.size.text-over` | Text over the 200 KB message limit (inventory §2.3 "too-big") | Too long for one paste: {size} of {max}. Send it as a file instead? | Button "Send as file". {max} from `transfer/protocol.ts:18`. Was "Too big to send. Nothing was sent" |
| `send.paste` | Paste chip (touch, empty field) | Paste | |
| `send.add` | Attach button | Add photos or files | SR for [+] |
| `send.button` | Send button | Send | With files: "Send {count}". SR: "Send {count} files to {recipient}". Was "Emit" |
| `send.recipient-label` | Recipient chip (#33) | Send to | SR: "Send to: {recipient}" |
| `send.recipient-everyone` | Default recipient | Everyone | |
| `send.recipient-one` | One device picked | To: {device} only | |
| `send.recipient-sole` | Everyone chip when only one other device | {device} | |
| `send.recipient-everyone-except` | Everyone, some can't connect | Everyone except {device} (can't connect) | |
| `send.recipient-gone` | Picked device left (decision 3) | {device} left. Send to everyone instead? | Send disabled until the user picks. Button `send.recipient-use-everyone`. Never widens to everyone silently |
| `send.recipient-use-everyone` | Button | Send to everyone instead | One tap |
| `send.drop.everyone` | Drop overlay | Drop to send to everyone | |
| `send.drop.device` | Dragging over a device | Drop to send to {device} | |
| `send.drop.unreachable` | Dragging over a device whose link isn't open | {device} isn't connected yet | Drop refused |
| `send.drop.folder` | Folder dropped | Folders can't be sent. Drop the files inside it. | |
| `send.limit` | Attachments tray (inventory §2.3 "choosing files") | Up to {max} per file | Was "Max {size}" ("Max 95.37 MB"). Per file vs total **(open, #28)** |
| `send.tray.summary` | Tray footer | {count, plural, one {# file} other {# files}} · {size} | Counts only what will be sent. Was "{n} files totaling {size}" |
| `send.over-limit` | Some items over the limit (inventory §2.3 "over the size limit") | {count, plural, one {# file is} other {# files are}} over {max} and won't be sent. | Was "You have exceeded the limit of {size}. Some file(s) will be skipped" |
| `send.tray.too-big` | Tile over the limit (#28) | Too big: {max} per file. This one is {size}. | SR: "{name}, {size}, too big, won't be sent". Was "Skipped" |
| `send.tray.heic` | HEIC tile | HEIC photo: it may not preview on Windows or Android, but it can still be saved. | Info, not a warning |
| `send.tray.empty` | 0-byte tile | Empty file (0 bytes) | |
| `send.tray.more` | More than 8 tiles | +{count} more | |
| `send.tray.clear` | Full tray list | Remove all | |
| `send.remove-item` | Remove button on a tile | Remove | SR: "Remove {name}". Was "Remove file"/"Remove image" |
| `send.shared` | Android share target launch | Shared from another app | |
| `send.preparing` | Large files being read | Preparing… | |
| `send.reason.connecting` | Room `connecting` (gap 21) | Joining the room… You can write now and send when it's ready. | Send disabled |
| `send.reason.reconnecting` | Room `reconnecting` | Reconnecting to the room. Your draft is safe. | Send disabled |
| `send.reason.alone` | Connected, no other device | No other device here yet. Open this room on another device to send. | Send disabled |
| `send.reason.linking` | Devices present, no link open yet | {count, plural, one {Connecting to {device}…} other {Connecting to # devices…}} | Send enabled; the paste waits |
| `send.reason.linking-one` | Picked device not connected | Connecting to {device}. It'll send as soon as it's connected. | Send enabled |
| `send.reason.all-too-big` | Every tile over the limit | Nothing here can be sent: each file must be {max} or less. | Send disabled |
| `send.reason.offline` | Browser offline | You're offline. Your draft is safe; send when you're back online. | Send disabled |
| `send.leave-draft` | Leave with an unsent draft | Leave the room? Your unsent draft will be lost. | Buttons `room.leave` / `app.stay` |
| `send.empty` | `empty` (inventory §2.3) | Nothing to send yet. Type or paste something first. | Rare: Send is disabled when empty. Was "Nothing to send" |
| `send.not-connected` | `not-connected` (inventory §2.3) | Nothing was sent: this device isn't connected to the room yet. | Was "Not connected. Nothing was sent" |
| `send.no-peers` | `no-peers` (inventory §2.3) | Nothing was sent: no other device is connected. Open the room on another device first. | Was "No other devices are connected yet. Nothing was sent" |
| `send.too-big` | `too-big`, file (inventory §2.3) | Too big: {max} per file. Nothing was sent. | Caught before sending where possible (W3). Was "Too big to send. Nothing was sent" |
| `send.full` | `full` (inventory §2.3 "full (event)") | Nothing was posted: this event has no room for more posts or files. | Events use `event.host.refused-posts-full` or `-storage-full` instead. Was "This event is full: no room for more posts or files. Nothing was sent" |
| `send.failed` | `failed` (inventory §2.3) | The connection dropped before everything was sent. Send again? | With a device: `transfer.peer-left`. Was "The connection dropped. Not everything was sent" |
| `send.failed-many` | Several failures within a second (17 §4.3) | {count} things couldn't be sent. See the list. | Assertive, merged |

### transfer

Per device (badges on recipient avatars, rows in the delivery details):

| Key | When | Text | Notes |
|---|---|---|---|
| `transfer.device.connecting` | Recipient listed, link not open (inventory §2.2) | Connecting to {device}… | The paste waits for it |
| `transfer.device.queued` | Behind an earlier send to this device | Waiting for earlier files to finish | |
| `transfer.device.busy` | Receiver said `busy` (4 at once, #32) | {device} is receiving other files. This one goes next. | Not a failure; sent automatically |
| `transfer.device.unreachable` | Link not open after 30 s **(open)**, or can't connect (#36) | Couldn't connect to {device}. | Reason `peer.no-relay` when the room has no relay |
| `transfer.device.sending` | Bytes going to this device | {sent} of {total} | SR via `aria-valuetext` only |
| `transfer.device.sent` | Handed over, no ack (final before #32) | Sent to {device} | Only "handed over" (rule 5) |
| `transfer.arrived` | Ack from one device (#32) | Arrived on {device} | SR polite |
| `transfer.device.no-ack` | No ack 30 s after the last byte **(open)** | Sent, but {device} hasn't confirmed it. | |
| `transfer.refused-too-big` | Receiver refused, size (inventory §2.4 "file refused silently", #32) | {device} didn't take it: over its {max} limit. | Not retried |
| `transfer.device.refused-invalid` | Receiver couldn't read it (#32) | {device} couldn't read it. Send it again? | |
| `transfer.cancelled-by-receiver` | Receiver cancelled (#41) | {device} cancelled it. | Neutral, not an error |
| `transfer.peer-left` | Device left mid-transfer (inventory §2.2 "peer left") | {device} left before it finished. Send again? | From principles, Voice |
| `transfer.device.dropped` | Data channel closed mid-file (inventory §2.3 "failed") | The connection to {device} dropped at {percent} %. | |

Per paste (the card's status line):

| Key | When | Text | Notes |
|---|---|---|---|
| `transfer.queued` | No recipient link open yet, or behind another send (inventory §2.4, #32) | {count, plural, one {Waiting for {device}…} other {Waiting for # devices…}} | |
| `transfer.sending` | Outgoing (inventory §2.3 "sending") | Sending to {devices} · {percent} % | SR polite once at start: "Sending {name} to {devices}". Was ProgressBar's bare numbers |
| `transfer.sending-many` | Several files | {done} of {count} files · {percent} % | Was ProgressBar's bare numbers (`ProgressBar.vue:7,23`) |
| `transfer.time-left` | Over 10 MB, stable estimate for 3 s (both directions) | about {duration} left | |
| `transfer.sent` | Handed to every recipient (before #32) | Sent to {devices} | Replaced by `transfer.arrived*` once #32 exists. Was "Sent" |
| `transfer.arrived-all` | Ack from all (analogues A8) | {count, plural, one {Arrived on {device}} other {Arrived on all # devices}} | SR polite, final state only |
| `transfer.partly-going` | Some acked, others still going | Arrived on {arrived} of {count} · still sending | |
| `transfer.arrived-some` | Done; some acked, at least one failed (gap 9, #24) | Arrived on {arrived} of {count} devices | Plus the first failure's reason |
| `transfer.failed` | Failed on one device | Didn't arrive on {device}. Send again? | Assertive |
| `transfer.failed-all` | Failed on every device | Didn't arrive on any device. | Plus the reason; assertive |
| `transfer.cancelled` | You cancelled (#41) | Cancelled. Arrived on {arrived} of {count} before that. | {arrived} = 0: "Cancelled. Nothing arrived." |
| `transfer.room-lost` | Room connection dropped mid-transfer (gap 3, #23) | Lost the connection to the room, so sending stopped. Send again once you're back. | Assertive |
| `transfer.can-retry` | The device is back (#35) | {device} is back. Send again? | |
| `transfer.backgrounded` | Page hidden mid-transfer, links died (#37) | Stopped when Paste Deck went to the background. Keep it open until sending finishes. | |
| `transfer.offline` | Browser offline mid-transfer | You went offline. Send again when you're back online. | |
| `transfer.cancel` | ✕ on the card (#41) | Cancel | SR: "Cancel sending {name}" |
| `transfer.cancel-rest` | Delivery details | Cancel the rest | |
| `transfer.cancel-confirm` | ✕ on a card that arrived somewhere | Stop sending to the {count} devices still waiting? It has already arrived on {arrived}. | Buttons "Stop sending", "Keep sending" |
| `transfer.retry` | Retry button (#41) | Send again | SR: "Send {name} again to {device}" |
| `transfer.retry-waiting` | Retry disabled, device not connected | Send again when {device} is connected | |
| `transfer.keep-open` | Over 10 MB, no wake lock (PR §7) | Keep Paste Deck open and the screen on until this finishes. | Once |

### receive

| Key | When | Text | Notes |
|---|---|---|---|
| `receive.arrived` | Paste arrives (inventory §2.4 "text/code arrives", "file arrived") | {device} sent {type} | SR polite, batched. With a file: "{device} sent {name}". Visible as the card's sender line (`timeline.from`) |
| `receive.arrived-many` | Several from one device within the 2 s window | {count} new from {device} | SR batch |
| `receive.arrived-mixed` | Several from several devices | {count} new pastes from {n} devices | SR batch |
| `receive.while-away` | Back to a hidden tab | While you were away: {count} pastes from {devices} | SR polite summary (17 §4.3) |
| `receive.unknown-sender` | Sender not known (before #34) | A device | Replaces `{device}` |
| `receive.announced` | `file-meta` accepted (inventory §2.4 "file announced") | {device} is sending {name} | SR polite: adds ", {size}". Was name + bar |
| `receive.receiving-from` | State word under the sender's avatar | Sending you a file | |
| `receive.receiving` | Chunks arriving (inventory §2.4 "file arriving") | Receiving · {received} of {total} | Was "{percent}%" (`IncomingTransfers.vue:28`) |
| `receive.batch` | A batch larger than what's arriving now | {device} is sending {count} files · {arrived} of {count} arrived | Needs the batch field ([timeline](components/timeline.md)) |
| `receive.stalled` | No chunk for 15 s **(open)** | Nothing from {device} for a while. Still waiting. | |
| `receive.damaged` | Out-of-order chunk, too much data, wrong total (inventory §2.4 "file failed") | {name} arrived damaged. Ask {device} to send it again. | Stays until dismissed, not 5 s. Was "Didn't arrive" |
| `receive.sender-left` | Link closed mid-file (inventory §2.4 "file abandoned", gap 10, #26) | {name} didn't arrive: {device} disconnected before it finished. | Assertive. Was: row stuck at its last percent |
| `receive.room-lost` | Socket drop took the link (#23) | Lost the connection to the room before {name} finished. | |
| `receive.backgrounded` | This device went to the background mid-file (#37) | Stopped when Paste Deck went to the background. Ask {device} to send it again. | |
| `receive.cancelled-by-sender` | Sender cancelled (#41) | {device} cancelled {name}. | |
| `receive.cancelled` | You cancelled (#41) | Cancelled {name}. | With `app.undo` |
| `receive.refused-too-big` | Over this device's limit (inventory §2.4 "file refused silently") | {device} tried to send {name} ({size}), over the {max} limit. | Coalesced per sender. Sender sees `transfer.refused-too-big` |
| `receive.rejected` | `readIncomingPaste` or control message rejected (inventory §2.4 "paste rejected", gap 11) | {device} sent something Paste Deck can't show. | Low-key row in the timeline; no content |
| `receive.title` | Hidden tab while receiving | {percent} % · Paste Deck | Desktop only |

### timeline

| Key | When | Text | Notes |
|---|---|---|---|
| `timeline.session-note` | Top of the list, always | Only pastes sent while this device is here show up. Nothing is stored. | Replaced by `timeline.capped` once pastes are dropped |
| `timeline.empty` | No pastes, peers present (inventory §2.5 "empty") | Nothing here yet. Paste, drop or type below. It goes to everyone in the room. | Was blank. Empty room shows the pairing view instead |
| `timeline.from` | Card meta (#34) | {device} · {time} | SR: "From {device}, {time}" |
| `timeline.from-you` | Own paste (inventory §6 "history of what I sent") | You → {recipient} · {time} | {recipient}: `send.recipient-everyone` or a device name |
| `timeline.just-now` / `timeline.minutes-ago` | Times | Just now / {n} min ago | §2 rules |
| `timeline.show-more` / `timeline.show-less` | Clamped text in a card | Show all / Show less | Was "...." after 200 chars |
| `timeline.copy` | Primary or menu | Copy | Was title "copy paste" |
| `timeline.open` | Link primary; viewer for other kinds | Open | SR: "Open link to {domain}". Was title "open link" |
| `timeline.view` | Image and data files | View | |
| `timeline.play` | Video and audio | Play | |
| `timeline.save` | Files and images | Save | Skin variants §3 |
| `timeline.save-all` | Group card | Save all | |
| `timeline.remove` | Menu | Remove from list | |
| `timeline.removed` | After Remove | Removed | With `app.undo` |
| `timeline.saved` | `showSaveFilePicker` finished | Saved {name} | Several: "Saved {count} files" |
| `timeline.download-started` | `<a download>` (can't confirm) | Download started | Several: "Downloads started" |
| `timeline.file-meta` | File card | {size} · {kind} | Was "{file name}, {size}" |
| `timeline.new-pill` | Scrolled away, new arrival (adaptation §3) | New: {device} sent {type} | Arrow per direction; SR: "New: {device} sent {type}. Go to it" |
| `timeline.new-pill-many` | Several | {count} new | |
| `timeline.filter-all` / `timeline.filter-text` / `timeline.filter-code` / `timeline.filter-media` / `timeline.filter-files` | "Show" filter, 10+ pastes (inventory §2.5 "has pastes") | All / Text and links / Code / Images and video / Files | Was "All", "Images", "Text", "Code", "Files" |
| `timeline.filtered` | Filter on | Showing {filter} · Show all | |
| `timeline.filter-empty` | Filter with no matches | No {filter} yet | |
| `timeline.capped` | Oldest dropped (inventory §2.5 "oldest dropped", gap 12, #27) | {count, plural, one {# older paste was} other {# older pastes were}} removed from this list. It keeps the newest {max}. | Was: nothing |
| `timeline.leave-confirm` | Leave with a non-empty list (inventory §2.5 "list kept across rooms", #27) | Leave the room? The pastes here will be cleared from this device. | Decision: the list is cleared on Leave |
| `timeline.released` | File blob released over the memory limit (17 §6.6) | No longer on this device. Ask {device} to send it again. | **(open)** product change |

### preview

| Key | When | Text | Notes |
|---|---|---|---|
| `preview.close` | Viewer (inventory §2.5 "full view open") | Close | iOS "Done" (§3). Was ✕ |
| `preview.cant-preview` | Unknown kind | No preview for this file. Save it to open it. | |
| `preview.failed` | Worker or parser threw | Couldn't show this preview. Save the file to open it. | |
| `preview.code.too-long` | Over the highlighting thresholds (fixtures "Large") | Too long to colour. Showing plain text. | |
| `preview.code.hidden-characters` | Bidi or zero-width controls (fixtures "Hostile") | This code contains hidden characters that change how it reads. They're marked. | Warning icon + text |
| `preview.text.whitespace-only` | Whitespace-only text (fixtures "Plain") | Only spaces and line breaks | `textSecondary` |
| `preview.text.truncated` | Text file over 1 MB | Showing the first 1 MB. Save it to see everything. | |
| `preview.image.unsupported` | `<img>` error: HEIC in Chrome/Firefox (fixtures finding 4), corrupt data | This browser can't show this image. Save it to open it. | Card and viewer |
| `preview.media.unsupported` | `<video>`/`<audio>` error | Can't play this here. Save it to open it. | |
| `preview.pdf.open` | PDF, desktop | Open | |
| `preview.pdf.hint` | Under Open | Opens in a new tab | |
| `preview.csv.truncated` | CSV over 500 rows | Showing 500 of {count} rows. Save it to see everything. | |
| `preview.file.binary` | Text file that isn't text | This file isn't text, so there's nothing to show. | |
| `preview.file.program` | Program extension (`invoice.pdf.exe`) | Program file (.{ext}). Only open it if you trust {device}. | Card and viewer; warning icon with `text` colour |
| `preview.file.empty` | 0 bytes | Empty file | |
| `preview.file.no-type` | No extension | No file type | |
| `preview.archive.count` | ZIP listed | {count} items, {size} unpacked | |
| `preview.archive.bomb` | Claimed size / file size > 100 | Expands to {size} | |
| `preview.archive.paths` | `..` or absolute paths | Contains paths that point outside the folder | |
| `preview.archive.unreadable` | Bad or over-limit directory | Can't list what's inside. | |
| `preview.link.http` | `linkUrl` gives `http:` | Not secure (http) | |
| `preview.link.user-info` | `URL.username` set | This link has a user name before the address. The site is {domain}. | |
| `preview.save-failed` | Save rejected (not a cancel) | Couldn't save. Try again. | |
| `preview.wrap` / `preview.line-numbers` | Code viewer toggles | Wrap lines / Line numbers | |
| `preview.image-alt` | Image `alt` | Image from {device}: {name} | Without a file name: "Image from {device}" |

### event.host

All limits are formatted from `planLimits(plan)`; see [events](components/events.md).

| Key | When | Text | Notes |
|---|---|---|---|
| `event.host.intro` | Start screen (inventory §2.6) | Sharing with an audience? Host an event: people scan a QR code and get everything you post, even if they join late. It's encrypted on your device and deleted {retention} after the event ends. | Was "Sharing with an audience? Host an event: attendees scan a QR code and get everything you post, even if they join late. It's encrypted in your browser and deleted 24 hours after the event." |
| `event.host.create` | Button | Host an event | Was "Host an event" |
| `event.host.aup-agree` | Under the button | Hosting means you agree to the acceptable-use rules. | "acceptable-use rules" links to `/acceptable-use.html`. Was the same |
| `event.host.bot-check` | Turnstile overlay (inventory §2.6) | Checking you're not a bot | Title and SR name. Was aria-label "Checking you're not a bot" |
| `event.host.bot-check-failed` | Widget error or 403 | The bot check didn't pass. Try again. | Was the same (`App.vue:147`) |
| `event.host.creating` | Creating | Creating… | Was "Creating…" |
| `event.host.create-rate-limited` | 429 | You've created several events in the last minute. Try again in a minute. | Was "Couldn't create the event. Try again in a minute." |
| `event.host.create-unavailable` | 503 | Hosting events isn't available on this site. | |
| `event.host.create-failed` | 400, 500, network | Couldn't create the event. Check your connection and try again. | Was "Couldn't create the event. Try again in a minute." |
| `event.host.save-link-title` | After creating | Save your host link | |
| `event.host.save-link-body` | After creating | This link is the only way to post to and manage this event. There are no accounts, so it can't be recovered if you lose it. | |
| `event.host.link-warning` | Next to the host link, always | Keep it private: anyone with this link can post and delete the event. Never show it on a projector. | Was "Keep the link in your address bar private: anyone with it can post here." |
| `event.host.save-link-done` | Continue button | I've saved it | **(open)** |
| `event.host.host-link` | Panel ⑦ | Host link | |
| `event.host.title` | Panel ① | Your event | Was "Your event" |
| `event.host.connecting` | `connecting` (inventory §2.7) | Connecting… | Was "Connecting…" |
| `event.host.live` | `live` | Live · {count} connected | Was "Live · {n} watching" |
| `event.host.live-empty` | Live, 0 attendees | Live · waiting for people to join | |
| `event.host.ended` | `ended` | Ended · {count} connected | Was "Ended · {n} watching" |
| `event.host.expiry-live` | Expiry line, live (gap 20) | Kept until {retention} after you end it (by {date} at the latest) | Was "Everything here is deleted {date}." (read as already scheduled) |
| `event.host.expiry-ended` | Expiry line, ended | Everything is deleted {relative}, {date} | Was "Everything here is deleted {date}." |
| `event.host.attendee-link` | Panel ⑤ | Attendee link | Was "Attendee link" |
| `event.host.qr-label` | Panel QR | QR code for the attendee link | SR. Was aria-label "QR code of the attendee link" |
| `event.host.copy-attendee-link` | Button | Copy | SR: "Copy attendee link". Was "Copy"/"Copied" |
| `event.host.present` | Button | Present | Shortcut hint "P" |
| `event.host.live-files-mode` | welcome `files: "live"` (stage 7) | Files are shared live: only people connected when you post them get them, and they aren't kept. Text and links are kept. | Was "Files are shared live only: they reach people connected when you send them, and aren't kept for later." |
| `event.host.post-button` | Composer | Post | Room composer says Send |
| `event.host.posting` | Post in flight (inventory §2.7 "posting") | Posting… | Files add " {percent} %" |
| `event.host.posted` | Echo received (#30) | Posted | Replaces "Sent" for events |
| `event.host.shared-live` | Live file, all frames handed over | Shared live with {count} connected | Not "arrived": attendees don't acknowledge |
| `event.host.live-file-no-one` | Live mode, 0 attendees, file chosen | No one is connected, so no one will get this file. Post it anyway? | Buttons "Post anyway" / `app.cancel` |
| `event.host.refused-posts-full` | `too-many-posts` or `full` by count (inventory §2.3, §2.7) | Not posted: this event has used all {max} posts. | Was "No more posts fit in this event." |
| `event.host.refused-storage-full` | Upload 507 | Not posted: this event's {max} of file space is used. Text and links still work. | Was "This event is full: no room for more posts or files. Nothing was sent" |
| `event.host.refused-live-full` | Live frames refused `too-big` (stage 7) | Stopped: this event has shared its {max} of live files. Text and links still work. | Today shown as "That post was too big for the event." |
| `event.host.refused-too-big` | File over `maxFileSize`, or 413 | Too big: events take files up to {max}. | Before sending. Was "Too big to send. Nothing was sent" |
| `event.host.refused-live-too-big` | File over `maxLiveFileSize` | Too big to share live: up to {max} per file. | |
| `event.host.refused-post-too-big` | Encrypted post over the limit, or `too-big` for a post | Too long to post. Split it, or post it as a file. | Was "That post was too big for the event." |
| `event.host.refused-rate-limited` | `rate-limited` | Not posted: you're posting too fast. Wait a moment and try again. | Was "Posting too fast. Wait a moment and try again." |
| `event.host.refused-ended` | `event-ended` or upload 410 (gap 16) | Not posted: the event has ended. | Was "This event has ended, so nothing more can be posted." and "The connection dropped. Not everything was sent" (410) |
| `event.host.refused-not-host` | Upload 403 | Not posted: this link can't post to the event any more. Open your host link again. | Was "The connection dropped. Not everything was sent" |
| `event.host.upload-failed` | Network failed twice, 5xx | Not posted: the upload didn't finish. Try again. | Was "The connection dropped. Not everything was sent" |
| `event.host.live-file-stopped` | Connection closed during live frames | Didn't finish: people connected got part of it at most. Share it again. | |
| `event.host.reconnecting` | `reconnecting` (inventory §2.7) | Reconnecting… | Was "Reconnecting…" |
| `event.host.compose-disabled-reconnecting` | Composer while reconnecting (gap 21) | Reconnecting to your event. Your draft is safe. | Also the description of the disabled End and Delete |
| `event.host.wrong-host-link` | `not-host` (inventory §2.7) | This host link doesn't match this event. Check you opened the whole link. | Action "Open as attendee". Was "This host link isn't valid for this event." |
| `event.host.usage-title` | Panel ⑥ | Usage | |
| `event.host.usage-posts` | Row | Posts: {used} of {max} | Hint `event.host.usage-posts-hint` |
| `event.host.usage-posts-hint` | Row hint | Files count as posts | |
| `event.host.usage-posts-low` | ≥ 90 % | {count, plural, one {# post left} other {# posts left}} | Warning icon |
| `event.host.usage-posts-full` | 100 % | No posts left | |
| `event.host.usage-storage` | Row (stored) | File space: {used} of {max} | Needs `storageUsed` (events, Engineering needs) |
| `event.host.usage-storage-full` | 100 % | File space full | |
| `event.host.usage-live` | Row (live mode) | Live sharing: {used} of {max} | |
| `event.host.usage-live-full` | 100 % | Live sharing used up | |
| `event.host.usage-attendees` | Row | Connected: {count} of {max} | |
| `event.host.usage-attendees-full` | 100 % | Full: new people can't join until someone leaves | |
| `event.host.end` | Button | End event… | Was "End event" (no confirmation) |
| `event.host.end-confirm-title` | `confirm` | End the event? | |
| `event.host.end-confirm-body` | `confirm` | You can't post after this, and it can't be restarted. Everything already posted stays until {date}, then it's deleted. | {date} = min(now + retention, live expiresAt) |
| `event.host.end-confirm-action` | Button | End event | |
| `event.host.delete` | Button | Delete… | Was "Delete now" |
| `event.host.delete-confirm-title` | `confirm` | Delete everything now? | |
| `event.host.delete-confirm-body` | `confirm` | Every post and file is deleted for everyone, now. People with the link will see that you deleted it. This can't be undone. | Was `confirm("Delete every post and file in this event now? This can't be undone.")` |
| `event.host.delete-confirm-action` | Destructive button | Delete | |
| `event.host.leave` | Button | Leave | Was "Leave" |
| `event.host.leave-confirm-uploading` | Leave while posting | A file is still being posted. Leave and stop it? | |
| `event.host.left` | After Leave (inventory §2.7 "closed") | Left the event. It's still running; open your host link to come back. | Was "Left the event" |
| `event.host.deleted` | Deleted by you (gap 19) | You deleted this event. Nothing from it is kept. | Needs the reason in the expired record (#30) |
| `event.host.expired` | Time ran out (inventory §2.7 "expired") | This event has ended and everything in it was deleted. | Was "This event's resources have expired." |
| `event.host.taken-down` | Admin takedown | This event was removed for breaking the acceptable-use rules. | Link to the rules |
| `event.host.not-found` | `unknown-event` | There's no event at this link. It may have been deleted more than 30 days ago. | {30 days} from `EXPIRED_RECORD_MS`. Was "This event doesn't exist." |
| `event.host.another` | Action on final states | Host another event | |
| `event.host.phone-handoff-title` | "Post from your phone" | Post from your phone | |
| `event.host.phone-handoff-body` | Before showing the host QR | Scan this with your phone to post from it. Only do this on a screen nobody else can see. | Hides after 60 s |
| `event.host.locker` | Signature stage: the store ([15 §3.8](15-visualisation.md#38-event-mode-the-stage)) | Encrypted · kept until it's deleted | The deletion time is the expiry line |
| `event.host.presenter-cta` | Presenter ⓐ | Scan to get everything I share | `<h1>` |
| `event.host.presenter-count` | Presenter ⓒ | {count} connected | Updated at most once a second |
| `event.host.presenter-waiting` | Count 0 | Waiting for people to join | |
| `event.host.presenter-full` | At `maxAttendees` | Full for now | |
| `event.host.presenter-latest` | Presenter ⓓ | Latest: {title} · {relative} | |
| `event.host.presenter-no-posts` | No posts | Nothing posted yet | |
| `event.host.presenter-ended` | Ended | The event has ended. Everything stays until {time}. | |
| `event.host.presenter-gone` | Expired/deleted | This event has ended and everything was deleted. | |
| `event.host.presenter-hint` | Fades after 5 s | P to close · F full screen | |
| `event.host.presenter-qr-label` | Presenter QR | QR code for this event's link | SR |

### event.attendee

| Key | When | Text | Notes |
|---|---|---|---|
| `event.attendee.title` | Header (inventory §2.8) | Event | Was "Event" |
| `event.attendee.connecting` | `connecting` | Connecting… | Was "Connecting…" |
| `event.attendee.loading-history` | `items` decrypting (inventory §2.8 "live, history loading") | Loading earlier posts… | SR when done: "{count} posts". With a count in welcome: "Loading {count} posts…" |
| `event.attendee.empty` | No posts | Nothing posted yet. New posts appear here as soon as the host shares them. | |
| `event.attendee.live` | `live` | Live · {count} connected | Was "Live · {n} watching" |
| `event.attendee.ended` | `ended` (inventory §2.8) | Ended | Was "Ended · {n} watching" (count hidden for attendees after the end **(open)**). Announced with `event.attendee.expiry-ended` |
| `event.attendee.expiry-live` | Expiry line, live (gap 20) | Kept until {retention} after the event ends (by {date} at the latest) | Was "Everything here is deleted {date}." |
| `event.attendee.expiry-ended` | Ended | Everything here is deleted {relative}, {date} | Was "Everything here is deleted {date}." |
| `event.attendee.expiry-soon` | Ended, < 1 hour left | Deleted in {minutes} min. Download what you need now. | Warning icon; updates once a minute |
| `event.attendee.privacy` | Post details; Signature stage ([15 §2.5](15-visualisation.md#25-privacy-made-visible)) | Encrypted on the host's device. The server stores it but can't read it. | The deletion time is the expiry line |
| `event.attendee.new-post` | `item` (inventory §2.8 "new post") | New post: {type} | SR polite, batched ("{count} new posts"); visible as the card |
| `event.attendee.new-posts-pill` | Scrolled away | {count, plural, one {# new post} other {# new posts}} | Arrow ↑ |
| `event.attendee.download` | File waiting (inventory §2.8) | Download | SR: "Download {name}, {size}". Was "Download" |
| `event.attendee.downloading` | Downloading and decrypting | {received} of {total} | SR via `aria-valuetext`. Was a percent |
| `event.attendee.decrypting` | Label by the download bar | Decrypting on this device… | One bar covers download and decryption ([events](components/events.md)) |
| `event.attendee.download-gone` | 404 (gap 18) | This file has been deleted. | Was "Try again" |
| `event.attendee.download-network` | Network error | Download stopped. Check your connection and try again. | Action `app.try-again`. Was "Try again" |
| `event.attendee.download-damaged` | Wrong size or chunk fails to decrypt | This file is damaged or the link is incomplete, so it can't be opened. | Was "Try again" |
| `event.attendee.live-file-arriving` | Live file arriving (stage 7) | Receiving live… {received} of {total} | |
| `event.attendee.live-file-failed` | Live file stalled/broken (stage 7) | Didn't arrive. Live files can't be downloaded again: ask the host to share it again. | Was "Didn't arrive" |
| `event.attendee.live-file-missed` | Live file in history (`missed`) | Shared live before you joined, and not kept. Ask the host to share it again. | Was "Shared live, not kept" |
| `event.attendee.capped` | More posts than kept (gap 12, #27) | Showing the newest {count} posts. Older ones aren't shown on this device. | Shouldn't happen once #27 keeps `maxPosts` |
| `event.attendee.undecryptable-some` | Some items fail to decrypt | {count, plural, one {# post} other {# posts}} couldn't be opened. | |
| `event.attendee.wrong-key` | Items exist, none decrypt (gap 17) | This link can't open this event's posts. It may be incomplete: scan the QR code again or ask for the whole link. | Was: an empty event |
| `event.attendee.reconnecting` | `reconnecting` | Reconnecting… | Was "Reconnecting…" |
| `event.attendee.full` | `event-full` (inventory §2.8) | This event is full right now. Try again in a few minutes. | Action `app.try-again`. Was "This event is full. Try again later." The count isn't known before welcome, so no number |
| `event.attendee.expired` | `expired`, time ran out (inventory §2.8) | This event has ended and everything in it was deleted. | Was "This event's resources have expired." |
| `event.attendee.deleted` | Deleted by host (gap 19) | The host deleted this event. Nothing from it is kept. | Needs the reason (#30) |
| `event.attendee.taken-down` | Takedown (gap 19) | This event was removed for breaking the acceptable-use rules. | |
| `event.attendee.not-found` | `unknown-event` (inventory §2.8) | There's no event at this link. It may have ended and been deleted a while ago. | Was "This event doesn't exist." |
| `event.attendee.report` | Menu/footer (inventory §2.8 "report") | Report this event | Was "Report this event" |
| `event.attendee.report-hint` | Under the report link | Opens your email app. Only the event's id is included. | |
| `event.attendee.report-email-subject` | `mailto:` subject | Report: Paste Deck event {id} | Was the same |
| `event.attendee.report-email-body` | `mailto:` body | Event id: {id}\n\nWhat's wrong with this event?\n\n(If you want us to see what was posted, you can paste the full link you were given.) | Was the same. "us" is allowed here (rule 12) |
| `event.attendee.leave` | Menu | Leave | Was "Leave" |
| `event.attendee.left` | After Leave | Left the event | SR only. Was "Left the event" |

### settings

| Key | When | Text | Notes |
|---|---|---|---|
| `settings.title` | Settings (inventory §2.9); gear button name | Settings | Was "Settings". mac: "Settings…" in menus (§3) |
| `settings.section.device` / `settings.section.appearance` / `settings.section.sound` / `settings.section.remembered` / `settings.section.about` | Section headers | This device / Appearance / Sound / Remembered on this device / About | |
| `settings.device-name` | Name row and field label | Name | |
| `settings.device-name-hint` | Under the field | Other devices in a room see this name. | |
| `settings.name-count` | Counter from 30 characters | {count}/{max} | {max} = 40 (`shared/signaling.ts:12`); input stops there |
| `settings.name-reset` | Saved blank | Back to {device}. | |
| `settings.name-saved` | Saved while in a room | Saved. {devices} now see you as {device}. | Needs `rename` (#35) |
| `settings.name-saved-later` | Saved outside a room | Saved. Rooms will see the new name. | |
| `settings.style` | Appearance control (Q6) | Style | |
| `settings.appearance-match` | Option | Match this device | |
| `settings.appearance-signature` | Option | Signature | |
| `settings.style-hint` | Under Style | Match this device looks like the rest of your {platform}. Signature is Paste Deck's own look. | {platform}: iPhone, Android, Mac or PC |
| `settings.scheme` | Light/dark control | Colours | Replaces "Dark Mode" + "Off"/"On" (gap 24) |
| `settings.scheme-system` | Option | Automatic | Per skin (§3): `@android` "System default", `@mac` "Auto", `@windows` "Use system setting" |
| `settings.scheme-light` / `settings.scheme-dark` | Options | Light / Dark | |
| `settings.accent` | Accent swatches | Accent | Twelve named swatches, not a slider. **(open)** British or US spelling in UI |
| `settings.accent-system` | First swatch, native skins | System | Hidden in Signature |
| `settings.accent-signature` | Note in Signature | Signature uses your colour everywhere. | |
| `settings.hue.red` / `settings.hue.orange` / `settings.hue.amber` / `settings.hue.lime` / `settings.hue.green` / `settings.hue.teal` / `settings.hue.cyan` / `settings.hue.blue` / `settings.hue.indigo` / `settings.hue.violet` / `settings.hue.pink` / `settings.hue.rose` | Swatch names (0–330° in steps of 30) | Red / Orange / Amber / Lime / Green / Teal / Cyan / Blue / Indigo / Violet / Pink / Rose | Also the colour word in `peer.default-name` |
| `settings.sound` | Switch | Sound on arrival | |
| `settings.sound-hint` | Under the switch | A short sound when something arrives or is delivered. | |
| `settings.haptics` | Switch (android) | Vibrate on arrival | Only where `navigator.vibrate` exists |
| `settings.last-room` | Row | Last room | |
| `settings.last-room-sub` | Row detail | {code} · last used {relative} | |
| `settings.forget` | Button | Forget | |
| `settings.forgotten` | After Forget | Forgot {code}. The start screen won't offer to rejoin it. | With `app.undo` |
| `settings.no-last-room` | Nothing remembered | No room remembered. | |
| `settings.forget-all` | Privacy page button, confirm action | Forget everything | |
| `settings.forget-all-confirm` | `confirm` | Forget everything on this device? Your name, last room and settings go back to the defaults. This doesn't affect other devices. | Buttons `settings.forget-all` / `app.cancel` |
| `settings.forgot-all` | Confirmed | Done. This device is now known as {device}. | |
| `settings.no-storage` | `localStorage` throws | This browser isn't letting Paste Deck save settings, so they'll reset when you close it. | |
| `settings.privacy` | Section and page title | Privacy | |
| `settings.privacy-lead` | Privacy page lead | Pastes go straight to the other devices, encrypted. If a direct connection isn't possible, they pass through a relay, still encrypted end to end; the relay can't read them. Nothing is stored. | The table under it covers events: encrypted, stored, deleted on a timer ([settings](components/settings.md)) |
| `settings.version` | About | Version {version} | |

## 6. Checking it

- A Vitest test keeps a `MESSAGES` table (`src/content/messages.ts`, Phase 2) in step with this catalogue: every key used in a component exists, no key is unused.
- A lint check fails on banned words in message text (rule 7 list, "Oops", "!", "(s)", "...").
- Limits in messages are only ever variables; a test renders `send.limit`, `event.host.usage-*` and `event.host.intro` with a changed plan and expects the new numbers.

## Open questions

1. **Decimal MB** (#28): change `MAX_SEND_BYTES` and `plans.ts` sizes to decimal multiples so "100 MB" is exact.
2. **Per-file or total send limit** (#28): decides `send.limit` and `send.over-limit` wording.
3. **Title case** for iOS/mac alert buttons and mac menus, or sentence case everywhere.
4. **Spelling** in the UI: British ("colour") as in the docs, or US.
5. **Localisation:** the catalogue is written for English only; keys and ICU plurals keep the door open.
6. **Attendee count** shown to attendees after the event ends.
7. Timeouts for `peer.cant-connect` (3 attempts or 30 s?) and `transfer.device.unreachable` (30 s?), pending retry limits in `mesh.ts`. The room socket has no "can't connect" state: it keeps reconnecting with `room.reconnecting`.
