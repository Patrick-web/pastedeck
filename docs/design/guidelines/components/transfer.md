# Transfer

**Workflows:** W3, W5, W6, W9 (and W1, W4 for text). **Issues:** #32 acks and refusals, #33 send to one device, #41 cancel and retry only what failed, #23 socket drop kills links, #26 stuck incoming rows, #37 background/offline and wake lock, #36 can't-connect state, #35 stable device identity, #34 sender and time on pastes, #28 size limit.

## Job

Show where a paste is after Send, per device (waiting, moving, arrived, failed and why), and let the user cancel or retry only what didn't arrive. On the receiving side, show what's coming, from whom, and what happened if it didn't make it.

**Two places, one state.** Every transfer shows in two places that always agree:

1. **The board** ([15 §3](../15-visualisation.md#3-the-room-board)): the trace from your chip to each device package lights in steps by bytes; the package shows the state word (`SENDING 40%`, `ARRIVED`, `FAILED`).
2. **The card:** the in-flight paste *is* its timeline card. No separate transfer list or progress panel. [Timeline](timeline.md) owns the card; this spec owns its delivery area, the details list and every state.

## Anatomy

**Outgoing card, delivery area** (card foot, under a subtle rule):

```
┌───────────────────────────────────────────┐
│ You → Everyone                    14:02   │
│ [▦] holiday.jpg · 4.1 MB                  │
│ ───────────────────────────────────────── │
│ ▮▮▮▮▮▮▮▮▯▯▯▯▯▯▯▯▯▯▯▯  SENDING 40%    [✕]  │
│ MACBOOK ✓✓  PIXEL 8 ▸  IPAD ·             │
└───────────────────────────────────────────┘
  │                      │              └ cancel
  │                      └ state word, label face, tabular numbers
  └ 20-cell stepped meter: all bytes to all recipients
  recipient tags: square, label face, one glyph each (· waiting, ▸ moving, ✓ sent, ✓✓ arrived, ! failed)
```

**Done / partial / failed:**

```
│ ✓✓ ARRIVED ON ALL 3                       │
│ ! ARRIVED ON 2 OF 3                       │
│ Pixel 8 left before it finished. [Send again]
```

**Details list** (tap the delivery area; sheet on compact, popover on expanded): a [PList](list.md), one row per device (leading device icon, title = name, trailing = state word, its own **Send again**), then for multi-file sends one row per file ("all" / "2 of 3"), then **Cancel the rest**.

**Incoming card** (from announcement until done):

```
│ Pixel 8                               now │
│ [▤] report.pdf · 25 MB                    │
│ ▮▮▮▮▮▮▯▯▯▯▯▯▯▯▯▯▯▯▯▯  RECEIVING 32%  [✕]  │
```

*Prototype gap:* `PCard.vue` draws smooth scaleX bars and sentences ("Arriving from Pixel 8… 40%", "Downloading and decrypting on this device… 40%"), and round avatars with rings for recipients. Replace with the 20-cell stepped meter, state words (`RECEIVING 40%`, `DECRYPTING 40%`) and square recipient tags.

## Content and data

| Value | Source today | Change needed |
|---|---|---|
| Recipients | Every open data channel at send time (`mesh.send`, `src/room/mesh.ts`) | Everyone or one device (#33); fixed when Send is pressed |
| Bytes sent | `onProgress` averaged across peers (`mesh.ts`); `FilesProgress` across files (`src/pastes/send.ts`) | Per-device bytes (#32/#33) |
| Sent | All open channels accepted the data | "Handed over" (one tick) |
| Arrived | Not available | `ack` per paste per device (#32) |
| Refused | Silent on the receiver (`src/transfer/receive.ts`) | `refused` with `too-big` / `busy` / `invalid` (#32) |
| Cancel / retry | None; retry resends everything | Per file, both sides told; retry only failed (file, device) pairs (#41) |
| Incoming progress | `Progress` from `createReceiver` | Sender id (#34), failed reason (#26) |
| Concurrency | Sender: one file at a time (`sendFiles`). Receiver: 4 files at once per sender (`MAX_INCOMING`) | `busy` makes the sender wait, not lose the file |
| Text | One JSON message ≤ 200 KB, no progress (`transfer/send.ts`, `parseControl`) | Larger text goes as a file (composer) |
| Event posts | Encrypted upload in 8 MB parts (`src/events/upload.ts`) | Same card states, event wording ([events](events.md)) |

**Fixtures:** `size-medium-25mb.bin`, `size-at-limit.bin` (wake lock), `size-over-limit.bin`, `many/` (40 files, over the receiver's 4), `image-photo-landscape.png`, `code-ts` (text: no progress), `large-json` (over the text limit), the 250-character name, `ملف عربي.txt`.

## Progress rules

- **Steps, never smooth.** Meter cells lit = `floor(progress × 20)`; all 20 only when the transfer is complete (`litSteps` in `roomModel.ts`). The board uses the same rule per trace.
- A device's progress = bytes handed to its channel ÷ its bytes. The card's = all bytes to all recipients ÷ (bytes × recipients).
- UI updates at most 10 per second; the percent in the state word uses tabular numbers.
- Time left appears only over 10 MB, after the estimate is stable for 3 s: `about 20 s left`, in the details list.
- Text has no progress: the card goes straight to `SENT` / `ARRIVED`.

## States

### Per device (board package word, recipient tag, details row)

| State | Trigger | Board word | Tag | Can do | Details text (key) |
|---|---|---|---|---|---|
| Connecting | Channel not open (inventory §2.2) | `CONNECTING` (package dashed, ratsnest trace) | · | Cancel | `transfer.device.connecting`: "Connecting" |
| Waiting its turn | Earlier send still going, or `busy` (#32) | `WAITING` | · | Cancel | `transfer.device.queued`: "Waiting" |
| Can't reach | Not open after 30 s **(open: threshold)**, or can't-connect (#36) | `CAN'T CONNECT` (package border danger, no trace) | ! | Send again; Cancel | `transfer.device.unreachable`: "Can't connect" |
| Sending | Bytes going out | `SENDING 40%` | ▸ | Cancel | `transfer.device.sending`: "{sent} of {total}" |
| Sent | All bytes handed over, no ack. Final state until #32 | `SENT` | ✓ | — | `transfer.device.sent`: "Sent" |
| Arrived | `ack` (#32) | `ARRIVED` (success, then settles) | ✓✓ | — | `transfer.arrived`: "Arrived" |
| No ack | No ack 30 s after the last byte **(open)** | `SENT` | ✓ | Send again | `transfer.device.no-ack`: "Sent · not confirmed" |
| Refused: too big | `refused: too-big` | `FAILED` | ! | — (no retry) | `transfer.refused-too-big`: "Over its {max} limit" |
| Refused: busy | `refused: busy` | as Waiting | · | — | as Waiting |
| Refused: invalid | `refused: invalid` | `FAILED` | ! | Send again | `transfer.device.refused-invalid`: "Couldn't read it" |
| Cancelled by them | Receiver cancelled (#41) | — | — | Send again | `transfer.cancelled-by-receiver`: "Cancelled by {device}" |
| Left | Device left mid-send | `LEFT EARLY` (package dotted, fades) | ! | Send again when back | `transfer.peer-left`: "Left before it finished" |
| Link dropped | Channel closed mid-file | `FAILED` (trace lit cells turn danger) | ! | Send again | `transfer.device.dropped`: "Dropped at {percent}%" |

### Per paste (card state word)

| State | Trigger | Word on the card | Can do | Key |
|---|---|---|---|---|
| Queued | No recipient link open yet | `WAITING` | Cancel | `transfer.queued` |
| Sending | First byte out | `SENDING 40%` | Cancel; details | `transfer.sending` |
| Sending many | `sendFiles` | `12 OF 40 · 30%` | Cancel the rest | `transfer.sending-many` |
| Sent (no #32) | Handed to every recipient | `✓ SENT` | — | `transfer.sent` |
| Arrived | All recipients acked (two ticks only when *all* have it) | `✓✓ ARRIVED` / `✓✓ ARRIVED ON ALL 3` | — | `transfer.arrived`, `transfer.arrived-all` |
| Partly, still going | Some acked | `ARRIVED ON 1 OF 3 · SENDING` | Cancel the rest | `transfer.partly-going` |
| Partly, done | All finished, ≥ 1 failed | `! ARRIVED ON 2 OF 3` + first reason | Send again | `transfer.arrived-some` |
| Failed | Nobody got it | `! FAILED` + reason | Send again; Remove | `transfer.failed`, `transfer.failed-all` |
| Cancelled | You cancelled (#41) | `CANCELLED · 1 OF 3 ARRIVED` | Send again; Remove | `transfer.cancelled` |
| Room lost | Socket closed (today kills links, #23) | `! FAILED` + "Room connection lost" | Send again once back (disabled until then) | `transfer.room-lost` |
| Device back | Reconnect, same device (#35) | Send again enabled | Send again | `transfer.can-retry`: "{device} is back" |
| Backgrounded | Page hidden, links died (#37) | `! FAILED` + "Stopped in the background" | Send again | `transfer.backgrounded` |
| Offline | `offline` | `! FAILED` + "Offline" | Send again when online | `transfer.offline` |
| Leaving mid-transfer | Leave, close, reload | `confirm` ([shell](shell.md)) | Stay; Leave | `app.leave-mid-transfer` |
| Event: posting | Host upload | `PART 3/12` (stored files, one step per 8 MB part) or `POSTING 40%` | Cancel **(open, #41)** | `event.host.posting` |
| Event: posted | Echo received | `POSTED` | — | `event.host.posted` |
| Event: refused | Notice after posting, or 410/403/507/413/network | `REFUSED` (danger) + reason | Retry where it can work | `event.host.refused-*`, `event.host.upload-failed` ([events](events.md)) |

### Incoming

| State | Trigger | Card | Can do | Key |
|---|---|---|---|---|
| Text arrives | `text`/`code` message | Appears done (timeline owns arrival) | — | — |
| Announced | `file-meta` accepted | Name, size, empty meter, `RECEIVING 0%` | Cancel | `receive.announced` |
| Batch | More files than arriving now (needs `batch` on `file-meta`, [timeline](timeline.md)) | Group card `12 OF 40` | Cancel all | `receive.batch` |
| Receiving | Chunks in order | Meter + `RECEIVING 32%`; board trace lights inward (device → you) | Cancel | `receive.receiving` |
| Stalled | No chunk for 15 s **(open)** | Meter holds; `STALLED` | Cancel; wait | `receive.stalled` |
| Done | `file-end`, size right, `readIncomingPaste` ok | Becomes the normal card in place | Copy / Open / View / Save | — |
| Damaged | Out of order, too much, wrong total | `! DAMAGED`; stays until dismissed | Dismiss | `receive.damaged` |
| Sender left | Link closed mid-file (#26) | `! NOT RECEIVED` + "{device} left"; never stuck at a percent | Dismiss | `receive.sender-left` |
| Room lost | Socket drop (#23) | `! NOT RECEIVED` + "Room connection lost" | Dismiss | `receive.room-lost` |
| Backgrounded | This device hidden (#37) | `! NOT RECEIVED` + "Stopped in the background" | Dismiss | `receive.backgrounded` |
| Cancelled by sender | #41 | `CANCELLED`, then removed | — | `receive.cancelled-by-sender` |
| Cancelled by you | ✕ (#41) | Removed; Undo 10 s **(open)** | Undo | `receive.cancelled` |
| Refused: too big | Over this device's limit | One notice card per sender: "{name} · {size} · over {max}" | Dismiss | `receive.refused-too-big` |
| Rejected | `readIncomingPaste` null | Owned by [timeline](timeline.md) | — | `receive.rejected` |
| Hidden tab | Desktop, hidden | Tab title `32% · Paste Deck` | — | `receive.title` |

## Behaviour

1. **Send creates the card** with a fixed recipient set (everyone reachable now, or the one picked device, #33). Devices joining later aren't added. The card goes to the newest end.
2. **Order:** per recipient, pastes in send order; batch files one at a time. Recipients in parallel. `busy` = waiting, not failure.
3. **Ticks:** ✓ handed over, ✓✓ confirmed (#32). Until #32 ships, nothing says "Arrived" (principle 3).
4. **Details:** tap the delivery area or the board marker (marker `focus` event scrolls to the card). Esc / back closes.
5. **Cancel (#41):** ✕ cancels unfinished pairs, tells receivers; finished ones stay. If it already arrived somewhere, `confirm`: `transfer.cancel-confirm` "Stop sending to 2 devices?" / "Stop sending" / "Keep sending".
6. **Send again (#41):** only failed pairs, same devices. Disabled while the device is unreachable (`transfer.retry-waiting`: "Waiting for {device}"). Too-big pairs aren't retried. Before #35, Send again to a left device offers "Send to everyone" **(open)**.
7. **Remove:** from the card menu; removing a card that's still sending cancels it first.
8. **Wake lock:** held while any file moves either way, released 2 s after the last ends, re-acquired on return. Where unavailable, once for transfers over 10 MB: `transfer.keep-open` "Keep this screen on". `beforeunload` only while a transfer runs.
9. **Background (#37):** on return, if links died, unfinished pairs fail with the background reason; rejoin is [shell](shell.md)'s job.
10. **Room drop (#23):** today fails every unfinished pair; after #23 only a closed data channel does.
11. **Incoming placement:** inserted at the newest end when announced, so it doesn't jump when done. If scrolled away, the timeline's New pill announces it.
12. **Failure cards** stay until dismissed; repeated notices from one sender merge with a count.
13. **Status after it ends** ([11 §5](../11-adaptation.md#5-behaviour-flags) `status`): inline on the card everywhere; failures with an action also raise one inverse toast with **Send again** (10 s, paused on hover/focus).

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Details list | Bottom sheet (overlay, border-strong top) | Popover anchored to the delivery area |
| Board | Above the timeline sheet; when the sheet is pulled full, the rail of square device tags shows the same state | Beside the timeline |

| Aspect | Touch | Pointer / keyboard |
|---|---|---|
| ✕ and Send again | 44 px target | 32 px target |
| Haptics | Android only: `vibrate(15)` when a send fully arrives and when an incoming file is done | — |
| Outside the app | — | Tab title `45% · Paste Deck` while hidden |

## Motion

From [13-motion](../13-motion.md) (M7–M10). All progress is stepped.

| Trigger | What changes | Token | Reduced motion |
|---|---|---|---|
| Card appears on Send (M7) | Card fades in at its place | `--pd-motion-short` | Same |
| Progress (M8, M10) | Next meter cell / trace step lights; the board marker jumps to the end of the last lit step | `steps()`, `--pd-motion-step` per step | Same (it's information) |
| Arrived (M9) | Trace turns success, holds, then returns to idle in one step; marker shows ✓ then disappears | 900 ms, `steps(1)` | Word change only |
| Failed (M8) | Lit steps turn danger; word becomes `FAILED`; reason line inserted | instant | Same |
| Incoming done (M10) | Placeholder content swaps for the card in place | `--pd-motion-short` crossfade | Instant |
| Cancelled / removed | Card fades out | `--pd-motion-short` | Instant |

Nothing moves while idle; no indeterminate spinners.

## Accessibility

- The delivery area is a `group` named "Delivery"; each recipient tag has a name like "MacBook: sending, 40 percent" / "MacBook: arrived".
- Meters: `role="progressbar"`, `aria-valuenow`, `aria-valuetext` ("8 of 25 MB from Pixel 8"). Not announced continuously.
- Polite live region: start ("Sending holiday.jpg to 3 devices") and end ("Arrived on all 3"). Assertive: failures (failed, room lost, incoming failed).
- Glyphs and danger colour always come with a word.
- Button names say what and where: "Cancel sending holiday.jpg", "Send holiday.jpg again to Pixel 8".
- After Cancel / Send again focus stays on the card; after Remove it moves to the next card. Details return focus to the delivery area.
- ✕ has the full `--pd-size-target` even with a small glyph.

## Acceptance checks

- Send adds `data-test="card-outgoing"` immediately in `queued` or `sending`; no separate transfer list exists.
- Without #32, `data-test="delivery-arrived"` is never rendered.
- Meter cells lit = `floor(progress × 20)`; at 0.99 it shows 19, never 20; 20 only on completion. Same on the board trace.
- With #32 and 3 fake meshes (`src/test/webrtc.ts`), one refusing `too-big`: card shows `ARRIVED ON 2 OF 3`, that tag has `data-state="refused-too-big"`, no Send again for it.
- Closing one channel mid-file marks only that device `dropped`; Send again resends only its unfinished files.
- `many/` to `MAX_INCOMING` = 4: no file lost; extras show `WAITING`; all 40 arrive.
- An incoming file whose link closes shows `data-test="incoming-failed"` with `receive.sender-left`, no stuck percent (#26).
- Wake lock requested at the first chunk, released 2 s after the last transfer ends.
- At most 10 UI updates per second per card.
- One polite message at start and one at end of a send; failures assertive.
- Event host: a 410 shows `event.host.refused-ended`, never the room's dropped text.
- No `scaleX`, width or easing transition on any progress element.
