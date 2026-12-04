# Events

**Workflows:** W7, W8, W9 **Issues:** #30 (event refusals and failures), #27 (list cap), #28 (decimal MB, **open**), #31 (silent clipboard failures). New engineering needs are listed under [Engineering needs](#engineering-needs) at the end and marked **(needs issue)**.

Covers the host flow (create, save the host link, compose, end, delete), the **presenter view**, plan usage, and the **attendee feed**, including every event state in the inventory (§2.6–§2.8, §3.5) and the live-file states from stage 7 (`6e97d79`, merged after the inventory was written). Copy keys are from [16-content](../16-content.md) (`event.host.*`, `event.attendee.*`).

## Job

- **Host:** get an audience onto one link in seconds, post during a talk without anything private reaching the projector, see that it's working, and end or delete it with a clear idea of what happens next.
- **Attendee:** scan once, see everything posted so far (newest first), get new posts live, download files that decrypt on the device, and know exactly how long it all stays.

## Anatomy

Event mode has three views (framing §7.7, [adaptation §3](../11-adaptation.md#event-mode)). They never share a screen.

### 1. Host view (the host's own screen, never projected)

Expanded (≥ 840 px):

```
┌─ Event panel (280) ──────────┬─ Your posts ───────────────────────────────┐
│ ① Your event                 │ ⑨ Posting… / Posted · 2 min ago            │
│ ② ● Live · 37 connected      │   slides.pdf  4.2 MB                       │
│ ③ Kept until 24 hours after  │ ⑨ Posted · 5 min ago                       │
│    you end it (by Thu 11 Dec)│   https://github.com/…/demo                │
│ ④ [ Present  P ]             │   …                                        │
│ ⑤ Attendee link              │                                            │
│    [QR 96] pastedeck…/#ev…   │                                            │
│    [Copy] [Share]            │                                            │
│ ⑥ Usage                      │                                            │
│    Posts      12 of 500      ├────────────────────────────────────────────┤
│    Storage    84 of 500 MB   │ ⑩ Composer (same as rooms; "Post")          │
│    Connected  37 of 200      │                                            │
│ ⑦ Host link  [Copy] [Phone…] │                                            │
│ ⑧ [End event…] [Delete…]     │                                            │
│    Leave                     │                                            │
└──────────────────────────────┴────────────────────────────────────────────┘
```

Compact (a phone used as the second device): header ①②③, then ⑩ composer at the bottom and ⑨ posts in between; ④–⑧ move into an **Event** sheet (`overlay`) opened from the header.

| # | Part | Notes |
|---|---|---|
| ① | Title | `event.host.title`: "Your event". Events have no name today **(open: optional event name, encrypted like posts)**. |
| ② | Status line | State dot + word + attendee count. `role="status"`. |
| ③ | Expiry line | Accurate per state (see [Expiry line](#expiry-line)). |
| ④ | Present button | `event.host.present`. Opens the presenter view. Shortcut **P**. |
| ⑤ | Attendee link | `event.host.attendee-link`: small QR (96 px, `event.host.qr-label`), the link truncated in the middle, Copy (`event.host.copy-attendee-link`), Share (`navigator.share` where available). |
| ⑥ | Usage | `event.host.usage-title`. Three meters from `shared/plans.ts` (see [Plan usage](#plan-usage)). |
| ⑦ | Host link | `event.host.host-link`. Copy and "Post from your phone" (reveals a host QR in a private overlay). Never shown in the presenter view. |
| ⑧ | Controls | `event.host.end` (confirm), `event.host.delete` (destructive confirm), `event.host.leave`. |
| ⑨ | Your posts | The host's own posts, newest first, with post state (Posting, Posted, Refused). |
| ⑩ | Composer | The room composer ([composer](composer.md)) with "Post" as the send label and the plan's file limit. |

### 2. Presenter view (projected)

A full-window view for 16:9 (and 4:3) projection. Sizes are in `vh` of the presenting window so they hold on any resolution.

```
┌───────────────────────────────────────────────────────────────────────┐
│                                                                       │
│   ┌───────────────────────┐    ⓐ Scan to get everything I share       │
│   │                       │                                           │
│   │                       │    ⓑ pastedeck.justpatrick.workers.dev    │
│   │      ⓠ QR code        │                                           │
│   │      (64 vh)          │    ⓒ ● 37 connected                       │
│   │                       │                                           │
│   │                       │    ⓓ Latest  ▸ slides.pdf · just now      │
│   └───────────────────────┘                                           │
│                                                   ⓔ P · F · Esc (dim) │
└───────────────────────────────────────────────────────────────────────┘
```

| Part | Size (min) | Notes |
|---|---|---|
| ⓠ QR code | **64 vh** square incl. 4-module quiet zone; never below 480 px | Attendee link only; named `event.host.presenter-qr-label`. Dark modules on pure white in every scheme. Error correction **L** (projected images are clean; fewer modules = bigger modules). Left-aligned so the text side is readable. |
| ⓐ Call to action | type **6 vh**, weight 600 | One line. Wraps to two at 4:3. |
| ⓑ Address | type **4.5 vh**, mono | The site's host name only, not the full link. See [Short link](#short-link-open). |
| ⓒ Count | number **9 vh**, label 4.5 vh | "37 connected". At 0 it says "Waiting for people to join", so the host can see it's working before anyone scans. |
| ⓓ Latest post | type **4 vh**, one line, ellipsis | Type icon, the post's title (first line of text, link domain + path start, or file name), relative time. Updates live. |
| ⓔ Hint | type **2 vh**, `textSecondary`, fades after 5 s | "P to close · F full screen". Comes back on mouse move. |

**Readable from the back of a room.** Rule used: the farthest viewer sits at about **6 × the image height**, and legible text needs a cap height of about **1/150 of the viewing distance**. That gives cap height ≥ 4 vh → font size ≥ ~5.5 vh for anything that must be read from the back (ⓐ, ⓒ). ⓑ and ⓓ at 4–4.5 vh are readable from the middle rows; the QR carries the back rows. Phone cameras decode a QR from about **10 × its width**, so 64 vh reaches about 6.4 × image height: the back row. **(open: check on a real projector in Phase 2; the 1/150 and 10× rules are common AV and QR rules of thumb, not measured here.)**

Nothing else appears: no host link, no composer, no usage, no controls, no notices, no cursor after 3 s idle.

### 3. Attendee feed

Compact:

```
┌──────────────────────────────┐
│ ① Event          ⋯ (menu)    │  ⋯: Report this event, Acceptable use, Leave
│ ② ● Live · 37 connected      │
│ ③ Kept until 24 h after the  │  sticky while scrolling
│   event ends (by Thu 11 Dec) │
├──────────────────────────────┤
│ ④ ↑ 1 new post               │  pill, only when scrolled away from the top
│ ⑤ link · just now            │  newest first
│   github.com/acme/demo  Open │
│ ⑤ file · 3 min ago           │
│   slides.pdf 4.2 MB          │
│   [Download]                 │
│   ▓▓▓▓▓░░░ 2.1 of 4.2 MB     │  while downloading
│ ⑤ text · 12 min ago    Copy  │
│ ⑥ Loading earlier posts…     │  while history arrives
├──────────────────────────────┤
│ ⑦ Report this event ·        │  footer at the end of the list
│   Acceptable use             │
└──────────────────────────────┘
```

Expanded: the same feed at max width 720 px, with ①②③ and the ⋯ actions in a left panel (280 px), like the room sidebar.

| # | Part | Notes |
|---|---|---|
| ① | Title + menu | `event.attendee.title`: "Event". Menu (`menu` flag): `event.attendee.report` (if the server has a report address), `app.acceptable-use`, `event.attendee.leave`. |
| ② | Status line | Live/Ended + count. Count is shown to attendees too: it reassures them they're in the right place. |
| ③ | Expiry line | Sticky. Accurate while live and after the end (inventory gap 20). |
| ④ | New-post pill | When the user has scrolled down and a post arrives. Tap scrolls to top. |
| ⑤ | Post cards | The [timeline](timeline.md) cards, read-only, with the post time (`at` from `shared/eventMessages.ts`, today dropped; #34). **Files are cards in the feed in post order**, not a separate list above it (replaces `EventFiles`). |
| ⑥ | History loader | While `items` batches are decrypting. |
| ⑦ | Footer links | `event.attendee.report`, `app.acceptable-use`. Always reachable without the menu. |

## Content and data

| Value | Source |
|---|---|
| Role, state, expiry, count, plan, file mode | `EventConnectionState` in `src/events/connection.ts`: `host`, `event` (`live`/`ended`/`expired`), `expiresAt`, `attendees`, `plan`, `files` (`"stored"`/`"live"`) |
| Every limit | `planLimits(state.plan)` from `shared/plans.ts`: `retentionAfterEnd`, `maxEventLifetime`, `maxFileSize`, `maxLiveFileSize`, `maxEventStorage`, `maxAttendees`, `maxPosts`. **Never write "24 hours", "500" or "200" in a component**; format the plan value. |
| Posts used | Count of post ids the client has seen (`postIds` in `src/events/session.ts`). |
| Storage used | **Not sent to the client today** (inventory §6). Needs `storageUsed` in `welcome` and after each upload or live file **(needs issue)**. In live mode it's the live-bytes allowance (`addLiveBytes`, capped at `maxEventStorage` in `worker/eventLogic.ts`). |
| Attendee link | `eventLink(origin, { eventId, key })` (`src/events/links.ts`): about 115 characters. |
| Host link | The page URL (`#event=<id>.<key>.<hostToken>`). |
| Report | `mailto:` to the configured address, event id only (`EventBar.vue` `reportHref`). Only when `/api/config` gives an address. |
| Download progress | `RemoteFile.received` / `size`; files decrypt per 1 MiB chunk as they download (`src/events/download.ts`), so **one progress bar covers download and decrypt**. |
| Fixtures | Text fixtures for latest-post titles (long URL, RTL, emoji, 400-char link); files: 250-char name, `invoice.pdf.exe`, Arabic name, 25 MB (live limit), exactly 100 MB, one byte over. A busy event: 500 posts (for #27). |

### Expiry line

`expiresAt` means different things per state, so the line is computed, never printed raw:

| State | What `expiresAt` is | Line (key) |
|---|---|---|
| live | Creation + `maxEventLifetime` (a cap, not a schedule) | "Kept until {retention} after the event ends (by {date} at the latest)" (`event.attendee.expiry-live`; host: `event.host.expiry-live`) |
| ended | min(end + `retentionAfterEnd`, creation + `maxEventLifetime`) | "Deleted {relative}, {date}" (`event.attendee.expiry-ended`); under 1 hour: "Deleted in {minutes} min" (`event.attendee.expiry-soon`) |
| expired | When it was deleted | Not shown; the expired state replaces the feed |

`{retention}` is `retentionAfterEnd` formatted as a duration ("24 hours"). `{date}` is a weekday + date + time in the device's locale. Re-render every minute.

### Plan usage

Host view only (⑥). Three rows, each a label, "{used} of {max}" and a thin meter:

| Row | Used / max | Warn at | Full |
|---|---|---|---|
| Posts (`event.host.usage-posts`) | posts seen / `maxPosts` | 90 %: "{n} posts left" (`event.host.usage-posts-low`) | `event.host.usage-posts-full` |
| Storage, stored mode (`event.host.usage-storage`) | `storageUsed` / `maxEventStorage` | 90 % | `event.host.usage-storage-full` |
| Live sharing, live mode (`event.host.usage-live`) | live bytes / `maxEventStorage` | 90 % | `event.host.usage-live-full` |
| Connected (`event.host.usage-attendees`) | `attendees` / `maxAttendees` | 90 % | `event.host.usage-attendees-full`: "Full: new people can't join until someone leaves" |

Meters use `accent`; at the warning threshold the row gets a `warning` icon and text (never colour alone). Files count as posts (`worker/eventLogic.ts`), so the Posts row says so in its hint: "Files count as posts".

### Short link (open)

The framing asks for a "short link" on the projector. The attendee link carries the 256-bit key in the `#fragment` and can't be shortened without the server holding the key, which would break "the server can't read it". Options **(open)**:
1. **QR only, plus the site's host name** (this spec's default): the host name tells people where it is; the QR carries the key.
2. A **shorter key** (128-bit, 22 characters): the link is still about 90 characters, not readable aloud.
3. A **four-word join code** that the server maps to the event id, with the key wrapped by a key derived from the words. 44 bits is weak against offline guessing; not recommended without a slow KDF and a short lifetime.

## States

Copy keys in the last column are from [16-content](../16-content.md).

### Host: creating

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Intro | Start screen (inventory §2.6) | "Host an event" card with one-line explanation and the retention from the plan | Host an event | `event.host.intro`, `event.host.create`, `event.host.aup-agree` |
| Bot check | Site key configured (§2.6 "hosting: bot check") | `overlay` with Cloudflare's widget and a title | Complete; Cancel | `event.host.bot-check` |
| Bot check failed | Widget error, expiry or script didn't load | Inline error under the button | Try again | `event.host.bot-check-failed` |
| Creating | `POST /api/events` in flight | Button "Creating…", disabled | Wait | `event.host.creating` |
| Too many events | 429 (`worker/http.ts:139-141`) | Inline error | Try again after a minute | `event.host.create-rate-limited` |
| Hosting not set up | 503 | Inline error; button disabled | — | `event.host.create-unavailable` |
| Bot check refused by server | 403 | Inline error | Try again | `event.host.bot-check-failed` |
| Create failed | 400, 500, network | Inline error | Try again | `event.host.create-failed` |
| **Save your host link** | 201; event opened with the host link | One-time step before anything else: the host link with Copy and Share, and the warning. Shown again from ⑦ any time | Copy; Share; Continue | `event.host.save-link-title`, `event.host.save-link-body`, `event.host.link-warning`, Continue `event.host.save-link-done` |

*Today all create failures share one message (inventory §2.6); the client only checks the status (`src/events/create.ts`), so the status codes above need mapping **(needs issue, #30)**.*

### Host: running the event

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Connecting | Host link opened (§2.7) | ②: "Connecting…"; QR, Present and controls hidden until host is confirmed | Leave | `event.host.connecting` |
| Live, no one yet | welcome `host: true`, `attendees: 0` | ②: "Live · waiting for people to join" | Present; post; copy link | `event.host.live-empty` |
| Live | welcome, `state: live` | ②: "Live · {n} connected" | Everything | `event.host.live` |
| Count changes | `count` message | Number updates | — | (no text) |
| Live files mode | welcome `files: "live"` | A notice under ⑤: files only reach people connected now | — | `event.host.live-files-mode` |
| Posting | Composer send (§2.7 "posting") | The post appears in ⑨ as "Posting…"; files show upload progress (jumps per 8 MB part; live files per 64 KB) | Wait; **Cancel (open, #41)** | `event.host.posting` |
| Posted | The event echoes the item back (`item` with the same id) | "Posted" + time on the post | — | `event.host.posted` |
| Shared live | Live file: all frames handed to the event | "Shared live with {n} people connected" | — | `event.host.shared-live` |
| Live file, no one connected | Live mode and `attendees === 0` when posting a file | Warning before sending (inline in the composer) | Post anyway; Cancel | `event.host.live-file-no-one` |
| Refused: no posts left | `too-many-posts`, or client check at `maxPosts` (`full`) | The post shows "Not posted" + reason; composer disabled with the same reason | — | `event.host.refused-posts-full` |
| Refused: storage full | Upload 507 | Post "Not posted" + reason | Post a smaller file, or text | `event.host.refused-storage-full` |
| Refused: live allowance used | Frame refused `too-big` in live mode (event's live bytes ≥ `maxEventStorage`) | Post "Didn't finish" + reason | Text and links still work | `event.host.refused-live-full` |
| Refused: file too big | Over `maxFileSize` / `maxLiveFileSize` (checked before sending), 413, or post over 64 K characters | Inline in the composer, **before** sending | Pick a smaller file | `event.host.refused-too-big`, `event.host.refused-live-too-big`, `event.host.refused-post-too-big` |
| Refused: too fast | `rate-limited` | Post "Not posted" + reason; one automatic retry after 2 s **(open)** | Post again | `event.host.refused-rate-limited` |
| Refused: ended | `event-ended`, or upload 410 | Post "Not posted"; composer replaced by the ended state | — | `event.host.refused-ended` |
| Refused: not the host | Upload 403 | Post "Not posted"; error banner | Reload with the host link | `event.host.refused-not-host` |
| Upload failed | Network failed twice, 5xx | Post "Not posted" | Try again (keeps the file) | `event.host.upload-failed` |
| Live file stopped | Socket closed while sending frames | Post "Didn't finish: people got part of it" | Share again | `event.host.live-file-stopped` |
| Reconnecting | Socket closed (§2.7) | ②: "Reconnecting…"; composer disabled with reason; End/Delete disabled, not hidden | Wait; Leave | `event.host.reconnecting`, `event.host.compose-disabled-reconnecting` |
| Wrong host link | `not-host` on join | Full-panel message; no QR, no controls | Open the attendee view; Leave | `event.host.wrong-host-link` |
| Ended | End confirmed; `state: ended` | ②: "Ended · {n} connected"; ③ countdown; composer removed; End hidden | Delete; Present (still useful for late scanners); Leave | `event.host.ended`, `event.host.expiry-ended` |
| Deleted by you | Delete confirmed | Full-panel message | Host another event (`event.host.another`); Leave | `event.host.deleted` |
| Expired | Alarm at `expiresAt` | Full-panel message | Host another event | `event.host.expired` |
| Taken down | Admin delete | Full-panel message with acceptable-use link | — | `event.host.taken-down` |
| Not found | `unknown-event` (more than 30 days after expiry, or never existed) | Full-panel message | Host another event | `event.host.not-found` |
| Left | Leave | Back to start; the start screen offers "Back to your event" while the host link is in history **(open)** | — | `event.host.left` |
| Copy failed | Clipboard write rejects (gap 22) | Inline next to Copy; the link field is selected so ⌘/Ctrl+C works | Copy by hand | `app.copy-failed` |

Deleted, expired and taken down need the server to keep **why** it expired in the 30-day record **(needs issue, #30)**. Until then all three show `event.host.expired`.

### Host: controls

| Control | Confirmation (`confirm` flag) | Effect | Copy |
|---|---|---|---|
| **End event…** | Title, body with the computed deletion date: min(now + `retentionAfterEnd`, live `expiresAt`). Buttons: End event / Cancel | No more posts. Everything stays until that date, then it's deleted. Can't be restarted. | `event.host.end-confirm-title`, `event.host.end-confirm-body`, `event.host.end-confirm-action` |
| **Delete…** | Title, body, destructive button: Delete / Cancel | Every post and file is deleted for everyone now; attendees see "The host deleted this event". | `event.host.delete-confirm-title`, `event.host.delete-confirm-body`, `event.host.delete-confirm-action` |
| **Leave** | Only if an upload or live file is in progress | The event keeps running. Coming back needs the host link. | `event.host.leave-confirm-uploading`, `event.host.left` |
| **Post from your phone** | Reveal step: "Only on this screen" warning, then a host-link QR in an `overlay`; hides after 60 s or on Esc | The phone opens the host link and becomes a second host device | `event.host.phone-handoff-title`, `event.host.phone-handoff-body` |

### Presenter view

| State | Trigger | What is projected | Copy |
|---|---|---|---|
| Waiting | Count 0 | QR, address, "Waiting for people to join" | `event.host.presenter-cta`, `event.host.presenter-waiting` |
| Live | Count ≥ 1 | QR, address, "{n} connected", latest post | `event.host.presenter-count`, `event.host.presenter-latest` |
| Full | Count = `maxAttendees` | Adds "Full for now" under the count, so people who can't join know why | `event.host.presenter-full` |
| No posts yet | 0 posts | Latest line: "Nothing posted yet" | `event.host.presenter-no-posts` |
| Ended | `state: ended` | QR stays (late scanners still get everything); line: "The event has ended. Everything stays until {time}" | `event.host.presenter-ended` |
| Reconnecting | Socket closed | Count replaced by "Reconnecting…" in `textSecondary`; QR stays (it's still valid) | `event.host.reconnecting` |
| Expired / deleted | `state: expired` | QR removed; "This event has ended and everything was deleted" | `event.host.presenter-gone` |
| Hint | Opened, or mouse moved | "P to close · F full screen" for 5 s | `event.host.presenter-hint` |

### Attendee

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Connecting | Event link without host token (§2.8) | ①, "Connecting…", skeleton cards | Leave | `event.attendee.connecting` |
| Loading history | welcome, then `items` batches decrypting | Posts appear newest first; ⑥ at the end until the last batch is shown | Read what's there | `event.attendee.loading-history` |
| Live, empty | welcome, no items | Empty state: "Nothing posted yet. New posts appear here as soon as the host shares them." | Wait | `event.attendee.empty` |
| Live | `state: live` | Feed; ②: "Live"; ③ | Read, copy, open, download | `event.attendee.live`, `event.attendee.expiry-live` |
| New post | `item` | Card inserts at top; pill ④ if scrolled away | Tap pill | `event.attendee.new-post`, `event.attendee.new-posts-pill` |
| File waiting | File post, not auto-downloaded | Card with name, size, type, **Download** | Download | `event.attendee.download` |
| Image auto-downloading | Image ≤ 10 MiB (`AUTO_DOWNLOAD_BYTES`) | Card with a placeholder of the right aspect if known, and progress | — | `event.attendee.downloading` |
| Downloading | `download()` | Progress bar: "{received} of {size}" | **Cancel (open, #41)** | `event.attendee.downloading` |
| Downloaded | Bytes decrypted and checked | Card becomes a normal file/image card (Save, View) | Save, View | — |
| Download failed: gone | 404 (expired or deleted) | Card: reason; no retry | — | `event.attendee.download-gone` |
| Download failed: network | Network error | Card: reason + Try again | Try again | `event.attendee.download-network` |
| Download failed: damaged | Wrong size or a chunk fails to decrypt | Card: reason; no retry | — | `event.attendee.download-damaged` |
| Live file arriving | Live mode, post arrives while connected | Progress "Receiving live…"; no Download button | Wait | `event.attendee.live-file-arriving` |
| Live file didn't arrive | Out-of-order frame, decrypt failure, 30 s stall, or reconnect | Card: reason; no retry | Ask the host | `event.attendee.live-file-failed` |
| Live file missed | Live file post in history (`status: "missed"`) | Card with name and size, greyed; reason | Ask the host | `event.attendee.live-file-missed` |
| Some posts hidden | More posts than the list keeps (#27) | Line at the end of the feed | — | `event.attendee.capped` |
| Some posts can't be read | Some, not all, items fail to decrypt | Line at the end of the feed | — | `event.attendee.undecryptable-some` |
| Wrong key | Items exist and **none** decrypt | Full-panel message instead of an empty feed (gap 17) | Check the link | `event.attendee.wrong-key` |
| Ended | `state: ended` | ②: "Ended"; ③ becomes the deletion countdown | Read, download | `event.attendee.ended`, `event.attendee.expiry-ended` |
| Ending soon | Ended, less than 1 hour left | ③ in `warning` icon + text | Download now | `event.attendee.expiry-soon` |
| Reconnecting | Socket closed | ②: "Reconnecting…"; feed stays readable; downloads of stored files continue (they're plain HTTP) | Wait | `event.attendee.reconnecting` |
| Full | `event-full` | Full-panel message + Try again (today final: reload) | Try again | `event.attendee.full` |
| Expired | `state: expired` on join or later | Full-panel message; feed and files cleared | Leave | `event.attendee.expired` |
| Deleted by host | Expired with reason "deleted" **(needs issue)** | Full-panel message | Leave | `event.attendee.deleted` |
| Taken down | Expired with reason "taken down" **(needs issue)** | Full-panel message + Acceptable use | Leave | `event.attendee.taken-down` |
| Not found | `unknown-event` | Full-panel message | Go to start | `event.attendee.not-found` |
| Bad link | `eventFromHash` returns null (§2.6) | Start screen with an inline message (today: silent) | Go to start | `app.bad-event-link` |
| Report | ⋯ menu or footer | Opens the email app with the event id only | — | `event.attendee.report`, `event.attendee.report-hint`; mail `event.attendee.report-email-subject`, `event.attendee.report-email-body` |
| Left | Leave | Start screen | — | `event.attendee.left` |
| Reduced motion | `prefers-reduced-motion` | New posts fade in; no slide | — | — |
| Offline | `offline` event (#37) | ②: "Offline. Posts will appear when you're back online." | — | `app.offline` |

Wrong-key detection is a heuristic. A **key check** in the welcome (a fixed value encrypted with the key when the event is created) would make it exact, also for an event with no posts **(needs issue)**.

## Behaviour

### Hosting

1. **Host an event** (start screen) loads Turnstile only now (no third-party request before), opens the bot check in an `overlay`, then calls `POST /api/events`.
2. On success, navigate to the host link and show **Save your host link** before the event panel. It can't be skipped by accident: Continue is enabled after Copy, Share, or "I've saved it" **(open: is the checkbox too heavy?)**.
3. The event panel then shows Live. Focus moves to the composer (desktop) or the status line (compact).
4. **Before projecting:** the panel shows "Post from your phone" so the host can set up a second device while the laptop isn't yet on the projector.

### Presenting

1. **Present** (button or **P** with no text field focused) opens the presenter view in a **new window** at the attendee link with a presenter flag (`#event=<id>.<key>&present`) **(needs issue: link format)**. The window holds **no host token**, so nothing secret can leak, even through its address bar or a window switch. The host drags it to the projector display and presses **F**.
2. If the browser blocks the window, or the display is mirrored, the same tab switches to presenter view and asks for full screen (hides the address bar). Before switching, the tab replaces its URL with the attendee link and keeps the host token in memory and `sessionStorage`; leaving the presenter view restores it **(open: risk of losing the host link if the tab crashes; the Save step mitigates it)**.
3. The presenter window connects as an attendee. Its own connection is subtracted from the count it shows; the host view subtracts it too while it knows the window is open.
4. Keys in the presenter view: **P** or **Esc** closes it (Esc first leaves full screen, as browsers do), **F** toggles full screen. No other keys; no on-screen controls except the fading hint.
5. Mirrored display: the host posts from the phone set up in step 4 of Hosting, or switches back with **P** (the projector then shows the host view: the host link is not on it, but the composer is). The presenter view's hint says so the first time **(open)**.

### Posting

1. The composer is the room composer with these differences: the label is **Post**; the size limit is `maxFileSize` (stored) or `maxLiveFileSize` (live); there are no recipients.
2. A post is **Posting…** until the event echoes the item back, then **Posted** (#30). Refusals that arrive after the post was written to the socket are attached **to that post**, not shown as a detached banner. While any post is pending, refusals with no id go to the newest pending post **(open: the event's errors carry no post id; adding one is the clean fix, needs issue)**.
3. Checks before sending, with the message inline in the composer: file too big for the mode, posts left = 0, live mode with no one connected (warning, not a block).
4. Upload refusals map to the event's own messages, not the room's "connection dropped" (gap 16).

### Ending and deleting

1. **End event…** opens `confirm`. The body states the actual deletion date. On confirm, the state changes to Ended for everyone; the composer goes away; the presenter view keeps the QR (late scanners still get everything until deletion).
2. **Delete…** opens a destructive `confirm`. On confirm, everyone sees the deleted state at once (the server closes every socket with 4410).
3. Both are disabled (not hidden) while reconnecting, with the reason as their description.

### Attendee feed

1. Open the link → connecting → the history arrives in batches and is shown newest first as each batch is decrypted. The feed is usable at once; ⑥ shows until the last batch.
2. The list holds **every post the plan allows** (`maxPosts`), not the room's 100 (#27). If a cap still applies, `event.attendee.capped` says so.
3. New posts insert at the top. If the user is scrolled away from the top, the list doesn't move; the pill counts new posts.
4. Images up to 10 MiB download automatically; other files wait for **Download**. Downloads continue while the socket reconnects.
5. Live files: arriving only while connected; no Download button; when they fail or were missed, the card says to ask the host.
6. **Report this event** opens `mailto:` with the event id only. The hint under it says what is sent.
7. Coming back later: the same link shows the same feed until deletion, then the expired/deleted/taken-down message, then (after 30 days) not found.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Event panel on compact | Sheet with detents (`overlay`) from a header button | Modal bottom sheet | n/a (sidebar) | As the device's family |
| End/Delete confirmation (`confirm`) | Action sheet: destructive action first, Cancel last | Dialog, text buttons | Dialog; Cancel is default, Esc cancels | As family |
| Post state "Posted" / refusals (`status`) | Inline on the post | Inline on the post, plus a snackbar for refusals with "Try again" | Inline; refusals also in the footer status (mac) or an InfoBar (windows) | As family |
| Download progress (`progress`) | Thin bar | Wavy while active | ProgressBar | As family |
| Save a downloaded file (`save`) | `navigator.share({files})` → Save to Files | `<a download>` | `showSaveFilePicker` or `<a download>` | As family |
| Presenter type | Skin's UI font, presenter scale | Same | Same | Display font for ⓐ and ⓒ |
| Presenter colours | Light, increased-contrast set, in every scheme; **D** switches to dark for dim rooms **(open)** | Same | Same | Same, with the hue only on the live dot |

## Motion

| Change | Property | Token | Reduced motion |
|---|---|---|---|
| New post in the feed or ⑨ (M20) | `opacity` + `transform: translateY(-16px → 0)`; others move down with FLIP | `motion.medium`, `easeEnter` | Opacity only |
| Count changes (presenter and status) | Number crossfade; no rolling digits | `motion.short`, `easeStandard` | Instant |
| Latest post line changes (presenter) | Crossfade | `motion.medium` | Crossfade |
| Presenter hint | Fade out after 5 s | `motion.long`, `easeExit` | Same |
| Meters and progress | `transform: scaleX` | `motion.short` | Same (it's information) |
| Live dot | Static. **No pulse** (principle 6: nothing loops) | — | — |
| State change to ended/expired | Crossfade of the panel | `motion.medium` | Instant |

## Accessibility

- **Live regions.** Attendee feed: one polite region announces new posts (`event.attendee.new-post`: "New post: {type}"), merged within the 2 s window of [17 §4.3](../17-accessibility-performance.md#43-rate-limiting-and-batching) ("3 new posts"). History loading is announced once when done ("{n} posts"). Host: post states polite; refusals and the wrong-host-link state assertive.
- **Count changes are not announced** (too chatty with 200 people); the status line is readable on demand.
- **Presenter window:** `aria-hidden` is not used; it's a normal page whose `<h1>` is the call to action. The QR has `role="img"` and the name "QR code for this event's link".
- **Confirmations:** focus starts on Cancel for Delete, and on Cancel for End event (both are hard to undo).
- **Focus after state changes:** when the event becomes expired or deleted, focus moves to the message heading.
- **Targets:** skin minimum; Download and Copy are full-width on compact cards.
- **Contrast:** meters and the live dot are non-text (≥ 3:1); warnings pair the `warning` icon with `text`.
- **Keyboard:** P and F only when no field is focused; both listed in the shortcuts sheet ([shell](shell.md)). Every action has a visible control too.

## Acceptance checks

- `data-test="presenter"` never contains the host token: render it with a host link and assert the token string is absent from the DOM, the document title and `location.href`.
- The presenter QR decodes to the attendee link (no host token), is ≥ 64 vh, and has a white quiet zone of 4 modules in light and dark schemes.
- P opens and closes the presenter view only when no text field is focused; Esc closes it.
- With `plan` limits changed in a test (e.g. `maxPosts: 3`), the usage meters, warnings, composer checks and copy change without code edits (no hardcoded 500/200/24 h).
- The expiry line while live says "after the event ends" and names the cap date; after End it shows the deletion date from `expiresAt`.
- End event asks first and its confirmation shows min(now + retention, live `expiresAt`).
- A post shows Posting… until the echo, then Posted; a `too-many-posts` refusal marks that post Not posted and never leaves "Sent" on screen (#30).
- Upload 410 shows `event.host.refused-ended`, 403 `event.host.refused-not-host`, 507 `event.host.refused-storage-full`, 413 `event.host.refused-too-big`.
- An event with 3 items, none decryptable, shows `event.attendee.wrong-key`, not an empty feed.
- With 150 posts in history, the attendee feed shows 150 (#27).
- A live file in history shows `event.attendee.live-file-missed` and no Download button; a stalled live file shows `event.attendee.live-file-failed` after 30 s.
- Download failures show distinct messages for 404, network and decrypt failure.
- Report link appears only for attendees and only with a configured address; the `mailto:` body contains the event id and no key.
- Each full-panel state (`expired`, `deleted`, `taken-down`, `not-found`, `full`, `wrong-host-link`) has a `data-test` and a heading that receives focus.

## Engineering needs

| Need | Why | Issue |
|---|---|---|
| Map create failures (429, 403, 503, 5xx) to separate results | Distinct messages | #30 |
| Post state from the echo; errors carry the post id | "Posted" honest; refusals on the right post | #30 **(needs issue for the id)** |
| Upload 410/403/507/413 mapped to event results | Gap 16 | #30 |
| Download failure reason from `downloadEventFile` | Gap 18 | #30 |
| Expired record keeps the reason (time, host, takedown) | Gap 19 | #30 |
| Key check in welcome | Exact wrong-key state | **needs issue** |
| `storageUsed` (and live bytes) sent to the host | Storage meter | **needs issue** |
| History count in welcome | "Loading 42 posts" | **needs issue (optional)** |
| Event list holds `maxPosts` | #27 | #27 |
| Presenter link flag and new-window presenter | Never projecting the host token | **needs issue** |
| Decimal MB in `plans.ts` and `formatBytes` | "100 MB", not "95.37 MB" / "104.9 MB" | #28 **(open)** |
| Post times (`at`) kept on the paste | "3 min ago" on posts | #34 |
