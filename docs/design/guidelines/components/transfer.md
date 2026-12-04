# Transfer

**Workflows:** W3, W5, W6, W9 (and W1, W4 for text) **Issues:** #32 acks and refusals, #33 send to one device, #41 cancel and retry only what failed, #23 socket drop kills links, #26 stuck incoming rows, #37 background/offline and wake lock, #36 can't-connect state, #35 stable device identity, #34 sender and time on pastes, #28 size limit

## Job

Show where a paste is after Send, on every device it's going to (waiting, moving, arrived, or failed and why), and let the user cancel or retry only what didn't arrive. On the receiving side, show what's on its way, from whom, and what happened if it didn't make it.

**One rule shapes the whole spec: the in-flight paste *is* its timeline card.** There is no separate transfer list, progress panel or "Files arriving" strip. An outgoing paste appears in the timeline the moment Send is pressed, as your own card ("You"), and carries its delivery state until it's done. An incoming file appears as a card from the moment it's announced and turns into the finished card in place. [Timeline](timeline.md) owns the card layout; this spec owns the delivery area on it, the details view, and every state.

## Anatomy

**Outgoing card, compact** (delivery area at the card's foot):

```
┌───────────────────────────────────────────┐
│ You · now                                 │
│ [thumb] holiday.jpg · 4.1 MB              │ ← card body (timeline / previews)
│ ───────────────────────────────           │
│ (◔M)(◑P)(✓i)  Sending · 45 %        [✕]   │
└───────────────────────────────────────────┘
  │             │                     └ cancel
  │             └ status line: phase word + number
  └ recipient avatars, each with a progress ring and a state badge
```

**Multi-file send** (one card for the batch):

```
│ You · now                                 │
│ [▦][▦][▦] 40 files · 1.2 MB               │
│ (◔M)(◔P)  12 of 40 files · 30 %   [✕]     │
```

**Delivered:**

```
│ (✓M)(✓P)(✓i)  Arrived on all 3       ✓✓   │
```

**Partial / failed:**

```
│ (✓M)(✓i)(!P)  Arrived on 2 of 3           │
│ Pixel 8 left before it finished.          │
│                            [Send again]   │
```

**Details view** (`overlay`; opened by tapping the delivery area):

```
┌ Delivery ─────────────────────────────────┐
│ holiday.jpg · 4.1 MB · sent 14:02         │
│                                           │
│ (M) MacBook        ✓✓ Arrived 14:02       │
│ (P) Pixel 8        ! Left before the end  │
│                     [Send again]          │
│ (i) iPad           ◔ 2.1 of 4.1 MB · 3 s  │
│                                           │
│ Files (multi-file sends)                  │
│ note-01.txt   ✓✓ all                      │
│ note-02.txt   ✓ 2 of 3 · [Send again]     │
│ …                                         │
│                    [Cancel the rest]      │
└───────────────────────────────────────────┘
```

**Incoming card** (from file-meta until it's done):

```
┌───────────────────────────────────────────┐
│ (P) Pixel 8 · now                         │
│ [icon] report.pdf · 25 MB                 │
│ ▓▓▓▓▓▓▓▓░░░░░░░░  Receiving · 8 of 25 MB [✕]│
└───────────────────────────────────────────┘
```

**Presence echo:** while you send, each recipient's avatar in the presence row or sidebar shows the same ring ([presence](presence.md) owns the avatar; this spec feeds it).

## Content and data

| Value | Source today | Change needed |
|---|---|---|
| Recipients | Every open data channel at send time (`mesh.send`, `src/room/mesh.ts`) | Everyone or one device (#33); the recipient set is fixed when Send is pressed |
| Bytes sent | `onProgress` averaged across peers (`mesh.ts`); `FilesProgress` across files (`src/pastes/send.ts`) | **Per device** bytes (part of #32/#33) |
| Sent | All open channels accepted the data (`mesh.ts`); inventory §2.3 "sent" | Becomes "handed over" (one tick) |
| Arrived | Not available (inventory §6) | `ack` per paste per device (#32) |
| Refused | Silent on the receiver (`src/transfer/receive.ts:69`) | `refused` with `too-big` / `busy` / `invalid` (#32) |
| Cancel | None (inventory §6) | Per file, both sides told (#41) |
| Retry | Emit resends the whole selection (inventory §2.3 "failed") | Only failed (file, device) pairs (#41) |
| Incoming progress | `Progress` from `createReceiver` (`receive.ts`) | Add sender id (#34) and a failed reason (#26) |
| Sender name, avatar | Not carried (inventory §6) | #34, names from [presence](presence.md) |
| Concurrency | Sender sends files one at a time (`sendFiles`); receiver takes 4 files at once per sending device (`MAX_INCOMING`) | Same; `busy` makes the sender wait instead of losing the file (#32) |
| Text | One JSON message, ≤ 200 KB, no progress (`transfer/send.ts`); the receiver's `parseControl` also drops anything over 200 KB | Same; larger text goes as a file (composer "Send as file") |
| Event posts | Encrypted upload in ~8 MB parts (`src/events/upload.ts`); refusals arrive later as notices (inventory §2.3, §2.7) | Same card states, worded for events ([events](events.md)) |

**Fixtures:** `size-medium-25mb.bin` (progress over seconds), `size-at-limit.bin` (minutes on a slow link, wake lock), `size-over-limit.bin` (refused before sending; and by an old receiver), `many/` (40 files, more than the receiver's 4 at once), `image-photo-landscape.png` (thumbnail on an in-flight card), `code-ts` (text: no progress, straight to Sent/Arrived), `large-json` (over the text limit; goes as a file), the 250-character file name (truncation in the details view), `ملف عربي.txt` (right-to-left name in status lines).

**Correction to fixtures finding 1:** in rooms, text *is* limited, to 200 KB, on both ends (`fitsInMessage` on send, `parseControl` on receive). The missing limit is only in `readIncomingPaste`, which also serves events, where posts are capped at 64 K characters encrypted (inventory §4). The transfer UI therefore never shows progress for text; large text becomes a file in the composer.

## States

### Per device (one recipient of one paste)

These are the badges on each recipient avatar and the rows in the details view.

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Waiting for the link | Recipient listed but data channel not open (inventory §2.2 "connecting") | Avatar faded, indeterminate ring | Cancel | `transfer.device.connecting`: "Connecting to {device}…" |
| Waiting its turn | An earlier send from this device is still going to this recipient, or the recipient said `busy` (#32) | Avatar with a small clock badge | Cancel | `transfer.device.queued`: "Waiting for earlier files to finish" / busy: `transfer.device.busy`: "{device} is receiving other files. This one goes next." |
| Can't reach | Link not open after 30 s **(open: threshold)**, or the peer link is in the can't-connect state (#36) | `danger` badge | Retry; Cancel | `transfer.device.unreachable`: "Couldn't connect to {device}." + with no relay (#36) the reason `peer.no-relay` |
| Sending | Bytes going into this device's channel | Determinate ring around the avatar | Cancel | `transfer.device.sending`: "{sent} of {total}" |
| Handed over (Sent) | Every byte handed to the channel; no `ack` yet. Without #32 this is the final state | One tick | — | `transfer.device.sent`: "Sent to {device}" |
| Arrived | `ack` from the device after it checked and listed the paste (#32) | Two ticks, `success` colour on the badge | — | `transfer.arrived`: "Arrived on {device}" |
| No ack | Handed over but no `ack` within 30 s after the last byte **(open: threshold)** | One tick stays; details say so | Retry | `transfer.device.no-ack`: "Sent, but {device} hasn't confirmed it." |
| Refused: too big | `refused: too-big` (#32), e.g. an older device with a lower limit | `danger` badge | Remove it from this device; nothing to retry | `transfer.refused-too-big`: "{device} didn't take it: over its {max} limit." |
| Refused: busy | `refused: busy`, the receiver already has 4 files arriving from you (`receive.ts`) | Treated as *Waiting its turn*; sent again automatically when one finishes | — | (as Waiting its turn) |
| Refused: invalid | `refused: invalid`: the receiver couldn't read it (`readIncomingPaste` or chunks didn't add up) | `danger` badge | Retry | `transfer.device.refused-invalid`: "{device} couldn't read it. Send it again?" |
| Cancelled by them | Receiver cancelled (#41) | Neutral badge (not an error) | Retry | `transfer.cancelled-by-receiver`: "{device} cancelled it." |
| Left | Recipient left the room mid-send (inventory §2.2 "peer left") | `danger` badge, avatar greyed | Retry when it's back | `transfer.peer-left`: "{device} left before it finished. Send again?" |
| Link dropped | Data channel closed mid-file (inventory §2.3 "failed"; `transfer/send.ts` reject) | `danger` badge | Retry (waits for the link) | `transfer.device.dropped`: "The connection to {device} dropped at {percent} %." |

### Per paste (the card's status line, summarising its devices)

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Queued | Send pressed while no recipient link is open yet, or behind another send | Card in the timeline with faded avatars; no bar | Cancel | `transfer.queued`: "{count, plural, one {Waiting for {device}…} other {Waiting for # devices…}}" |
| Sending (one file or text) | First byte out | Recipient rings; status with percent of all bytes to all recipients | Cancel; open details | `transfer.sending`: "Sending to {devices} · {percent} %" |
| Sending (many files) | `sendFiles` | Files done of total, percent | Cancel the rest; open details | `transfer.sending-many`: "{done} of {count} files · {percent} %" |
| Slow transfer | Over 10 MB and the estimate is stable for 3 s | Time left in the status | — | `transfer.time-left`: "about {duration} left" |
| Sent (no #32 yet) | Handed to every recipient | One tick | — | `transfer.sent`: "Sent to {devices}" |
| Arrived, one recipient | `ack` | Two ticks | — | `transfer.arrived`: "Arrived on {device}" |
| Arrived, everyone | `ack` from **all** recipients (analogues A8: two ticks only when everyone has it) | Two ticks | — | `transfer.arrived-all`: "{count, plural, one {Arrived on {device}} other {Arrived on all # devices}}" |
| Partly arrived, still going | Some acked, others sending or waiting | Ticks on acked avatars, rings on the rest | Cancel the rest | `transfer.partly-going`: "Arrived on {arrived} of {count} · still sending" |
| Partly arrived, done | Every device finished, at least one failed (inventory gap 9: no longer "failed" when some got it) | Status in `text` with a warning icon, plus the first failure's reason | Retry the failed ones | `transfer.arrived-some`: "Arrived on {arrived} of {count} devices" + first reason line |
| Failed everywhere | No device got it | `danger` status and reason | Send again (`transfer.retry`); Remove the card | `transfer.failed`: "Didn't arrive on {device}. Send again?" (one recipient, plus the device reason); several: `transfer.failed-all`: "Didn't arrive on any device." + reason |
| Cancelled | You pressed Cancel (#41) | Card stays dimmed with "Cancelled"; files that already arrived stay arrived | Send again; Remove | `transfer.cancelled`: "Cancelled. Arrived on {arrived} of {count} before that." ({arrived} = 0: "Cancelled. Nothing arrived.") |
| Room connection lost | Socket closed (inventory §2.1 "reconnecting"). Today every link dies with it (#23) | Every unfinished device becomes *Link dropped*; [shell](shell.md) shows the connection banner | Retry once back (button disabled until then) | `transfer.room-lost`: "Lost the connection to the room, so sending stopped. Send again once you're back." |
| Room back, device returned | Reconnect; the device is back (same device after #35; before #35 it looks like a new device) | Retry becomes active; with #35 retry targets the same device | Retry | `transfer.can-retry`: "{device} is back. Send again?" |
| Went to the background | Page hidden during a transfer and resumed later (iOS suspends WebRTC; Android freezes after ~1 min, PR §7; #37) | Unfinished devices fail with this reason | Retry | `transfer.backgrounded`: "Stopped when Paste Deck went to the background. Keep it open until sending finishes." |
| Offline | Browser `offline` (#37) | As room lost, with the offline reason | Retry when online | `transfer.offline`: "You went offline. Send again when you're back online." |
| Leaving mid-transfer | Leave, close or reload with transfers going (analogues A13) | `confirm`; browser `beforeunload` prompt on close/reload | Stay or leave | `app.leave-mid-transfer` (owned by [shell](shell.md#shell-level-states), one confirmation per Leave) / `app.leave-anyway`, `app.stay` |
| Event: posting | Host upload (inventory §2.7 "posting") | Bar jumps per ~8 MB part; no device avatars | Cancel **(open: needs #41 for uploads)** | `event.host.posting`: "Posting…" (files add the percent) |
| Event: posted | Socket write done (`events/session.ts`) | One state, no ticks (no per-attendee delivery) | — | `event.host.posted`: "Posted" |
| Event: refused after posting | `too-many-posts`, `event-ended`, `rate-limited`, `too-big` notices (inventory §2.3, gap 15) | The card changes to failed with that reason, instead of a separate bar notice | Retry (except ended/full) | `event.host.refused-posts-full`, `event.host.refused-ended`, `event.host.refused-rate-limited`, `event.host.refused-post-too-big` (texts in [16-content](../16-content.md#eventhost), shared with [events](events.md)) |
| Event: upload refused | 410 / 403 / 507 / network (inventory gap 16) | Failed with the real reason, never the room's "connection dropped" | Retry where it can work | `event.host.refused-ended` (410), `event.host.refused-storage-full` (507), `event.host.refused-not-host` (403), `event.host.upload-failed` (network, 5xx) |
| Reduced motion | `prefers-reduced-motion` | Rings and bars still fill (they carry information), without easing flourishes; the Signature travelling card is replaced by the line fill only | Same | — |

### Incoming

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Text arrives | `text`/`code` control message (inventory §2.4) | No in-flight state: the card appears done (timeline owns the arrival) | — | — |
| Announced | `file-meta` accepted (inventory §2.4 "file announced") | Incoming card: sender, name, size, empty bar | Cancel | `receive.announced`: "{device} is sending {name}" |
| More waiting | Sender's batch has more files than are arriving now (needs the `batch: { id, index, count }` field on `file-meta` proposed in [timeline](timeline.md)) | The timeline's group card shows the count: "12 of 40 arrived · 4 arriving now" | Cancel all | `receive.batch`: "{device} is sending {count} files · {arrived} of {count} arrived" |
| Receiving | In-order chunks (inventory §2.4 "file arriving") | Determinate bar (`progress` flag) and bytes | Cancel | `receive.receiving`: "Receiving · {received} of {total}" |
| Slow | Over 10 MB, stable estimate | Time left | — | `transfer.time-left`: "about {duration} left" |
| Stalled | No chunk for 15 s while the link is open **(open: threshold)** | Bar stops; note | Cancel; keep waiting | `receive.stalled`: "Nothing from {device} for a while. Still waiting." |
| Done | `file-end` with the right size and `readIncomingPaste` ok (inventory §2.4 "file arrived") | The card becomes the normal paste card in place; timeline handles the arrival notice (sound, `haptics`, title, new pill) | Copy / Open / View / Save | (timeline) |
| Failed: damaged | Out-of-order chunk, too much data, wrong total (inventory §2.4 "file failed") | Card turns failed with reason; stays until dismissed (no longer vanishes after 5 s) | Dismiss | `receive.damaged`: "{name} arrived damaged. Ask {device} to send it again." |
| Failed: sender disconnected | Link closed mid-file (inventory §2.4 "file abandoned", #26) | Failed card, no longer stuck at its last percent | Dismiss | `receive.sender-left`: "{name} didn't arrive: {device} disconnected before it finished." |
| Failed: room lost | Socket drop takes the link with it (#23) | Same as above, with the room reason | Dismiss | `receive.room-lost`: "Lost the connection to the room before {name} finished." |
| Failed: backgrounded | This device went to the background mid-file (#37) | Failed card | Dismiss | `receive.backgrounded`: "Stopped when Paste Deck went to the background. Ask {device} to send it again." |
| Cancelled by sender | #41 | Card removed after a short "Cancelled" | — | `receive.cancelled-by-sender`: "{device} cancelled {name}." |
| Cancelled by you | You pressed ✕ (#41) | Card removed; the sender is told | Undo for 10 s **(open: undo needs the sender to resume)** | `receive.cancelled`: "Cancelled {name}." With `app.undo` |
| Refused: too big | `file-meta` over this device's limit (inventory §2.4 "file refused silently") | One compact notice card (coalesced per sender) | Dismiss | `receive.refused-too-big`: "{device} tried to send {name} ({size}), over the {max} limit." |
| Rejected | Unreadable message or `readIncomingPaste` null (inventory §2.4 "paste rejected", gap 11) | Owned by [timeline](timeline.md) (`receive.rejected` row). With #32 the sender is also told (`refused: invalid`) | — | `receive.rejected` |
| Many arriving | Several senders at once | Each sender's card on its own | — | — |
| Hidden tab | Page hidden on desktop while receiving | Tab title shows progress, then the arrival ([timeline](timeline.md)) | — | `receive.title`: "{percent} % · Paste Deck" |

## Behaviour

1. **Send creates the card.** The composer hands the paste to the timeline with a fixed recipient set (everyone reachable or listed at that moment, or the one device chosen, #33). Devices that join later aren't added. The card is pinned to the newest end of the timeline and the list scrolls to it.
2. **Order of work.** Per recipient, pastes from this device go in the order they were sent; files of a batch go one at a time (`sendFiles`). Recipients are served in parallel (analogues X6: no queue across people). A `busy` refusal (#32) makes that file wait for the recipient's next free slot; the user sees *Waiting its turn*, not a failure.
3. **Progress numbers.** A device's ring = bytes handed to that device's channel ÷ bytes for that device. The card's percent = all bytes handed to all recipients ÷ (bytes × recipients). The ring and the percent move at most 10 times a second. Time left appears only for transfers over 10 MB, after the estimate has been stable for 3 s, rounded ("about 20 s left", "about 2 min left"); it's in the status line on medium and expanded layouts and in details everywhere.
4. **Ticks.** One tick = handed over. Two ticks = the device confirmed it listed the paste (#32). "Everyone" shows two ticks only when every recipient has confirmed; until then "Arrived on 2 of 3". **Until #32 ships, the card never says "Arrived"**: it ends at "Sent to …" (principle 3).
5. **Details view.** Tapping the status line or the avatars opens the delivery details (`overlay`): one row per device with state, time and its own Retry; for multi-file sends, one row per file with "all" / "k of n" and its own Retry. Esc or back closes it.
6. **Cancel (#41).** ✕ on the card (`transfer.cancel`), or "Cancel the rest" (`transfer.cancel-rest`) in details. Cancels every unfinished (file, device) pair and tells the receivers; finished ones stay. On a single-device card ✕ cancels at once. On a multi-device card that has already arrived somewhere, ✕ asks with `confirm`: `transfer.cancel-confirm`: "Stop sending to the {n} devices still waiting? It has already arrived on {k}." / "Stop sending", "Keep sending".
7. **Retry (#41).** The retry button (`transfer.retry`: "Send again") resends only the failed (file, device) pairs, to the same devices. It's disabled with a reason while the device isn't reachable (`transfer.retry-waiting`: "Send again when {device} is connected"). A device that left and came back is the same device only after #35; before #35, Retry on a left device offers "Send to everyone instead" **(open)**. Refused-too-big pairs aren't retried.
8. **Remove.** A finished or failed outgoing card can be removed from the list with the `menu` (timeline's action). Removing a card that's still sending cancels it first.
9. **Wake lock and leaving.** While any file transfer is active, in either direction, hold a Screen Wake Lock (PR §7: iOS 18.4+ home-screen apps, Android, desktop) and release it 2 s after the last one ends; re-acquire on `visibilitychange` → visible if a transfer is still active. Where it isn't available (iOS Safari tab before 18.4, PR §7), show once on transfers over 10 MB: `transfer.keep-open`: "Keep Paste Deck open and the screen on until this finishes." Closing or reloading with transfers active triggers `beforeunload`; Leave triggers `app.leave-mid-transfer`.
10. **Backgrounding.** On `visibilitychange` → hidden during a transfer, nothing is shown (the user can't see it). On return, if the links died (iOS always; Android after ~1 min), every unfinished pair fails with `transfer.backgrounded` / `receive.backgrounded`; the room rejoin is [shell](shell.md)'s job. If the links survived (desktop, short Android switches), the transfer simply continues.
11. **Room drop (#23).** Today a socket drop closes every link, so every unfinished pair fails with *Room connection lost*, and Retry waits for the room. After #23, a socket drop alone doesn't touch transfers; only a closed data channel does.
12. **Incoming placement.** An incoming file's card is inserted at the newest end when announced, so it doesn't jump when it finishes. It follows the timeline's pinning rule: if the user has scrolled away, the "New" pill announces it ([timeline](timeline.md)), not each progress step.
13. **Incoming cancel (#41).** ✕ on an incoming card stops it, frees its buffer and tells the sender, who sees *Cancelled by them*.
14. **Failure notices.** Failed incoming cards stay in the list until dismissed (they're history: "it didn't come"); repeated refusal or rejection notices from one sender are merged into one card with a count.
15. **Where progress shows (`progress` flag).**

    | Place | ios | android | desktop | signature |
    |---|---|---|---|---|
    | Recipient avatar on the card | Thin determinate ring, system style | Ring; wavy while active (Expressive) | Compact ProgressRing | Seat glow fills ([15-visualisation](../15-visualisation.md)) |
    | Card | Status line text; no bar | Wavy linear bar under the body while active, plain linear when idle/stalled | Linear bar in the status line (`windows` ProgressBar) | The card travels along a line to each seat; the line fills ([15-visualisation](../15-visualisation.md)) |
    | Presence row / sidebar | Ring on the avatar | Ring on the avatar | Ring plus "Sending · 45 %" under the device name in the sidebar | Seats around the table |
    | Outside the app | — | — | Tab title "45 % · Paste Deck" when hidden; `setAppBadge` not used for progress | — |
    | Status after it ends (`status` flag) | Inline on the card only | Snackbar for failures and partial delivery with "Send again", 10 s (it has an action, 17 §1); success stays inline | Inline; InfoBar (`windows`) / footer (`mac`) for failures | Inline |

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Progress | Ring and text only (`progress`) | Wavy ring and bar | ProgressRing / ProgressBar | Table line fill and travelling card |
| Failure feedback (`status`) | Inline on the card | Inline plus snackbar with Send again (10 s) | Inline plus footer / InfoBar | Inline |
| Details view (`overlay`) | Sheet, medium detent | Bottom sheet | Popover anchored to the status line (`mac`), flyout (`windows`) | Follows the device family |
| Cancel confirm (`confirm`) | Action sheet | Dialog | Dialog | Follows the device family |
| Haptics (`haptics`) | Off | `vibrate(15)` when a send fully arrives and when an incoming file is done | Off | Follows the device family |
| Tick glyphs | SF-like checkmarks (Lucide `check` / `check-check`) | Material `done` / `done_all` | Lucide | Lucide, 2.25 stroke |

## Motion

Moments and tokens are defined in [13-motion](../13-motion.md) and the Signature table in [15-visualisation](../15-visualisation.md); this table only names them.

| Trigger | What moves | Token | Reduced motion |
|---|---|---|---|
| Card appears on Send | The "send" moment: the draft becomes the card | `motion.spring` | Fade in, `motion.short` |
| Progress | Ring and bar length (`transform: scaleX` / stroke offset), throttled to 10 Hz | Linear between updates, no spring | Same (information) |
| Device arrives (tick) | Badge morphs ring → tick | `motion.short`, `easeStandard` | Instant swap |
| All arrived | Status text cross-fades; a brief pulse on the tick | `motion.medium`, `easeEnter` | Cross-fade only |
| Failure (M8) | Badge changes to `danger`; the reason line is inserted and the card's neighbours move with FLIP | `motion.short`, `easeStandard` | Instant |
| Signature transfer | Card travels along the line to the seat, line fills | `motion.spring` along a path ([15-visualisation](../15-visualisation.md)) | Line fills only, no travelling card |
| Incoming done (M10) | Placeholder content cross-fades into the finished card; if the height changes, cards below move with FLIP (never a `height` animation, 13 §9 P2) | `motion.medium` + `motion.easeStandard` | Instant swap |
| Card cancelled / removed | Collapse | `motion.short`, `easeExit` | Fade |

## Accessibility

- Each in-flight card's delivery area is a `group` named "Delivery"; each recipient avatar has `role="img"` with a name like "MacBook: sending, 45 %" / "MacBook: arrived".
- Progress uses `role="progressbar"` with `aria-valuenow` and `aria-valuetext` ("8 of 25 MB from Pixel 8"). Progress isn't announced continuously.
- Announcements: start ("Sending holiday.jpg to 3 devices") and finish ("Arrived on all 3" / "Arrived on 2 of 3 devices. Pixel 8 didn't take it: over its 50 MB limit") go through the **polite** live region; failures (failed everywhere, room lost, incoming failed) through the **assertive** one. Incoming: "Pixel 8 is sending report.pdf, 25 MB" (polite), then the timeline's arrival announcement.
- Ticks and colours always come with words in the status line or the accessible name (principle 7).
- Cancel and Send again have names that say what and where: "Cancel sending holiday.jpg", "Send holiday.jpg again to Pixel 8" (`transfer.retry`).
- After Cancel or Send again, focus stays on the card; after Remove, it moves to the next card.
- The details view takes focus on its heading and returns it to the status line on close.
- Targets meet `size.target`; the ✕ on a card has the full target even if its glyph is small.

## Acceptance checks

- Pressing Send adds `data-test="card-outgoing"` with the paste id to the timeline immediately, in state `queued` or `sending`; no separate transfer list exists.
- Without #32, no element with `data-test="delivery-arrived"` is ever rendered; the final state is "Sent to …".
- With #32 and fake meshes (`src/test/webrtc.ts`) for 3 devices, where one refuses `too-big`: the card shows "Arrived on 2 of 3", the refusing avatar has `data-state="refused-too-big"`, and Retry isn't offered for it.
- Closing one fake data channel mid-file marks only that device `dropped`; the others finish; Retry resends only to that device and only the unfinished files (#41).
- Sending `many/` to a receiver with `MAX_INCOMING` = 4 never loses a file: files beyond 4 show *Waiting its turn* and all 40 arrive.
- Cancel on a 25 MB send stops the chunks within one buffer drain, and the receiver's card shows `receive.cancelled-by-sender`.
- An incoming file whose link closes mid-transfer shows `data-test="incoming-failed"` with `receive.sender-left` (no stuck percent, #26).
- Hiding the page (simulated `visibilitychange`) and closing the channels marks unfinished pairs `backgrounded` on return.
- The wake lock is requested when the first file chunk goes out and released 2 s after the last transfer ends (`navigator.wakeLock` fake).
- `beforeunload` is set only while a transfer is active.
- Progress callbacks are throttled to at most 10 UI updates per second per card.
- Live regions get exactly one polite message at start and one at the end of a send; failures go to the assertive region.
- Event host: a `too-many-posts` notice after "Posted" turns that post's card failed with `event.host.refused-posts-full`; a 410 upload shows `event.host.refused-ended`, never the room's dropped-connection text.
- Reduced motion: no translate/scale transitions on the card; progress still fills.
