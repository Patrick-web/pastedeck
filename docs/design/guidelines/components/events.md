# Events

**Workflows:** W7, W8, W9. **Issues:** #30 (event refusals and failures), #27 (list cap), #28 (decimal MB, **open**), #31 (silent clipboard failures), #34 (post times), #41 (cancel). Further needs are listed under [Engineering needs](#engineering-needs).

Covers the host flow (create, save the host link, post, end, delete), the **event board** on every event screen, the **presenter view**, plan usage, and the **attendee feed**, including every event state in the inventory (§2.6–§2.8, §3.5) and live files. Copy keys are in [16-content](../16-content.md) (`event.host.*`, `event.attendee.*`). Prototype: `src/prototype/concepts/orbit/EventHost.vue`, `EventAttendee.vue`, `EventPanel.vue`, `EventPresenter.vue`, `circuit/EventStage.vue`, `circuit/eventLayout.ts`.

## Job

- **Host:** get an audience onto one link, post during a talk without anything private reaching the projector, see that it works, end or delete it knowing what happens.
- **Attendee:** scan once, see everything so far (newest first), get new posts live, download files that decrypt on the device, know when it's deleted.

## The event board

Every event screen carries the same drawing ([15 §4](../15-visualisation.md#4-the-event-board)), at one of four sizes:

```
  U1                         U2 · LOCKER
 ┌────┐   PART 3/12        ┌╔════╗┐
 │YOU │━━━━━━━━━──────────▶║ 🔒 ║│ 12      ← host chip → locker chip, one trace in steps
 └────┘                    └╚════╝┘
   Encrypted · kept until it's deleted        ← locker label (required, centred under the trace)
                              ┆ bus (dashed; lights once when a post lands)
                 ▪▪▪▪▪▪▪▪▪▪▪▪▫▫▫▫▫▫▫▫▫▫▫▫      ← LED grid: one cell per seat, lit = connected
                 ▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫▫
```

| Part | Rule |
|---|---|
| Host chip (U1) | Inverse video square with pin-1 mark; word `YOU` (host) or `HOST` (attendee, projector). Ended: filled `--pd-color-text-secondary` |
| Locker chip (U2) | Double-walled square (2 px border + 2 px outline at 3 px offset), lock icon, kept-post count badge at bottom right (tabular numbers; hidden at 0). Blinks inverse once when a post lands |
| Trace | Horizontal, idle 2 px `--pd-color-border`, lit steps 4 px `--pd-color-accent` (projector 3/7 px). **Steps:** stored file = one step per **8 MB part** (max 48); text or live file = one step, or even steps by length; idle = even steps. Lit = `floor(progress × n)`, all only when done |
| Step word | Above the trace middle: `PART 3/12` (stored file), `POSTING 40%` (text, live file), `REFUSED` (danger, 3.2 s), `+2` when more are posting |
| Locker label | `event.host.locker`: "Encrypted · kept until it's deleted" (required). Live files add `event.host.locker-live`: "Files pass through live, not kept" (not on the strip) |
| Bus | Dashed 2 px from the locker to the LED grid, 0°/45°/90° only (bends in at 45° when the grid is narrower) |
| LED grid | `capacity` = plan `maxAttendees` cells, fixed order, no names; largest square cell that fits (`ledGrid`). Lit = connected count, **changed at most once a second** (`SecondThrottle`). Empty = 1 px outline; lit = accent fill |
| Grid | 1 px dots every 16 px in `--pd-color-border-subtle` (not on the strip) |

| Variant | Where | Layout |
|---|---|---|
| `strip` | Attendee header, compact (112 px high) | Row: chips + trace left, LED grid right; no silkscreen, no grid dots, no live-files line |
| `compact` | Host compact (196 px), attendee expanded side panel (220 px), deleted/save screens | Chips across the top, grid below |
| `full` | Host expanded, centre column | As compact, larger chips (44–76 px) |
| `projector` | Presenter view | Chips 48–150 px, thicker lines, font scales with height |

| Phase | Board |
|---|---|
| Live | As above |
| Posting | Steps light as parts finish; on success trace goes success colour, locker blinks, bus and lit LEDs blink once (LEDs flicker off in short runs), then still |
| Refused | Lit steps turn danger; `REFUSED`; clears after 3.2 s |
| Attendee, post arrives | A 10 px square drops from the locker in 8 steps (800 ms); bus and LEDs blink once |
| Ended | Trace and bus dashed (2 4), lit LEDs in `--pd-color-text-secondary`, host chip dimmed |
| Expired / deleted | Everything off, locker dashed and empty, label `event.host.locker-gone`: "Deleted · nothing kept", drawing at 45 % opacity |

The drawing is `role="img"` with a summary (see Accessibility). Reduced motion: no drop, no flicker; steps and state still change.

## Anatomy

Three views (framing §7.7). They never share a screen.

### 1. Host view (never projected)

Expanded (≥ 840 px container width): three regions on the base surface, separated by strong rules.

```
┌─ Event panel (280) ───┬─ Event ────────────────────┬─ Your posts  [12] ───────┐
│ [ Present        P ]  │ Event                      │ ┃ POSTED · 2 MIN         │
│ ATTENDEE LINK         │ ● Live · 37 connected      │ ┃ slides.pdf  4.2 MB     │
│ [QR] pastedeck…/#ev…  │ Deleted 24 hours after it  │ ┃ PART 3/12 ▮▮▮▯▯▯…      │
│ [Copy] [Share]        │ ends                       │ …                        │
│ USAGE                 │                            │                          │
│ Posts      12 of 500  │   [ event board: full ]    │                          │
│ ▮▯▯▯▯▯▯▯▯▯▯▯▯▯▯▯▯▯▯▯  │                            ├──────────────────────────┤
│ Storage  84 of 500 MB │                            │ [composer: Post]         │
│ Connected   37 of 200 │                            │                          │
│ HOST LINK             │                            │                          │
│ Anyone with it can    │                            │                          │
│ post as you.          │                            │                          │
│ [Copy] [Post from your phone]                      │                          │
│ ✕ End event…          │                            │                          │
│ ! Delete…             │                            │                          │
│ ↗ Leave               │                            │                          │
└───────────────────────┴────────────────────────────┴──────────────────────────┘
```

Compact: header (title, status, expiry, **[Event]** button) → board (`compact`) → "Your posts" with count → posts → composer. The panel opens in a bottom sheet from **[Event]**.

| Part | Notes |
|---|---|
| Title | `event.host.title`: "Event" (label face). Events have no name **(open: optional encrypted name)** |
| Status | Static square state dot + `event.host.live`: "Live · {n} connected" (also at 0: "Live · 0 connected"); count via the crossfading, throttled number. `role="status"` |
| Expiry | See [Expiry line](#expiry-line). Urgent adds a warning icon |
| Present | Full-width button, `event.host.present`: "Present", key cap `P` |
| Attendee link | `event.host.attendee-link` heading; QR (`event.host.qr-label`), the link middle-truncated in `--pd-font-code`, Copy, Share (where `navigator.share`). Live mode adds `event.host.live-files-mode`: "**Files are live only.** Late joiners miss them." with a warning icon |
| Usage | [PList](list.md) dense, see [Plan usage](#plan-usage) |
| Host link | Heading; `event.host.link-warning`: "Anyone with it can post as you." (required); Copy; Post from your phone |
| Controls | PList of buttons: End event… (only while live), Delete… (danger), Leave |
| Your posts | Your own cards (3 px left rule), newest first, with post state. Empty: `event.host.empty`: "Nothing posted yet" |
| Composer | The room composer ([composer](composer.md)) labelled **Post**, no recipients |

### 2. Presenter view (projected)

Full window, 16:9 (and 4:3). Sizes in `vh` of the presenting window (`cqh` in the prototype). Light by default (increased contrast); **D** toggles dark for dim rooms; fixed-scheme themes keep theirs.

```
┌───────────────────────────────────────────────────────────────────────┐
│  ┌───────────────────────┐   Scan to get everything I share           │
│  │                       │   pastedeck.justpatrick.workers.dev        │
│  │      QR (64 vh)       │   [ event board: projector ]               │
│  │                       │   ■ 37 connected                           │
│  └───────────────────────┘   LATEST  ▤ slides.pdf · just now          │
│                                                  P to close · F full screen │
└───────────────────────────────────────────────────────────────────────┘
```

| Part | Size | Notes |
|---|---|---|
| QR | **64 vh** square incl. 4-module quiet zone, ≥ 480 px | Attendee link only; dark on white in every scheme; error correction **L** |
| Call to action | 6 vh, weight 600, label face | `event.host.presenter-cta`: "Scan to get everything I share" |
| Address | 4.5 vh, `--pd-font-code`, secondary | Host name only ([Short link](#short-link-open)) |
| Board | Fills the remaining height | `projector` variant, `HOST` on the chip |
| Count | 4.5 vh, label face, tabular | `event.host.presenter-count`: "{n} connected", **including 0** ("0 connected"); throttled to 1/s, crossfade |
| Latest | 4 vh, one line, ellipsis | `LATEST` label, kind icon, post title (`postTitle`), relative time; crossfade on change |
| Key hint | 2 vh, secondary; shown 5 s on open and on mouse move | `event.host.presenter-hint`: "P to close · F full screen" |

Readability: farthest viewer at ~6 × image height; cap height ≥ 1/150 of distance → ≥ 5.5 vh for the CTA; QR decodes from ~10 × its width **(open: check on a real projector)**. Nothing else: no host link, composer, usage, controls, notices; cursor hidden after 3 s still.

*Prototype gap:* `EventPresenter.vue` says "Waiting for people to join" at 0 and pulses a live dot; use "0 connected" and a static square.

### 3. Attendee feed

Compact:

```
┌──────────────────────────────┐
│ Event                     ⋯  │  ⋯: Report this event, Acceptable use, Leave
│ ■ Live · 37 connected        │
│ [ event board: strip ]       │
│ End-to-end encrypted         │  (required privacy label)
│ 🔒 Deleted 24 hours after it ends │
├══════════════════════════════┤  strong rule
│ [↑ 1 new post]               │  only when scrolled away from the top
│ card · newest first          │
│ …                            │
│ Report this event · Acceptable use │  footer at the end of the list
└──────────────────────────────┘
```

Expanded: left panel (status, `compact` board 220 px, privacy, expiry, report and acceptable-use links) | feed (max 720 px), split by a strong rule.

| Part | Notes |
|---|---|
| Title + menu | `event.attendee.title`: "Event"; menu: `event.attendee.report` (only with a configured address), `app.acceptable-use`, `event.attendee.leave` |
| Status | `event.attendee.live`: "Live · {n} connected" (at 0: "Live"); `event.attendee.ended`: "Ended" |
| Privacy | `event.attendee.privacy`: "End-to-end encrypted" (required) |
| Expiry | Lock icon + line; urgent swaps to a warning icon |
| New-post pill | Inverse, square: `event.attendee.new-posts-pill`: "↑ {n} new posts" |
| Cards | [Timeline](timeline.md) cards, read-only, with post time (`at`, #34). Files are cards in post order |
| Loading | `event.attendee.loading-history`: "Loading…" |
| Footer | `event.attendee.report` · `app.acceptable-use`. *Prototype gap:* drop the caption "Reporting opens your email app with this event's id only." |

## Content and data

| Value | Source |
|---|---|
| Role, state, expiry, count, plan, file mode | `EventConnectionState` (`src/events/connection.ts`): `host`, `event`, `expiresAt`, `attendees`, `plan`, `files` (`stored` / `live`) |
| Every limit | `planLimits(state.plan)` (`shared/plans.ts`). Never write "24 hours", "500" or "200" in a component |
| Posts used | `postIds` in `src/events/session.ts` |
| Storage used | **Not sent today**; needs `storageUsed` in `welcome` and after uploads **(needs issue)**. Live mode: live-bytes allowance |
| Kept count on the locker | Posted posts, excluding live files |
| Upload steps | 8 MB parts (`src/events/upload.ts`); live files 64 KB frames |
| Attendee link / host link | `eventLink(origin, { eventId, key })` (~115 chars) / the page URL with host token |
| Report | `mailto:` with the event id only, when `/api/config` gives an address |
| Download progress | `RemoteFile.received / size`; decrypts per 1 MiB chunk, so one meter covers download and decrypt |
| Fixtures | Long URL, RTL, emoji, 400-char link for latest titles; 250-char name, `invoice.pdf.exe`, Arabic name, 25 MB (live limit), exactly 100 MB, one byte over; 500 posts (#27); 200 attendees (LED grid full) |

### Expiry line

Computed per state, never printed raw (`expiryLine` in `mock-event.ts`):

| State | `expiresAt` is | Line (key) |
|---|---|---|
| live | creation + `maxEventLifetime` (a cap) | `event.attendee.expiry-live` / `event.host.expiry-live`: "Deleted {retention} after it ends" |
| ended | min(end + `retentionAfterEnd`, creation + `maxEventLifetime`) | `event.attendee.expiry-ended`: "Deleted {relative}, {date}" (e.g. "Deleted tomorrow, Fri 4:14 PM") |
| ended, < 1 h left | — | `event.attendee.expiry-soon`: "Deleted in {minutes} min" (urgent: warning icon) |
| expired | — | Not shown; the deleted panel replaces the view |

*Before/after:* "Kept until 24 hours after the event ends (by Fri, Dec 11, 4:14 PM at the latest)" → "Deleted 24 hours after it ends". Re-render every minute.

### Plan usage

Host only. Dense [PList](list.md), inline items, value "{used} of {max}", a **20-cell stepped meter** in `below` (lit = `round(min(1, used / max) × 20)`):

| Row | Used / max | At ≥ 90 % (warning icon + label, lit cells `--pd-color-warning`) | Full |
|---|---|---|---|
| Posts (`event.host.usage-posts`) | posts / `maxPosts` | `event.host.usage-posts-low`: "{n} posts left" | `event.host.usage-posts-full`: "No posts left" |
| Storage (`event.host.usage-storage`) | `storageUsed` / `maxEventStorage` | `event.host.usage-storage-low`: "{n} MB left" | `event.host.usage-storage-full`: "Full · text and links still work" |
| Live sharing (`event.host.usage-live`, live mode) | live bytes / `maxEventStorage` | "{n} MB left" | `event.host.usage-live-full`: "Full · text and links still work" |
| Connected (`event.host.usage-attendees`) | `attendees` / `maxAttendees` | "{n} places left" | `event.host.usage-attendees-full`: "Full" |

Meters: `role="meter"` with `aria-valuetext` = the value. Files count as posts; no hint line says so (label-only rule) **(open: whether that needs a tap-for-detail)**.

### Short link (open)

The attendee link carries the 256-bit key in the fragment and can't be shortened without the server holding the key. Default: **QR plus the site's host name**. Alternatives (shorter 128-bit key; four-word join code with a wrapped key) are weaker or still unreadable aloud.

## States

### Host: creating

| State | Trigger | Shows | Can do | Copy |
|---|---|---|---|---|
| Intro | Start screen | "Host an event" row with retention | Host an event | `event.host.create`: "Host an event", `event.host.aup-agree` |
| Bot check | Site key configured | Overlay with Cloudflare's widget | Complete; Cancel | `event.host.bot-check`: "Checking you're a person" |
| Bot check failed | Widget error / server 403 | Inline label | Try again | `event.host.bot-check-failed`: "Check failed" |
| Creating | `POST /api/events` | Button `CREATING…`, disabled | Wait | `event.host.creating` |
| Too many events | 429 | Inline | Try again in a minute | `event.host.create-rate-limited`: "Too many events · try in a minute" |
| Not set up | 503 | Inline; button disabled | — | `event.host.create-unavailable`: "Hosting unavailable" |
| Failed | 400, 500, network | Inline | Try again | `event.host.create-failed`: "Couldn't create the event" |
| **Save your host link** | 201 | Full panel: compact board, title, line, read-only link field (sunken, strong border) with Copy and Share, warning, `Saved` checkbox, Continue (enabled after Copy, Share or the tick) | Copy; Share; Continue | `event.host.save-link-title`: "Save your host link"; `event.host.save-link-body`: "The only way back in. It can't be sent again."; `event.host.link-warning`: "Anyone with it can post as you."; `event.host.save-link-done`: "Saved"; `event.host.save-link-done`: "Continue"; copy failure: "Couldn't copy. Copy the selected link." |

Create failures share one message today; mapping status codes needs #30.

### Host: running the event

| State | Trigger | Shows | Can do | Copy |
|---|---|---|---|---|
| Connecting | Host link opened | Status "Connecting…"; QR, Present, controls hidden until confirmed | Leave | `event.host.connecting` |
| Live | `welcome`, live | "Live · {n} connected" (0 included) | Everything | `event.host.live` |
| Live files mode | `files: "live"` | Panel warning line; locker adds the live-files label | — | `event.host.live-files-mode` |
| Posting | Composer send | Own card `PART 3/12` or `POSTING 40%` with stepped meter; board trace lights | Wait; Cancel **(open, #41)** | `event.host.posting` |
| Posted | Echo with the same id | `POSTED` + time; locker count +1, blink | — | `event.host.posted` |
| Shared live | Live file frames all handed over | `SHARED LIVE · {n} CONNECTED` | — | `event.host.shared-live` |
| Live file, no one connected | Live mode, 0 attendees | Inline warning in the composer before sending | Post anyway; Cancel | `event.host.live-file-no-one`: "0 connected · nobody gets it" |
| Refused: posts full | `too-many-posts` or local check | `REFUSED` + "No posts left"; composer disabled with the same label | — | `event.host.refused-posts-full` |
| Refused: storage full | 507 | `REFUSED` + "Storage full" | Smaller file, or text | `event.host.refused-storage-full` |
| Refused: live allowance | Frame refused `too-big` | `REFUSED` + "Live sharing full" | Text still works | `event.host.refused-live-full` |
| Too big | Over `maxFileSize` / `maxLiveFileSize`, 413, or > 64 K chars | Inline in the composer **before** sending: "Too big · {max} per file" | Pick smaller | `event.host.refused-too-big`, `-live-too-big`, `-post-too-big` |
| Too fast | `rate-limited` | `REFUSED` + "Too fast"; one auto retry after 2 s **(open)** | Post again | `event.host.refused-rate-limited` |
| Ended (refusal) | `event-ended`, 410 | `REFUSED` + "Event ended"; composer replaced | — | `event.host.refused-ended` |
| Not the host | 403 | `REFUSED` + "Not the host" | Reload with the host link | `event.host.refused-not-host` |
| Upload failed | Network twice, 5xx | `FAILED` | Try again (keeps the file) | `event.host.upload-failed` |
| Live file stopped | Socket closed mid-frames | `FAILED` + "Partly shared" | Share again | `event.host.live-file-stopped` |
| Reconnecting | Socket closed | Status "Reconnecting…"; composer disabled; End/Delete disabled, not hidden | Wait; Leave | `event.host.reconnecting` |
| Wrong host link | `not-host` | Full panel; no QR or controls | Open attendee view; Leave | `event.host.wrong-host-link`: "Not a host link" |
| Ended | End confirmed | "Ended · {n} connected"; expiry date; composer replaced by an ended box ("Ended. {expiry}"); End hidden; board ended | Delete; Present; Leave | `event.host.ended`, `event.host.expiry-ended` |
| Deleted by you | Delete confirmed | Full panel: compact board (expired), `event.host.deleted`: "Event deleted" / "Every post and file is gone." | Host another event; Leave | `event.host.deleted`, `event.host.another` |
| Expired | Alarm | Full panel, "Event deleted" | Host another event | `event.host.expired` |
| Taken down | Admin delete | Full panel + Acceptable use | — | `event.host.taken-down`: "Taken down" |
| Not found | `unknown-event` | Full panel | Host another event | `event.host.not-found`: "Event not found" |
| Left | Leave | Start screen; inverse toast | — | `event.host.left`: "Left · the event keeps running" |
| Copy failed | Clipboard rejects | Inline next to Copy; field selected | Copy by hand | `app.copy-failed`: "Couldn't copy" |

Deleted, expired and taken down need the server to keep the reason (#30); until then all show `event.host.expired`.

### Host: controls

| Control | Confirmation (`confirm`, focus starts on Cancel) | Copy |
|---|---|---|
| **End event…** | Title, body with min(now + `retentionAfterEnd`, live `expiresAt`); End event / Cancel | `event.host.end-confirm-title`: "End the event?"; `-body`: "Posting stops. Deleted {date}. Can't be restarted."; `-action`: "End event" |
| **Delete…** | Danger button | `event.host.delete-confirm-title`: "Delete the event now?"; `-body`: "Deletes every post and file now. Can't be undone."; `-action`: "Delete" |
| **Leave** | Only while an upload or live file runs | `event.host.leave-confirm-uploading`: "Stop posting and leave?" |
| **Post from your phone** | Step 1: warning + Show the code / Cancel. Step 2: host-link QR, hides after 60 s or Esc | `event.host.phone-handoff-title`: "Post from your phone"; `-warning`: "Host link. Anyone who scans it can post as you."; `-reveal`: "Show the code"; `-countdown`: "Hides in {seconds} s" |

### Presenter view

| State | Trigger | Projected | Copy |
|---|---|---|---|
| Live, 0 | Count 0 | QR, address, board, "0 connected" | `event.host.presenter-count` |
| Live | Count ≥ 1 | + latest post | `event.host.presenter-latest` |
| Full | Count = `maxAttendees` | "Full for now" under the count (every LED lit) | `event.host.presenter-full` |
| No posts | 0 posts | `LATEST` line: "Nothing posted yet" | `event.host.presenter-no-posts` |
| Ended | `ended` | QR stays; "Ended · deleted {time}" | `event.host.presenter-ended` |
| Reconnecting | Socket closed | Count replaced by "Reconnecting…" (secondary); QR stays | `event.host.reconnecting` |
| Expired | `expired` | QR removed; "Event ended"; board off | `event.host.presenter-gone` |

### Attendee

| State | Trigger | Shows | Can do | Copy |
|---|---|---|---|---|
| Connecting | Link without host token | Header, "Connecting…" | Leave | `event.attendee.connecting` |
| Loading history | `items` batches | Posts newest first; "Loading…" at the end until done; no animation | Read | `event.attendee.loading-history` |
| Live, empty | No items | "Nothing posted yet" | Wait | `event.attendee.empty` |
| Live | `live` | Feed, status, board | Read, copy, open, download | `event.attendee.live` |
| New post | `item` | Card at top; board drop; pill if scrolled away | Tap pill | `event.attendee.new-post` |
| File waiting | Not auto-downloaded | Card with name, size, **Download** | Download | `event.attendee.download`: "Download" |
| Downloading | Images ≤ 10 MiB auto, others on tap | 20-cell meter + `DECRYPTING 40%` ("{received} of {size}" in the accessible text) | Cancel **(open, #41)** | `event.attendee.downloading` |
| Downloaded | Decrypted and checked | Normal card (Save, View); `SAVED` after saving | Save, View | — |
| Gone | 404 | `! GONE` | — | `event.attendee.download-gone`: "Deleted from the event" |
| Network | Network error | `! FAILED` + Try again | Try again | `event.attendee.download-network`: "Download failed" |
| Damaged | Wrong size / decrypt fails | `! DAMAGED` | — | `event.attendee.download-damaged`: "Damaged" |
| Live file arriving | Live mode, connected | `RECEIVING 40%`; no Download | Wait | `event.attendee.live-file-arriving` |
| Live file failed | Bad frame, decrypt fail, 30 s stall, reconnect | `! NOT RECEIVED` | — | `event.attendee.live-file-failed`: "Not received" |
| Live file missed | `status: "missed"` in history | Greyed card, no Download | — | `event.attendee.live-file-missed`: "Shared live, not kept" |
| Capped | More posts than kept (#27) | Line at the end | — | `event.attendee.capped`: "Older posts hidden" |
| Some unreadable | Some items fail to decrypt | Line at the end | — | `event.attendee.undecryptable-some`: "{n} posts can't be read" |
| Wrong key | Items exist, none decrypt | Full panel | Check the link | `event.attendee.wrong-key`: "Wrong link · posts can't be read" |
| Ended | `ended` | "Ended"; expiry becomes the date | Read, download | `event.attendee.ended` |
| Ending soon | < 1 h left | Warning icon + "Deleted in {n} min" | Download | `event.attendee.expiry-soon` |
| Reconnecting | Socket closed | "Reconnecting…"; feed readable; stored downloads continue | Wait | `event.attendee.reconnecting` |
| Full | `event-full` | Full panel | Try again | `event.attendee.full`: "Event full" |
| Deleted / expired | `expired` | Full panel: compact board (expired), "This event was deleted" / "Files you saved are still on this device." | Leave | `event.attendee.expired`, `event.attendee.deleted` |
| Taken down | Reason "taken down" **(needs issue)** | Full panel + Acceptable use | Leave | `event.attendee.taken-down`: "Taken down" |
| Not found | `unknown-event` | Full panel | Go to start | `event.attendee.not-found`: "Event not found" |
| Bad link | `eventFromHash` null | Start screen, inline | — | `app.bad-event-link`: "Incomplete event link" |
| Offline | `offline` (#37) | Status "Offline" | — | `app.offline` |

*Prototype gap:* `PCard.vue` shows "Downloading and decrypting on this device… 40%" with a smooth bar and "Shared live, not kept. Only people connected at the time got it."; use the stepped meter with `DECRYPTING 40%` and "Shared live, not kept".

Wrong-key detection is a heuristic; a key check in `welcome` would make it exact **(needs issue)**.

## Behaviour

### Hosting
1. **Host an event** loads Turnstile only now, opens the bot check, then `POST /api/events`.
2. On success, navigate to the host link and show **Save your host link** first.
3. Then Live; focus to the composer (expanded) or the status (compact).
4. "Post from your phone" is in the panel so a second device can be set up before projecting.

### Presenting
1. **Present** (button, or **P** with no field focused and no dialog open) opens the presenter view in a **new window** at the attendee link with a presenter flag **(needs issue: link format)**; the window holds no host token.
2. If blocked or mirrored, the same tab switches to presenter view and asks for full screen; the host token stays in memory and `sessionStorage` **(open: crash risk)**.
3. The presenter connects as an attendee; its own connection is subtracted from the count.
4. Keys: **P** or **Esc** close (Esc first leaves full screen), **F** full screen, **D** dark. No on-screen controls.

### Posting
1. The room composer, labelled **Post**; limit `maxFileSize` (stored) or `maxLiveFileSize` (live); no recipients.
2. `POSTING`/`PART` until the echo, then `POSTED` (#30). Later refusals attach to that post (newest pending post if the error carries no id **(open)**).
3. Checks before sending, inline: too big for the mode, no posts left, live mode with nobody connected (warning, not a block).
4. Upload refusals use event wording, never the room's.

### Ending and deleting
1. **End event…** confirms with the real deletion date; on confirm, everyone sees Ended; composer goes; presenter keeps the QR.
2. **Delete…** confirms; everyone sees the deleted panel at once (sockets closed with 4410).
3. Both disabled (not hidden) while reconnecting.

### Attendee feed
1. Connecting → history in batches, newest first, shown as decrypted.
2. The list keeps the plan's `maxPosts` (#27).
3. New posts at the top; scrolled away = no movement, the pill counts.
4. Images ≤ 10 MiB download automatically; others wait for Download; downloads continue while reconnecting.
5. Live files: only while connected; no Download.
6. **Report this event** opens `mailto:` with the event id only.
7. The same link shows the feed until deletion, then the deleted panel, then (after 30 days) not found.

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Host panel | Bottom sheet from **[Event]** (overlay surface, strong top rule, grabber) | Left panel, 280 px |
| Host board | `compact`, 196 px | `full`, centre column |
| Attendee header | `strip` board, sticky header | Left panel with `compact` board |
| Confirmations, phone QR | Dialog (overlay, strong border) | Same |

| Aspect | Touch | Pointer / keyboard |
|---|---|---|
| Targets | 44 px; Download and Copy full width on compact cards | 32 px |
| Keys | — | P (present), F, D, Esc in the presenter |
| Share | `navigator.share` for links and the host link | Share where available; else Copy |
| Save a download | Share sheet (iOS), Downloads (Android) | Save picker or download |
| Haptics | Android only, on posted | — |

## Motion

From [13-motion](../13-motion.md) M20. Nothing moves while idle; the live dot never pulses.

| Change | What changes | Token | Reduced motion |
|---|---|---|---|
| Upload progress | Next trace step / meter cell lights | `steps()`, `--pd-motion-step` | Same |
| Post lands | Trace success, locker inverse, bus lit, LEDs flicker off once in runs (160 ms each, 14 ms apart), then still | 900 ms total, `steps(1)` | Locker and bus state only, no flicker |
| Attendee drop | 10 px square falls from the locker in 8 steps | 800 ms, `steps(8)` | None |
| New post in a list | Card fades in at the top; others move down | `--pd-motion-medium`, ease-enter | Fade only |
| Count | Number crossfades, at most once a second (`CountFade`, `SecondThrottle`); LED fill changes in 2 steps | `--pd-motion-short` | Instant |
| Latest line (presenter) | Crossfade | `--pd-motion-medium` | Crossfade 150 ms |
| Presenter hint | Fades after 5 s | `--pd-motion-long`, ease-exit | Same |
| Phase change | Panel crossfade | `--pd-motion-medium` | Instant |

## Accessibility

- **Board:** `role="img"` with `aria-label` from `summary`: "Your posts go to a locker, encrypted, kept until the event is deleted. 12 posts kept. 37 people connected. Posting slides.pdf, 40%." Expired: "The event was deleted. Nothing is kept."
- **Live regions:** attendee new posts polite ("New post: link"), merged in 2 s windows; history once when done ("42 posts"). Host post states polite; refusals and wrong host link assertive.
- **Counts are never announced** as they change.
- **Presenter:** a normal page; `<h1>` is the call to action; QR `role="img"` "QR code for this event's link".
- **Confirmations:** focus on Cancel; dialogs `role="alertdialog"`.
- **After deletion/expiry:** focus to the panel heading.
- **Meters:** `role="meter"` / `progressbar` with `aria-valuetext`.
- **Contrast:** LEDs, steps and the state dot are non-text (≥ 3:1); warnings pair icon and text.
- **Keys** P, F, D only when no field is focused; listed in the shortcuts overlay ([shell](shell.md)). Every action also has a visible control (except D and F in the presenter, which are projector-only conveniences).

## Acceptance checks

- `data-test="presenter"` never contains the host token (DOM, title, `location.href`).
- The presenter QR decodes to the attendee link, is ≥ 64 vh, with a 4-module white quiet zone in light and dark.
- P opens/closes the presenter only with no field focused; Esc closes; D toggles dark.
- With `maxPosts: 3`, meters, warnings, composer checks and copy change without code edits.
- Live expiry says "Deleted 24 hours after it ends"; after End it shows the date from `expiresAt`.
- End's confirmation shows min(now + retention, live `expiresAt`).
- A stored 100,000,000-byte file shows 12 trace steps (`ceil(bytes / 8 MiB)`) and `PART n/12`; lit steps never reach 12 before the last part finishes.
- A post shows `POSTING`/`PART` until the echo, then `POSTED`; `too-many-posts` marks it `REFUSED` (#30).
- 410 → `event.host.refused-ended`, 403 → `-not-host`, 507 → `-storage-full`, 413 → `-too-big`.
- LED grid has exactly `maxAttendees` cells; lit = connected; at most one change per second under churn.
- Status at 0 attendees reads "Live · 0 connected" (host) and the presenter "0 connected".
- Three undecryptable items show `event.attendee.wrong-key`.
- 150 posts in history show 150 (#27).
- A missed live file shows "Shared live, not kept" and no Download; a stalled one `NOT RECEIVED` after 30 s.
- Download failures show distinct labels for 404, network and decrypt.
- Report link only for attendees with a configured address; `mailto:` body has the id and no key.
- Each full-panel state (`expired`, `deleted`, `taken-down`, `not-found`, `full`, `wrong-host-link`) has a `data-test` and a focused heading.
- Reduced motion: no drop, no LED flicker; steps still light.

## Engineering needs

| Need | Why | Issue |
|---|---|---|
| Map create failures (429, 403, 503, 5xx) | Distinct labels | #30 |
| Post state from the echo; errors carry the post id | Honest POSTED; refusals on the right post | #30 **(needs issue for the id)** |
| Upload 410/403/507/413 mapped | Event wording | #30 |
| Download failure reason | Distinct labels | #30 |
| Expired record keeps the reason | Deleted vs expired vs taken down | #30 |
| Key check in `welcome` | Exact wrong-key state | **needs issue** |
| `storageUsed` / live bytes to the host | Storage meter | **needs issue** |
| Part count per upload exposed to the UI | `PART n/m` steps | **needs issue (small)** |
| Event list holds `maxPosts` | Attendee history | #27 |
| Presenter link flag, new-window presenter | Never project the host token | **needs issue** |
| Decimal MB | "100 MB", not "104.9 MB" | #28 **(open)** |
| Post times (`at`) kept | "3 min ago" on posts | #34 |
