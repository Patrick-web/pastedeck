# Paste Deck UI rework: state inventory

**Status:** Phase 0 research, December 2026. Taken from the code at `0c1964d` (branch `design/framing`).
**Purpose:** list every state, limit, transition and failure the UI has to show, so each one gets a screen or a message in the rework. Workflows (W1–W9) and decisions (Q1–Q7) are from [`../00-framing.md`](../00-framing.md).

## How to read it

- Every row cites `file:line`. Paths are from the repo root. Line numbers are for the committed code at `0c1964d`, not for uncommitted changes.
- **Not covered:** uncommitted event-mode work that was in the working tree while this was written (files "shared live" when the event has no R2 storage: `maxLiveFileSize` 25 MB, file states `missed` "Shared live, not kept" and a live "Didn't arrive"). Add those states here once that work lands.
- "Current UI" is what the app shows today, with the exact text in quotes. "Nothing" means the state exists in code but the user never sees it. Those are collected again in [§7 Gaps](#7-gaps-states-the-code-has-but-the-ui-never-shows).
- States the framing needs but the code doesn't have yet are **not** in the tables. They are in [§6](#6-needed-but-not-in-the-code-yet).
- Wording is plain on purpose. "Socket" is the WebSocket to the room or event Durable Object. "Link" or "data channel" is the WebRTC connection between two devices.

---

## 1. Summary for designers

The states that most change the design:

1. **A room socket drop kills every peer link.** When the WebSocket closes, the peer list is emptied and the mesh closes every WebRTC connection, even ones that were working (`src/room/connection.ts:73-75` → `src/room/mesh.ts:207-208`). Transfers in progress die. After the reconnect the device gets a **new id** (`worker/index.ts:38`), so the others see it leave and come back as a new device, with a **different avatar colour** (`src/room/avatar.ts:18`).
2. **"Sent" doesn't mean "arrived".** It means the bytes were handed to every data channel that was open at that moment (`src/room/mesh.ts:222-237`). Devices still connecting are skipped without a word. A receiver that refuses a file (too big, or already 4 files arriving) ignores it silently (`src/transfer/receive.ts:69`), and the sender still sees "Sent".
3. **Direct vs relayed is not detectable today.** The code never calls `getStats()`. What the UI calls "direct" (`src/components/room/RoomBar.vue:50`) only means "data channel open", which can be over TURN.
4. **A refused room connection looks like a dropped one.** A 429 from the per-IP limit, a 403 origin check or a network failure all show "Connection lost. Reconnecting…", even on the very first attempt, and retry forever (`src/room/connection.ts:71-80`, `worker/http.ts:116-121`).
5. **Incoming transfers can get stuck on screen.** If a link closes mid-file, the receiver forgets the transfer without reporting it (`src/transfer/receive.ts:121-123`, `src/room/mesh.ts:140,151`), so the progress row in `IncomingTransfers` stays until the user leaves the room (`src/App.vue:186`).
6. **The 100-paste list cap also applies to events,** which can hold 500 posts (`src/App.vue:93`, `shared/plans.ts:29`). A late attendee of a busy event sees only the newest 100.
7. **The send limit is a total, not per file,** and is shown as "Max 95.37 MB" because `MAX_SEND_BYTES` is 10⁸ bytes formatted in 1024s (`src/pastes/limits.ts:3`, `src/pastes/selection.ts:88-95`, `src/utils/index.ts:7-17`).

---

## 2. States by area

### 2.1 Room connection (the socket)

`RoomStatus` is `"connecting" | "connected" | "reconnecting" | "full" | "closed"` (`src/room/connection.ts:11`).

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **connecting** | A room code is in the link; App creates the session (`src/App.vue:188-201`); initial status (`src/room/connection.ts:57`). Join is sent when the socket opens (`connection.ts:65-67`). | Wait; Leave; Copy link. The composer is already open and usable (`src/App.vue:114`), but sends return `not-connected`. | `RoomBar`: "Connecting…" (`RoomBar.vue:55`). | W1, W2 |
| **connected, alone** | `welcome` with no peers (`connection.ts:88-94`). | Copy link; Leave; send (returns `no-peers`). | `RoomBar`: "You (`{name}`) are here. No other devices yet: open the link on another device." (`RoomBar.vue:64`). | W1, W2 |
| **connected, with peers** | `welcome` or `peer-joined` (`connection.ts:88-97`). | Send; see avatars. | `RoomBar`: "You (`{name}`) and `{n}` other device(s)" (`RoomBar.vue:66`); with ", `{k}` connecting…" if some links aren't open (`RoomBar.vue:65-67`). | W1–W3, W6 |
| **peer joined / left** | `peer-joined` / `peer-left` (`connection.ts:95-100`); server broadcasts them (`worker/roomLogic.ts:128`, `:86-89`). | — | Avatar appears/disappears (`RoomBar.vue:5-8`). No arrival/leave animation or message. | W2, W6 |
| **reconnecting** | Socket closed for any reason other than Leave or full (`connection.ts:71-80`). Includes: network drop; server closed it for rate abuse (`worker/roomLogic.ts:51`, code 1008) or a too-big message (`roomLogic.ts:58`, 1009); a refused upgrade (429 `worker/http.ts:120`, 403 `http.ts:110`, 400 `http.ts:108`). Retries at 1 s, 2 s, 5 s, then every 10 s, forever (`connection.ts:43,78-80`). The status stays `reconnecting` until a `welcome` (`connection.ts:88-90`). | Wait; Leave. | `RoomBar`: "Connection lost. Reconnecting…" (`RoomBar.vue:57`). Peers vanish from the avatar row (`connection.ts:73-74`). | W9 |
| **full** | Server answers the join with `room-full` when 8 devices are joined, then closes (`worker/roomLogic.ts:119-123`); client stops retrying (`connection.ts:105`, `:76`). | Leave and create a new room. There is no button for that in the bar, only Leave. | `RoomBar`: "This room is full. Create a new one." (`RoomBar.vue:59`). | W9, W6 |
| **closed** | Leave (`connection.ts:119-123`, via `App.vue:134-137`). | — | "Left the room" (`RoomBar.vue:61`), but the bar unmounts at once, so it's never really seen. | — |
| **ICE servers: TURN available / STUN only** | `welcome.iceServers` present or not (`connection.ts:93`). Absent when the Worker has no TURN key or Cloudflare's TURN API failed (`worker/turn.ts:38,42-45`). Mesh then uses public STUN only (`mesh.ts:63,103`). | — | Nothing. | W9 |
| **socket errors ignored** | Server sends `rate-limited`, `unknown-peer`, `not-joined`, `already-joined`, `bad-message`, `too-big` (`shared/signaling.ts:62-69`); client only acts on `room-full` (`connection.ts:104-106`). | — | Nothing. | W9 |

### 2.2 Peers and the WebRTC link to each

There is no per-peer state object. A peer is either listed in the room (`room.state.peers`) or also in `mesh.state.connected` (data channel open) (`src/room/mesh.ts:38`, `src/room/session.ts:50-57`).

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **in room, link not open ("connecting")** | Peer listed; mesh opens an `RTCPeerConnection` (`mesh.ts:209`, `:102-131`). The device with the lower id offers (`mesh.ts:95,121-129`). | Wait. Sending skips this peer. | `RoomBar`: avatar at 40 % opacity, pulsing; tooltip "`{name}` (connecting…)" (`RoomBar.vue:6-7`). Counted in ", `{k}` connecting…" (`RoomBar.vue:65-67`). | W2, W6 |
| **link open** | Data channel `open` (`mesh.ts:137,142`). | Send to them. | Solid avatar (`RoomBar.vue:7`). The code calls this `direct` (`RoomBar.vue:50`). | W2, W6 |
| **direct vs relayed** | Not detected. No `getStats()` or candidate-type check anywhere in `src/`. TURN is configured when the room hands it out (`mesh.ts:103`). | — | Nothing. "direct" in `RoomBar` is a misnomer. | W6, W9 |
| **link failed, retrying** | `connectionState === "failed"` (`mesh.ts:117-119`) or a signalling step threw (`mesh.ts:128`, `:217-220`). The offerer reopens after 2 s, the answerer reopens at once and waits (`mesh.ts:155-167`). No retry limit. | Wait. | Same as "connecting" (faded avatar). No difference between a first attempt and the tenth retry. | W9 |
| **data channel closed, connection not failed** | Channel `close` while the peer connection is not yet `failed` (`mesh.ts:138-141`). `disconnected` is not handled. | Wait. | Avatar goes back to faded. | W9 |
| **other device restarted the link** | A new offer arrives on a link that already has a remote description; the answerer drops and reopens (`mesh.ts:180-186`). | — | Brief faded avatar. | W9 |
| **peer left** | `peer-left` (`connection.ts:98-100`) → `mesh.update` drops the link (`mesh.ts:208`). | — | Avatar disappears. No message. In-flight transfers die (§2.4). | W6, W9 |
| **all links dropped because the socket dropped** | Socket close clears peers and calls `onPeers(null, [])` (`connection.ts:73-75`) → mesh drops every link (`mesh.ts:207-208`). | — | Avatars disappear; status "Connection lost. Reconnecting…". | W9 |
| **peer comes back with a new id** | Each socket gets a fresh `crypto.randomUUID()` (`worker/index.ts:38`). | — | Avatar returns with a new colour, because the hue is a hash of the id (`src/room/avatar.ts:18`). | W1, W6 |
| **peer identity** | Name is guessed from the user agent: iPhone, iPad, Android, Chromebook, Mac, Windows PC, Linux PC, or Device (`src/room/device.ts:2-14`); max 40 chars (`shared/signaling.ts:12,90`). Initial + hue drawn locally (`src/room/avatar.ts:16-19`). | Can't rename. | Initial letter in a coloured circle; full name only in the tooltip (`RoomBar.vue:6-8`). Two iPhones look alike apart from colour. This device has no avatar. | W2, W6 |

### 2.3 Sending (rooms and the event host)

Send results: `"sent" | "empty" | "not-connected" | "no-peers" | "too-big" | "full" | "failed"` (`src/pastes/types.ts:48`).

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **composing text / code** | Tab `text` or `code` (`src/components/UploadContainer.vue:81-82`). | Type; tap paste-from-clipboard button (`TextUploader.vue:6-9,30-39`, `CodeUploader.vue:9-18,39-48`). | Textarea, placeholder "Paste or Write text..." / "paste or write code...". | W1, W4 |
| **choosing files / images** | Tabs `files`, `images` (`UploadContainer.vue:83-84`). Picked files go into one selection (`src/pastes/selection.ts:53-63`). | Pick; remove one (`FileUploader.vue:96-108`, `ImageUploader.vue:48-60`); tap an image to enlarge (`ImageUploader.vue:34,64-70`). | List or grid; "Max `{size}`" badge (`FileUploader.vue:26`, `ImageUploader.vue:26`); "`{n}` files totaling `{size}`" (`FileUploader.vue:63-71`). | W3 |
| **over the size limit (some skipped)** | Running total of the selection passes `MAX_SEND_BYTES`; later items are marked `skipped` (`selection.ts:88-95`). | Remove items to make room; skipped ones are recalculated (`selection.ts:65-71`). | Files: "You have exceeded the limit of `{size}`. Some file(s) will be **skipped**" (`FileUploader.vue:54-62`) and a "Skipped" chip per file (`:89-94`). Images: faded thumbnail + "Skipped" (`ImageUploader.vue:40-47`). | W3, W9 |
| **selection lost on tab switch** | Uploaders are `v-if`, so switching tab unmounts them and their data (`UploadContainer.vue:81-84`); images also clear on unmount (`ImageUploader.vue:130-133`). | Pick again. | Nothing warns. Typed text is lost the same way. | W3, W4 |
| **sending** | Emit pressed (`UploadContainer.vue:153-173`). Files go one at a time (`src/pastes/send.ts:43-53`), in 64 KB chunks with back-pressure (`src/transfer/send.ts:44-49`). Progress is averaged across peers (`mesh.ts:228-234`). | Wait. No cancel. | Button "Sending…", disabled (`UploadContainer.vue:86-89`). Files/images: `ProgressBar` with files sent / total and byte fraction (`FileUploader.vue:2-4`, `ImageUploader.vue:2-4`). Text: no progress. | W3 |
| **sent** | Every open channel accepted all the data (`mesh.ts:237`). For text, `channel.send` returned (`transfer/send.ts:26-28`). Event host: post written to the socket (`src/events/session.ts:186`). | Compose the next one; the field/selection clears (`TextUploader.vue:45`, `FileUploader.vue:159-161`). | "Sent", green chip (`UploadContainer.vue:90-93,118`). | W1, W3 |
| **empty** | Blank or whitespace text (`src/pastes/build.ts:9`); no files to send (`send.ts:34`). | Type or pick something. | "Nothing to send" (`UploadContainer.vue:119`). | W9 |
| **not-connected** | No channel, or room status isn't `connected` (`send.ts:13,35`, `src/room/session.ts:61-66`). Event: not connected or not host (`events/session.ts:149-151,155`). | Wait for the room. | "Not connected. Nothing was sent" (`UploadContainer.vue:120`). | W9 |
| **no-peers** | Room connected but no data channel open (`mesh.ts:226`). | Open the link on another device or wait for a link. | "No other devices are connected yet. Nothing was sent" (`UploadContainer.vue:121`). | W1, W2, W9 |
| **too-big** | Text over 200 KB as JSON (`transfer/send.ts:9-12`, `transfer/protocol.ts:18`; checked at `mesh.ts:227`). Event: file over the plan's 100 MiB (`events/session.ts:158`), HTTP 413 (`:174`), or the encrypted post over 64 K chars (`:185`). | Send less. | "Too big to send. Nothing was sent" (`UploadContainer.vue:122`). | W3, W4, W9 |
| **full (event)** | Post count at the plan limit, counted on this device (`events/session.ts:157`), or file storage full, HTTP 507 (`:174`). | Nothing, except delete posts — which isn't possible. | "This event is full: no room for more posts or files. Nothing was sent" (`UploadContainer.vue:123`). | W7, W9 |
| **failed** | A channel closed during a file (`transfer/send.ts:68-71` → `mesh.ts:237`). Event upload refused or network failed twice (`events/upload.ts:34-48`, `events/session.ts:174`), including 410 (ended) and 403. With several files, sending stops at the first failure (`send.ts:49`). | Emit again: the selection is kept (`FileUploader.vue:159`). Already-sent files are sent again. | "The connection dropped. Not everything was sent" (`UploadContainer.vue:124`). Same text for an event that ended. | W3, W9 |
| **partly delivered, reported as sent** | Peers whose link isn't open are skipped (`mesh.ts:223-225`). Receivers may drop the file (§2.4). | — | "Sent". | W6, W9 |
| **event post refused after "sent"** | Event answers later with `too-many-posts`, `event-ended`, `rate-limited` or `too-big` (`worker/eventLogic.ts:82,90,146,168`); the client turns these into a notice (`src/events/connection.ts:52-57,138-143`). | — | "Sent" under the composer, and a red notice in `EventBar` (`EventBar.vue:11`). | W7, W9 |
| **result cleared** | Switching tab clears the result (`UploadContainer.vue:147-151`). | — | Chip disappears. | — |

### 2.4 Receiving and file transfers (rooms)

`Progress` = `{ id, name, size, received, done, failed }` (`src/transfer/receive.ts:7-14`).

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **text/code arrives** | Control message `text`/`code` (`receive.ts:64-67`), then `readIncomingPaste` (`src/App.vue:194-198`). | See it in the list. | New card appears at the top with a fade-in (`App.vue:33-35`). No sender, no sound, no title change. | W5 |
| **file announced** | `file-meta` accepted (`receive.ts:68-74`). | Wait. | `IncomingTransfers`: name, progress bar, "0%" (`IncomingTransfers.vue:3-12`). | W3, W5 |
| **file arriving** | Each in-order chunk (`receive.ts:98-110`). | Wait. No cancel. | Progress bar and percent (`IncomingTransfers.vue:10-11`). | W3, W5 |
| **file arrived** | `file-end` with the right total (`receive.ts:76-93`). | — | Row disappears (`App.vue:206-209`); a card appears if the paste passes `readIncomingPaste`. | W5 |
| **file failed** | Chunk out of order or overflowing (`receive.ts:103-105`), or total wrong at `file-end` (`receive.ts:79`). | Ask the sender to resend. | "Didn't arrive" in red for 5 s, then removed (`IncomingTransfers.vue:6-7`, `App.vue:212-214`). | W9 |
| **file abandoned (link closed mid-transfer)** | Channel closed or peer dropped: `receiver.clear()` forgets it with no report (`mesh.ts:138-141,151`, `receive.ts:121-123`). | Nothing. | The row freezes at its last percent until the room is left (`App.vue:186`). | W9 |
| **file refused silently** | Size over `maxBytes`, duplicate id, or 4 files already arriving from this device (`receive.ts:5,69`). | — | Nothing. The sender sees "Sent". | W9 |
| **paste rejected** | Bad control message (`transfer/protocol.ts:58-90`) or `readIncomingPaste` returns null (`src/pastes/incoming.ts:16-52`). An "image" whose MIME isn't `image/*` becomes a file (`incoming.ts:38-40`). | — | Nothing. | — |

### 2.5 Received list

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **empty** | No pastes yet (`src/pastes/list.ts:25-27`). | — | Blank area. The type filter is hidden until there's one paste (`App.vue:29`). No empty-state text. | W1, W2 |
| **has pastes** | `pasteList.add` (`list.ts:29-40`), newest first. | Filter by type: All, Images, Text, Code, Files (`PasteTypeSwitcher.vue:5-108`, `App.vue:116-120`). | Grid of cards (`App.vue:31-36`). | W5 |
| **text card** | `paste_type === "text"`. | Copy (`PasteCard.vue:53-59`); open full view (`:45-51`); open link if it's a link (`:41-44,86-88,109-111`). | First 200 chars then "...." (`PasteCard.vue:10-16`). Copy turns the card green for 200 ms (`:94-99`). | W5 |
| **code card** | `paste_type === "code"`. | Copy; full view. | highlight.js, auto-detected language, first 200 chars (`PasteCard.vue:17-21`). | W4, W5 |
| **image card** | `paste_type === "image"`, blob URL (`list.ts:32-35`). | Full view; download (`PasteCard.vue:60-63,106-108`). | 150 px thumbnail (`PasteCard.vue:23-25`). | W3, W5 |
| **file card** | `paste_type === "file"`. | Download. No preview. | Icon by extension, name, size (`PasteCard.vue:27-35`). | W3, W5 |
| **full view open** | `pasteToView` set (`App.vue:34,37`). | Close (`PasteViewer.vue:2,27-32`). | Modal: whole text, highlighted code, or large image (`PasteViewer.vue:9-25`). No view for files. | W5 |
| **duplicate ignored** | Same id already listed (`list.ts:30`). | — | Nothing. Used by event reconnects (history is re-sent). | — |
| **oldest dropped** | More than `MAX_KEPT_PASTES` (`list.ts:38`, `src/pastes/limits.ts:6`). Blob URLs freed. | — | Nothing. | W5, W8 |
| **list kept across rooms** | Leaving or switching rooms doesn't clear it; only switching to/from an event does (`App.vue:164-165`). | — | Old pastes stay visible in the next room. | W1 |
| **list cleared** | Event expires (`App.vue:123-126`); entering/leaving an event (`App.vue:165`). | — | Cards vanish. | W8 |

### 2.6 Room code entry and start screen

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **start screen** | No room code and no event in the link (`App.vue:3-5`). | Create a room; type a code; host an event. | `RoomPicker` (`RoomPicker.vue:2-48`), intro text, "Create a room", "Or join one", "Join", "Host an event". | W1, W2, W7 |
| **create room** | `newRoomCode()` (`RoomPicker.vue:73-75`, `shared/roomCode.ts:26-28`), pushed to the link (`App.vue:130-133`). | — | Goes straight to the room. | W2 |
| **code typed, valid** | `normalizeRoomCode` accepts any case, spaces or punctuation between four list words (`shared/roomCode.ts:49-53`). | — | Joins. | W2 |
| **code typed, invalid** | Not four words from the list (`RoomPicker.vue:77-81`). | Fix and retry. | "That isn't a room code. A room code is four words, like maple river tiger cloud." (`RoomPicker.vue:79`, shown at `:27-29`). | W2, W9 |
| **opened from a link** | `#code` in the URL on load or on hashchange/popstate (`App.vue:180-188,217-220`, `src/room/location.ts:8-16`). | — | Goes to the room. | W1, W2 |
| **link with a bad code or bad event link** | `roomFromHash` / `eventFromHash` return null (`location.ts:8-16`, `src/events/links.ts:19-26`). | Type a code. | Start screen, no message. | W9 |
| **hosting: creating** | Host pressed (`App.vue:139-141`). | Wait. | Button "Creating…", disabled (`RoomPicker.vue:37-41`). | W7 |
| **hosting: bot check** | Server has a Turnstile site key (`App.vue:143-144`, `src/events/config.ts:14-24`). Script loaded only now (`src/events/turnstile.ts:15-34`). | Complete the check. | Full-screen dim box with Cloudflare's widget, `aria-label` "Checking you're not a bot" (`turnstile.ts:49-56`). | W7 |
| **hosting: bot check failed** | Widget error/expiry or script didn't load (`turnstile.ts:41-47,64-65`). | Try again. | "The bot check didn't pass. Try again." (`App.vue:145-148`, shown `RoomPicker.vue:46`). | W7, W9 |
| **hosting: create failed** | Any non-201 from `POST /api/events` (`src/events/create.ts:23,27-29`): 429 limit (`worker/http.ts:139-141`), 403 bot check (`:152-153`), 503 not set up (`:137`), 400, 500 (`:161`). | Try again. | One message for all: "Couldn't create the event. Try again in a minute." (`App.vue:152-155`). | W7, W9 |

### 2.7 Events: host

`EventStatus`: `connecting | connected | reconnecting | closed | wrong-host-link | not-found | full | expired` (`src/events/connection.ts:5-14`). `EventState`: `live | ended | expired` (`shared/eventMessages.ts:15`).

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **connecting** | Event link with host token opened (`App.vue:160-177`, `events/connection.ts:91-96`). | Leave. | `EventBar`: "Your event"/"Event" (before welcome it says "Event", `EventBar.vue:5`), "Connecting…" (`EventBar.vue:61`). No QR until host is confirmed (`EventBar.vue:100-102,116-121`). | W7 |
| **live** | `welcome` with `host: true`, state `live` (`events/connection.ts:113-123`, `worker/eventLogic.ts:124-126`). | Post (composer shown, `App.vue:113`); copy attendee link; End event; Delete now; Leave. | "Your event", "Live · `{n}` watching" (`EventBar.vue:106-107`); QR + attendee link + Copy (`EventBar.vue:32-50`); "Keep the link in your address bar private: anyone with it can post here." (`:46-48`); "Everything here is deleted `{date}`." (`:12-14`, 7 days after creation while live, `eventLogic.ts:62`). | W7 |
| **attendee count changes** | `count` on join/leave of attendees; hosts don't count (`eventLogic.ts:128,215-223`, `events/connection.ts:129-131`). | — | Number in "`{n}` watching". | W7 |
| **posting** | Same as §2.3, through `events/session.ts:154-187`; files encrypted and uploaded in ~8 MB parts (`events/upload.ts:61-66`). | Wait. | Same composer and `ProgressBar`. Progress jumps per 8 MB part (`upload.ts:64`). | W7 |
| **post refused (notice)** | Event error `too-many-posts`, `event-ended`, `rate-limited`, `too-big` (`events/connection.ts:52-57`). Cleared on the next successful post (`:158-161`). | Fix and post again. | Red text in `EventBar` (`EventBar.vue:11`): see [§5](#5-every-user-facing-string). | W7, W9 |
| **ended** | Host pressed End event (`EventBar.vue:17-20`, `eventLogic.ts:149-159`). Expires at the earlier of now + 24 h and creation + 7 days (`eventLogic.ts:150-152`). | Delete now; Leave. Composer hidden (`App.vue:113`). | "Ended · `{n}` watching" (`EventBar.vue:107`); new delete date. No confirmation before ending. | W7 |
| **expired (deleted)** | Delete now (`EventBar.vue:21-24,124-126` → `eventLogic.ts:141-143`), the alarm at `expiresAt` (`worker/event.ts:161-171`), or an admin takedown (`worker/event.ts:44-48`). Server sends `state: expired` and closes every socket with 4410 (`eventLogic.ts:200-212`). | Leave. | "This event's resources have expired." (`EventBar.vue:67,104`). QR, expiry line and buttons hidden (`EventBar.vue:12,32,95`). Posts and files cleared (`App.vue:124-126`, `events/session.ts:133-143`). Same text whether the host deleted it or time ran out. | W7, W8 |
| **reconnecting** | Socket closed while not in a final state (`events/connection.ts:100-106`); same 1/2/5/10 s delays (`:59`). | Wait; Leave. | "Reconnecting…" (`EventBar.vue:62`). Composer stays visible (`App.vue:113` checks `event`, not `status`), so sends return `not-connected`. End/Delete hidden (`EventBar.vue:94-96`). | W7, W9 |
| **wrong host link** | Host token doesn't match (`eventLogic.ts:113-117`) → `not-host` → final (`events/connection.ts:60-64,139-140`). | Leave. | "This host link isn't valid for this event." (`EventBar.vue:64`). | W9 |
| **closed** | Leave (`events/connection.ts:165-169`). | — | "Left the event" (`EventBar.vue:63`), unmounted at once. | — |

### 2.8 Events: attendee

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **connecting** | Event link without host token (`events/links.ts:24`). | Leave. | "Event", "Connecting…" (`EventBar.vue:5,61`). | W8 |
| **live, history loading** | `welcome` then `items` in pieces of up to 256 K chars (`eventLogic.ts:126-127,177-193`). Each post decrypted in order (`events/session.ts:97-118,127-130`). | Read; filter; copy. | Cards appear one by one. No "loading history" or count. | W8 |
| **new post** | `item` broadcast (`eventLogic.ts:171-173`). | — | Card appears at the top. | W8 |
| **file waiting** | A file post that isn't auto-downloaded (`events/session.ts:114-117`). | Download (`EventFiles.vue:12-15`). | `EventFiles` row: icon, name, size, "Download" (`EventFiles.vue:3-16`). | W8 |
| **image auto-downloading** | Image ≤ 10 MiB (`events/session.ts:17,117`). | — | Progress row in `EventFiles`, then a card. | W8 |
| **downloading** | `download()` (`events/session.ts:74-96`); decrypted per 1 MiB chunk (`events/download.ts:38-49`). | Wait. No cancel. | Progress bar and percent (`EventFiles.vue:8-11`). | W8 |
| **downloaded** | Bytes decrypted and checked (`events/session.ts:85-95`). | Same as a received file card. | Row removed, card appears. | W8 |
| **download failed** | Network error, 404 (gone or expired, `worker/event.ts:134-137`), wrong size, or a chunk fails to decrypt (`events/download.ts:24-29,56,59,64-65`). | Try again. | Button text "Try again" (`EventFiles.vue:14`). No reason given. | W8, W9 |
| **post can't be decrypted** | Wrong key or tampered data: `decryptJson` returns null (`events/crypto.ts:30-42`, `events/session.ts:101-102`). | — | Nothing. A link with a valid-looking but wrong key shows an empty event. | W8, W9 |
| **ended** | `state: ended` (`events/connection.ts:124-127`). | Read; download until expiry. | "Ended · `{n}` watching", "Everything here is deleted `{date}`." | W8 |
| **expired** | Welcome with `state: expired` on join (`eventLogic.ts:108-111`) or `state` message (`events/connection.ts:124-128`). | Leave. | "This event's resources have expired." List and files cleared. | W8, W9 |
| **not found** | No event record (`eventLogic.ts:94-99`): never existed, or more than 30 days after expiry (`eventLogic.ts:7`, `worker/event.ts:164-168`). | Leave. | "This event doesn't exist." (`EventBar.vue:65`). | W8, W9 |
| **full** | 200 attendees already (`eventLogic.ts:119-122`, `shared/plans.ts:28`). Final: no retry (`events/connection.ts:63,89`). | Reload later. | "This event is full. Try again later." (`EventBar.vue:66`). | W8, W9 |
| **reconnecting** | As for the host (`events/connection.ts:100-106`). History is sent again and de-duplicated (`list.ts:30`, `events/session.ts:115`). | Wait. | "Reconnecting…". | W8, W9 |
| **report** | Only for attendees, only if the server has a report address (`EventBar.vue:8,85-90`, `src/events/config.ts:14-24`). | Opens an email. | "Report this event". | W8 |

### 2.9 App-level

| State | What causes it (file:line) | What the user can do | Current UI (component, text) | Workflows |
|---|---|---|---|---|
| **composer open/closed (mobile)** | Below 640 px it's closed by default and opened with a floating + (`App.vue:16-20,221-224`). Hidden when the user can't post (`App.vue:111-115`). | Open; close by tapping the shade or the red X (`App.vue:12`, `UploadContainer.vue:99-104`). | Overlay. | W1, W3 |
| **composer maximised (desktop)** | Expand button (`UploadContainer.vue:68-76`). | Minimise. | Full-screen composer. | W4 |
| **settings open** | Gear (`Settings.vue:2-10`). | Toggle dark mode; drag hue (`Settings.vue:20-76`). Both saved in `localStorage` (`:91-114`). | "Settings", "Dark Mode", "Off"/"On". | — |
| **clipboard read denied** | `navigator.clipboard.readText()` rejects (`TextUploader.vue:31-38`, `CodeUploader.vue:40-47`). | — | Browser `alert()` with the raw error. | W1, W4, W9 |
| **clipboard write failed** | Copy on a card (`PasteCard.vue:94-104`); Copy link (`RoomBar.vue:74-78`); Copy attendee link (`EventBar.vue:127-131`). | — | Card: `alert("Error copying")`. Links: nothing (unhandled rejection). | W5, W9 |
| **offline / back online** | Not handled. No `online`/`offline` listener in `src/`. The socket close path covers it (`connection.ts:71-80`). | — | "Connection lost. Reconnecting…". | W9 |
| **background tab / screen off** | Not handled. No `visibilitychange`, wake lock or notification code in `src/`. | — | Nothing. | W5, W9 |
| **navigation** | `hashchange`/`popstate` re-read the link (`App.vue:218-219`); the room/event is in history (`App.vue:131,135,156`). | Back button leaves or rejoins. | — | W1 |
| **third-party requests** | Google Fonts and animate.css from cdnjs are `@import`ed (`src/App.vue:237-238`) and end up in the built CSS. Turnstile only when hosting (`turnstile.ts:3`). | — | — | — |

---

## 3. Statecharts

### 3.1 Room connection (socket)

```mermaid
stateDiagram-v2
    [*] --> connecting: room code in link (App.vue:188)
    connecting --> connected: welcome (connection.ts:88)
    connecting --> full: error room-full (connection.ts:105)
    connecting --> reconnecting: socket closed (429, 403, network) (connection.ts:77)
    connected --> reconnecting: socket closed (connection.ts:77)
    reconnecting --> reconnecting: closed again, wait 1s, 2s, 5s, then 10s (connection.ts:43)
    reconnecting --> connected: welcome (connection.ts:88)
    reconnecting --> full: error room-full
    connected --> closed: Leave (connection.ts:119)
    connecting --> closed: Leave
    reconnecting --> closed: Leave
    full --> [*]: no retry (connection.ts:76)
    closed --> [*]
    note right of reconnecting
        Peers list emptied and all WebRTC links
        dropped on every close (connection.ts:73-75).
        Device gets a new id on rejoin (worker/index.ts:38).
    end note
```

### 3.2 Per-peer link

```mermaid
stateDiagram-v2
    [*] --> negotiating: peer in welcome or peer-joined (mesh.ts:209)
    negotiating --> open: data channel open (mesh.ts:137)
    negotiating --> retryWait: connection failed or signal error (mesh.ts:118, 128, 217)
    open --> retryWait: connectionState failed (mesh.ts:118)
    open --> channelClosed: channel close (mesh.ts:138)
    channelClosed --> retryWait: connectionState failed
    open --> negotiating: other device re-offers (mesh.ts:180)
    retryWait --> negotiating: offerer after 2s, answerer at once (mesh.ts:160-166)
    negotiating --> [*]: peer-left or socket dropped (mesh.ts:208)
    open --> [*]: peer-left or socket dropped
    retryWait --> [*]: peer gone
    note right of open
        Direct or relayed (TURN) is not detected.
        UI calls this state "direct".
    end note
```

### 3.3 Outgoing send

```mermaid
stateDiagram-v2
    [*] --> composing
    composing --> empty: blank text or no files (build.ts:9, send.ts:34)
    composing --> notConnected: room not connected (session.ts:65)
    composing --> checking: room connected
    checking --> noPeers: no open channel (mesh.ts:226)
    checking --> tooBig: text over 200 KB (mesh.ts:227)
    checking --> sending: send to every open channel (mesh.ts:229)
    sending --> sending: next 64 KB chunk, next file (transfer/send.ts:44, pastes/send.ts:43)
    sending --> sent: all channels fulfilled (mesh.ts:237)
    sending --> failed: any channel closed (transfer/send.ts:68)
    empty --> composing
    notConnected --> composing
    noPeers --> composing
    tooBig --> composing
    failed --> composing: selection kept, Emit again
    sent --> composing: field cleared
    note right of sent
        Means "handed to open channels".
        Skipped peers and receiver refusals are invisible.
        Event host adds: full, too-big (413), failed (403/410/5xx)
        (events/session.ts:154-187)
    end note
```

### 3.4 Incoming file transfer (one file, one sender)

```mermaid
stateDiagram-v2
    [*] --> ignored: too big, duplicate, or 4 already arriving (receive.ts:69)
    [*] --> receiving: file-meta (receive.ts:68)
    receiving --> receiving: chunk in order (receive.ts:106)
    receiving --> failed: chunk out of order or too much data (receive.ts:103)
    receiving --> failed: file-end with wrong size (receive.ts:79)
    receiving --> abandoned: channel closed, receiver.clear (mesh.ts:140)
    receiving --> done: file-end, size matches (receive.ts:80)
    done --> listed: readIncomingPaste ok (App.vue:196)
    done --> dropped: readIncomingPaste null
    failed --> [*]: row shown 5 s (App.vue:213)
    abandoned --> [*]: row stuck until room left (App.vue:186)
    ignored --> [*]: nothing shown either side
    listed --> [*]
    dropped --> [*]
```

### 3.5 Event lifecycle

Server side (`worker/eventLogic.ts`, `worker/event.ts`):

```mermaid
stateDiagram-v2
    [*] --> live: POST /api/events (http.ts:156, event.ts:63-73)
    live --> ended: host End event (eventLogic.ts:149)
    live --> expired: host Delete now, takedown, or 7 days after creation (eventLogic.ts:141, event.ts:44, event.ts:170)
    ended --> expired: alarm at min(end + 24h, creation + 7d), or Delete now (eventLogic.ts:152, event.ts:170)
    expired --> gone: 30 days later, all storage deleted (event.ts:164-168)
    gone --> [*]
    note right of expired
        Posts and R2 files deleted; every socket closed with 4410.
        Joining gets welcome state=expired.
    end note
    note right of gone
        Joining gets unknown-event: "This event doesn't exist."
    end note
```

Host view (`src/events/connection.ts`, `src/components/event/EventBar.vue`):

```mermaid
stateDiagram-v2
    [*] --> connecting
    connecting --> live: welcome host=true state=live
    connecting --> ended: welcome state=ended
    connecting --> expired: welcome state=expired
    connecting --> wrongHostLink: error not-host
    connecting --> notFound: error unknown-event
    live --> ended: End event (state message)
    live --> expired: Delete now / time
    ended --> expired: Delete now / time
    live --> reconnecting: socket closed
    ended --> reconnecting: socket closed
    reconnecting --> live: welcome
    reconnecting --> ended: welcome
    reconnecting --> expired: welcome state=expired
    live --> closed: Leave
    ended --> closed: Leave
    expired --> [*]
    wrongHostLink --> [*]
    notFound --> [*]
    closed --> [*]
```

Attendee view:

```mermaid
stateDiagram-v2
    [*] --> connecting
    connecting --> live: welcome host=false state=live
    connecting --> ended: welcome state=ended
    connecting --> expired: welcome state=expired
    connecting --> full: error event-full (200 attendees)
    connecting --> notFound: error unknown-event
    live --> ended: host ended (state message)
    live --> expired: deleted or time
    ended --> expired: time or host deleted
    live --> reconnecting: socket closed
    ended --> reconnecting: socket closed
    reconnecting --> live: welcome, history re-sent and de-duplicated
    reconnecting --> ended: welcome
    reconnecting --> expired: welcome state=expired
    live --> closed: Leave
    ended --> closed: Leave
    full --> [*]: final, reload to retry
    expired --> [*]
    notFound --> [*]
    closed --> [*]
```

---

## 4. Limits and numbers

| What | Value | Source |
|---|---|---|
| Devices per room | 8 | `worker/roomLogic.ts:5` |
| Room code | 4 words from BIP-39 minus 73 unpleasant words: 1,975 words, about 43.8 bits (the code comment says about 1,970 and 43.7) | `shared/roomCode.ts:3-9,12-22` |
| Device name | 40 characters | `shared/signaling.ts:12,90` |
| Signalling message | 16 KB | `shared/signaling.ts:11` |
| ICE servers accepted | 4 servers, 8 URLs each, `stun:`/`turn:`/`turns:` only | `shared/signaling.ts:28-47` |
| Socket message rate (rooms and events) | Burst 30, refills 10 per second; closed after more than 30 refusals in a row | `worker/rateLimit.ts:2-6`, `worker/roomLogic.ts:49-52`, `worker/eventLogic.ts:79-84` |
| Room/event socket connections per IP | 30 per minute (HTTP 429) | `wrangler.jsonc:32`, `worker/http.ts:116-121` |
| Event creation per IP | 3 per minute | `wrangler.jsonc:33`, `worker/http.ts:139-141` |
| Socket reconnect delays (rooms and events) | 1 s, 2 s, 5 s, then 10 s repeated, no limit | `src/room/connection.ts:43`, `src/events/connection.ts:59` |
| Peer link retry | 2 s (offerer), no limit | `src/room/mesh.ts:60,159-166` |
| Fallback STUN | `stun:stun.cloudflare.com:3478` | `src/room/mesh.ts:63` |
| TURN credentials | 24 h lifetime; refreshed when under 12 h left; after a failure, not asked again for 60 s | `worker/turn.ts:4-8` |
| Data-channel chunk | 64 KB (+20-byte header) | `src/transfer/protocol.ts:12,20` |
| Largest text/code paste | 200 KB as a JSON control message | `src/transfer/protocol.ts:18`, `src/transfer/send.ts:9-12` |
| File name | 255 characters | `src/transfer/protocol.ts:21`, `src/pastes/incoming.ts:6` |
| Send buffer high-water mark | 1 MB; resumes below 512 KB | `src/transfer/send.ts:6,32` |
| Files arriving at once, per sending device | 4 | `src/transfer/receive.ts:5` |
| Send/receive size limit | `MAX_SEND_BYTES` = 100,000,000 bytes, shown as "95.37 MB". Total of the whole selection, not per file. Receivers refuse single files over it. | `src/pastes/limits.ts:3`, `src/pastes/selection.ts:88-95`, `src/App.vue:193`, `src/utils/index.ts:7-17` |
| Received list | 100 pastes (rooms and events) | `src/pastes/limits.ts:6`, `src/App.vue:93` |
| Card preview | 200 characters | `src/components/PasteCard.vue:12-14,18` |
| "Didn't arrive" shown for | 5 s | `src/App.vue:213` |
| "Copied" shown for | 2 s (room link), 1.5 s (attendee link), 200 ms green flash (card) | `RoomBar.vue:77`, `EventBar.vue:130`, `PasteCard.vue:97-99` |
| Event plan (free) | Deleted 24 h after End; 7 days max from creation; 100 MiB per file; 500 MiB per event; 200 live attendees (hosts not counted); 500 posts (files count as posts, `worker/eventLogic.ts:167`, `src/events/session.ts:121,157`) | `shared/plans.ts:22-31` |
| Event socket message | 128 K characters | `shared/eventMessages.ts:10` |
| Event post (encrypted) | 64 K base64url characters | `shared/eventMessages.ts:13`, `src/events/session.ts:185` |
| Event history per message | 256 K characters | `worker/eventLogic.ts:10` |
| Expired-event record kept | 30 days | `worker/eventLogic.ts:7` |
| Event file encryption | 1 MiB chunks, 16-byte tag each; upload parts of 8 chunks (~8 MB) | `shared/eventFiles.ts:9-13` |
| Event upload retries | 2 attempts per request (network errors and 5xx except 507) | `src/events/upload.ts:34-48` |
| Event image auto-download | images up to 10 MiB | `src/events/session.ts:17` |
| Event ids and secrets | id 128 bits; key 256 bits; host token 256 bits | `shared/eventIds.ts:5-11` |
| Turnstile token | 2,048 characters max | `worker/http.ts:152` |

---

## 5. Every user-facing string

Strings the user can see today. `{…}` marks a value filled in.

### Start screen (`src/components/room/RoomPicker.vue`)

| String | Where |
|---|---|
| "Paste Deck" | `RoomPicker.vue:4` |
| "Send text and code between your devices. Put them in the same room: create one here, then join it from the other device with the same four words." | `RoomPicker.vue:6-7` |
| "Create a room" | `RoomPicker.vue:13` |
| "Or join one" | `RoomPicker.vue:17` |
| placeholder "maple river tiger cloud" | `RoomPicker.vue:20` |
| "Join" | `RoomPicker.vue:24` |
| "That isn't a room code. A room code is four words, like maple river tiger cloud." | `RoomPicker.vue:79` |
| "Sharing with an audience? Host an event: attendees scan a QR code and get everything you post, even if they join late. It's encrypted in your browser and deleted 24 hours after the event." | `RoomPicker.vue:34-35` |
| "Host an event" / "Creating…" | `RoomPicker.vue:40` |
| "Hosting means you agree to the acceptable-use rules." | `RoomPicker.vue:43-44` |
| "The bot check didn't pass. Try again." | `src/App.vue:147` |
| "Couldn't create the event. Try again in a minute." | `src/App.vue:153` |
| aria-label "Checking you're not a bot" | `src/events/turnstile.ts:52` |

### Room bar (`src/components/room/RoomBar.vue`)

| String | Where |
|---|---|
| `{room code}` | `RoomBar.vue:11` |
| "Connecting…" | `RoomBar.vue:55` |
| "Connection lost. Reconnecting…" | `RoomBar.vue:57` |
| "This room is full. Create a new one." | `RoomBar.vue:59` |
| "Left the room" | `RoomBar.vue:61` |
| "You (`{name}`) are here. No other devices yet: open the link on another device." | `RoomBar.vue:64` |
| "You (`{name}`) and `{n}` other device" / "devices" | `RoomBar.vue:66` |
| "…, `{k}` connecting…" | `RoomBar.vue:67` |
| tooltip "`{name}`" / "Unnamed device", + " (connecting…)" | `RoomBar.vue:6` |
| "Copy link" / "Copied" | `RoomBar.vue:18` |
| "Leave" | `RoomBar.vue:22` |

### Composer (`src/components/UploadContainer.vue`, `src/components/uploaders/*`)

| String | Where |
|---|---|
| Tabs "Text", "Images", "Files", "Code" | `UploadContainer.vue:19,33,49,64` |
| "Emit" / "Sending…" | `UploadContainer.vue:88` |
| "Sent" | `UploadContainer.vue:118` |
| "Nothing to send" | `UploadContainer.vue:119` |
| "Not connected. Nothing was sent" | `UploadContainer.vue:120` |
| "No other devices are connected yet. Nothing was sent" | `UploadContainer.vue:121` |
| "Too big to send. Nothing was sent" | `UploadContainer.vue:122` |
| "This event is full: no room for more posts or files. Nothing was sent" | `UploadContainer.vue:123` |
| "The connection dropped. Not everything was sent" | `UploadContainer.vue:124` |
| placeholder "Paste or Write text..." | `TextUploader.vue:3` |
| placeholder "paste or write code..." | `CodeUploader.vue:5` |
| `alert({browser error})` when reading the clipboard fails | `TextUploader.vue:36`, `CodeUploader.vue:45` |
| "Max `{size}`" | `FileUploader.vue:26`, `ImageUploader.vue:26` |
| "You have exceeded the limit of `{size}`. Some file(s) will be skipped" | `FileUploader.vue:55-60` |
| "`{n}` files totaling `{size}`" | `FileUploader.vue:64-70` |
| "Skipped" | `FileUploader.vue:93`, `ImageUploader.vue:46` |
| title/aria "Remove file" / "remove file", "Remove image" / "remove image" | `FileUploader.vue:100-101`, `ImageUploader.vue:52-53` |
| Progress: `{files sent}` and `{total files}` numbers | `ProgressBar.vue:7,23` |

### Received list

| String | Where |
|---|---|
| Filter "All", "Images", "Text", "Code", "Files" | `PasteTypeSwitcher.vue:23,44,65,86,107` |
| Text/code cut with "...." after 200 chars | `PasteCard.vue:13,19` |
| `{file name}`, `{size}` | `PasteCard.vue:31-32` |
| title "open link", "copy paste" | `PasteCard.vue:41,53` |
| `alert("Error copying")` | `PasteCard.vue:102` |
| aria-label "Files arriving" | `IncomingTransfers.vue:2` |
| "Didn't arrive" | `IncomingTransfers.vue:7` |
| `{percent}%` | `IncomingTransfers.vue:28` |

### Events (`src/components/event/*`, `src/events/connection.ts`)

| String | Where |
|---|---|
| "Your event" / "Event" | `EventBar.vue:5` |
| "Connecting…" | `EventBar.vue:61` |
| "Reconnecting…" | `EventBar.vue:62` |
| "Left the event" | `EventBar.vue:63` |
| "This host link isn't valid for this event." | `EventBar.vue:64` |
| "This event doesn't exist." | `EventBar.vue:65` |
| "This event is full. Try again later." | `EventBar.vue:66` |
| "This event's resources have expired." | `EventBar.vue:67` |
| "Live · `{n}` watching" / "Ended · `{n}` watching" | `EventBar.vue:106-107` |
| "Everything here is deleted `{date, medium + short time}`." | `EventBar.vue:13,111` |
| "Report this event" | `EventBar.vue:8` |
| Report email subject "Report: Paste Deck event `{id}`" and body "Event id: `{id}` … What's wrong with this event? … (If you want us to see what was posted, you can paste the full link you were given.)" | `EventBar.vue:87-88` |
| "Acceptable use" | `EventBar.vue:9` |
| "End event" | `EventBar.vue:19` |
| "Delete now" | `EventBar.vue:23` |
| `confirm("Delete every post and file in this event now? This can't be undone.")` | `EventBar.vue:125` |
| "Leave" | `EventBar.vue:27` |
| aria-label "QR code of the attendee link" | `EventBar.vue:34` |
| "Attendee link" | `EventBar.vue:37` |
| "Copy" / "Copied" | `EventBar.vue:43` |
| "Keep the link in your address bar private: anyone with it can post here." | `EventBar.vue:47` |
| "No more posts fit in this event." | `src/events/connection.ts:53` |
| "This event has ended, so nothing more can be posted." | `src/events/connection.ts:54` |
| "Posting too fast. Wait a moment and try again." | `src/events/connection.ts:55` |
| "That post was too big for the event." | `src/events/connection.ts:56` |
| "Download" / "Try again" | `EventFiles.vue:14` |
| aria-label "Files posted to the event" | `EventFiles.vue:2` |

### Settings (`src/components/Settings.vue`)

| String | Where |
|---|---|
| "Settings" | `Settings.vue:19` |
| "Dark Mode" | `Settings.vue:52` |
| "Off" / "On" (always shows "On": it compares a boolean to `"light"`) | `Settings.vue:54` |

### Server texts the user never sees

The browser can't read the body of a refused WebSocket upgrade, and `createEvent` only checks the status (`src/events/create.ts:23`). These exist but never reach the screen: "Too many connections. Try again in a minute." (`worker/http.ts:120`), "Too many events. Try again in a minute." (`:140`), "Creating events isn't set up here" (`:137`), "Bot check failed" (`:152-153`), "Could not create the event" (`:161`), "Unknown room code" / "Unknown event" (`:108`), "Forbidden" (`:110`). Socket close reasons are not shown either: "room full", "too many messages", "message too big" (`worker/roomLogic.ts:51,58,122`), "wrong host link", "event full", "event expired", "unknown event" (`worker/eventLogic.ts:97,110,116,121`).

---

## 6. Needed but not in the code yet

Each item is a state or behaviour the framing asks for that has no code today.

| Needed | Framing | What exists today |
|---|---|---|
| **Remember last room, offer Rejoin** on open (not automatic) | Q1, W1 | Nothing stored. `localStorage` holds only dark mode and hue (`Settings.vue:94,109`). States to design: "last room known", "rejoining", "last room empty" (no one there yet: a room is created fresh, so it looks the same as connected-alone). |
| **Send to one device** instead of everyone | Q3, W6 | `PasteChannel.send` has no target (`src/pastes/types.ts:54`); `mesh.send` sends to all open channels (`src/room/mesh.ts:222-237`). |
| **Per-peer delivery state, "Arrived on `{device}`"** | Q3, W3, W6, §7.5 | No acknowledgement message in the data-channel protocol (`src/transfer/protocol.ts:24-27`). "Sent" means queued (`mesh.ts:237`). |
| **Receiver refusals reported to the sender** (too big, busy, failed) | W9 | Receiver ignores silently (`src/transfer/receive.ts:69`) and never replies. |
| **Sender on each received paste** ("from Pixel 8") | W5, §7.4 | `onPaste` doesn't carry the peer id (`src/room/mesh.ts:52`, `src/transfer/receive.ts:66,83`); `Paste` has no sender field (`src/pastes/types.ts:9-29`). |
| **Time on each paste** ("2 min ago") | §7.4 | No time field on `Paste`. Event items have `at` (`shared/eventMessages.ts:24`) but it's dropped (`src/events/session.ts:105`). |
| **Direct / relayed / connecting per peer** | W6, §7.5 | Only "channel open or not" (`mesh.ts:38`). Needs `getStats()` on the selected candidate pair. |
| **Stable device identity across reconnects** | W1, W6 | New id per socket (`worker/index.ts:38`), so avatar colour and identity change after every drop. |
| **Room QR code** | W2, §7.1 | QR only for event hosts (`EventBar.vue:34,116-121`). The `qrcode` package is already bundled. |
| **Paste anywhere, drop anywhere, Android share target** | W3, W4, §7.3 | Nothing. No paste/drop listeners; manifest has no `share_target` (`public/site.webmanifest`). |
| **Type suggested from content** (link, code, image, file) | W4, §7.3 | User picks a tab first (`UploadContainer.vue:11-66`). |
| **Code language shown and editable, line numbers, wrap** | W4 | highlight.js auto-detects; no language field in the paste (`src/transfer/protocol.ts:25`). |
| **Sender-formatted text** (toolbar, markdown shortcuts, allow-listed render) | Q7, §7.6 | Text is plain `text_content` (`src/pastes/types.ts:15-18`); no format field. |
| **Native skins by default, Signature skin in settings** | Q6, §7.8 | Only dark mode and a hue slider (`Settings.vue:20-76`). |
| **Cancel a send or download** | W3, W9 | No cancel path in `sendFiles` (`src/pastes/send.ts:28-55`) or `download` (`src/events/session.ts:74-96`). |
| **Retry only what failed** | W3, W9 | Emit again resends the whole selection, including files already sent (`FileUploader.vue:151-163`). |
| **Arrival you notice without looking** (sound, haptic, title/badge) | W5 | Nothing. |
| **Online/offline and background-tab awareness** | W9, §3 PWA limits | No `online`/`offline`/`visibilitychange` handling in `src/`. |
| **Presenter layout for the host** (never shows the host link) | W7, §7.7 | Host sees the full app with the QR panel inline (`EventBar.vue:32-50`). |
| **Event usage vs plan limits** (posts left, storage used, attendees out of 200) | W7, §3 | Plan name is known on the client (`src/events/connection.ts:24-25,121`) but not shown. Storage used isn't sent to the client at all. |
| **Confirm before ending an event** | W7 | End event acts at once (`EventBar.vue:17-20`); only Delete asks. |
| **Why a link didn't open** (bad code, bad event link) | W9 | Falls back to the start screen silently (`App.vue:180-188`). |
| **History of what I sent** (rooms) | W1, W6 | Sent pastes aren't added to the sender's own list. Event hosts do see theirs, because the event echoes posts back (`src/events/session.ts:107-112`). |

---

## 7. Gaps: states the code has but the UI never shows

1. **Refused vs dropped socket.** 429 (rate limit), 403 (origin) and a network failure all show "Connection lost. Reconnecting…", even before the first successful connect, and retry forever (`src/room/connection.ts:71-80`, `worker/http.ts:110,120`). The 429 text exists on the server but can't be read by the browser.
2. **Reconnect progress.** Attempt number and the next delay exist (`connection.ts:59,78-80`) but aren't shown. There is no "Try now".
3. **Socket drop drops every peer link** (`connection.ts:73-75` → `mesh.ts:207-208`), killing transfers in both directions. The UI only says "Reconnecting…".
4. **Device returns as someone new.** New id and new avatar colour after each reconnect (`worker/index.ts:38`, `src/room/avatar.ts:18`).
5. **STUN-only rooms.** When the room hands out no TURN servers (`worker/turn.ts:38,42-45`), devices on strict networks can never connect. The client knows (`connection.ts:93`, `iceServers: null`) but shows nothing; the peer just stays "connecting…".
6. **Link retrying vs first connect.** Both are the same faded avatar (`RoomBar.vue:6-7`); a peer that can never connect looks the same as one that is about to. The code even retries forever (`mesh.ts:155-167`).
7. **"Direct" is really "open".** `RoomBar` labels an open data channel as `direct` (`RoomBar.vue:50`), which can be relayed.
8. **Ignored room errors.** `rate-limited`, `unknown-peer` and the others are dropped by the client (`connection.ts:104-106`).
9. **Partial sends reported as "Sent".** Peers still connecting are skipped (`mesh.ts:223-225`); receivers can refuse silently (`receive.ts:69`). And the reverse: "failed" is shown even when some peers got everything (`mesh.ts:237`).
10. **Stuck incoming rows.** A transfer abandoned when the link closes is never marked failed (`receive.ts:121-123`, `mesh.ts:140,151`), so its row stays at its last percent until the room is left (`App.vue:186`).
11. **Rejected pastes.** `readIncomingPaste` and `parseControl` failures vanish (`App.vue:196-197`, `protocol.ts:58-90`).
12. **List cap.** Oldest pastes drop without notice at 100 (`list.ts:38`); events can hold 500 posts (`shared/plans.ts:29`), so attendees miss older ones.
13. **List outlives the room.** Pastes from the previous room stay after Leave and in the next room (`App.vue:134-137,164-165`).
14. **Limit is a batch total, shown as 95.37 MB.** `selection.ts:88-95` applies 10⁸ bytes to the whole selection; `formatBytes` divides by 1024 (`utils/index.ts:7-17`). In events the plan allows 100 MiB per file (`plans.ts:26`) but the selection still caps the batch at 10⁸ bytes. The comment in `limits.ts:1-2` still refers to the old relay.
15. **Event refusals after "Sent".** The composer says "Sent" and the refusal arrives later as an `EventBar` notice (`src/events/session.ts:186`, `src/events/connection.ts:138-143`).
16. **Event upload refusals get the room message.** 410 (event ended) and 403 become "failed" → "The connection dropped. Not everything was sent" (`events/session.ts:174`, `UploadContainer.vue:124`).
17. **Undecryptable event posts.** Dropped silently (`events/session.ts:101-102`); a wrong key looks like an empty event.
18. **Why a download failed.** Expired, missing, network or corrupt all become "Try again" (`events/download.ts:24-65`, `EventFiles.vue:14`).
19. **Deleted vs timed out vs taken down.** All show "This event's resources have expired." (`EventBar.vue:67`); after 30 days the same link says "This event doesn't exist." (`worker/eventLogic.ts:7,94-99`).
20. **Live event's 7-day limit.** While live, "Everything here is deleted `{date}`" shows the 7-day cap, which reads as if the event is already scheduled for deletion (`worker/eventLogic.ts:62`, `EventBar.vue:12-14`).
21. **Composer visible when it can't send.** In a room it shows while connecting, reconnecting or full (`App.vue:114`); for a host it shows while reconnecting (`App.vue:113`).
22. **Clipboard failures.** Copy link and Copy attendee link fail silently (`RoomBar.vue:75`, `EventBar.vue:128`); paste-from-clipboard shows a raw browser `alert` (`TextUploader.vue:36`).
23. **Lost drafts.** Switching composer tab throws away typed text and picked files (`UploadContainer.vue:81-84`).
24. **Settings label bug.** Dark mode always says "On" (`Settings.vue:54`).
25. **Third-party requests.** Google Fonts and cdnjs animate.css are loaded on every visit (`src/App.vue:237-238`), against the "no third-party requests" constraint in the framing (§3). The rework should bundle fonts and drop animate.css.
