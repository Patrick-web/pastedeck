# Presence

**Workflows:** W2, W6; also W1, W3, W9. **Issues:** #35 (stable device identity), #36 (direct vs relayed, can't connect), #33 (send to one device), #32 (per-device delivery, shown on the avatar by transfer.md). Device kind and renaming need small signalling additions, listed under [Content and data](#content-and-data).

## Job

Shows who is in the room, whether each device can be reached right now and how, who you are to the others, and lets you send to everyone (the default) or to one device.

## Anatomy

**Avatar** (all sizes):

```
   ╭───╮
   │ T │ ① initial on a colour from the device's stable id
   ╰──▣╯ ② device-kind badge (phone, tablet, computer)
  ◜    ◝ ③ ring: connection state, or transfer progress (transfer.md)
 Teal Mac  ④ name (shown in medium/expanded, and under avatars in the picker)
 Relayed   ⑤ status word (only when it says something: Connecting…, Relayed, Can't reach)
```

**Presence row** (compact; in the room header, shell.md):

```
 [● Everyone] (A) (T) (G) (+)      ⑥ Everyone chip (selected by default)
                                   ⑦ one avatar per other device, oldest first
                                   ⑧ (+) opens the room QR (pairing.md)
```

When one device is picked:

```
 [ Everyone ] (A) ((T)) (G)        ⑨ picked avatar has a selection ring and the composer
 To: Teal Mac only ✕                   shows "To: Teal Mac only" (composer.md)
```

Collapsed header: stacked avatars (max 3) + "+2", tap to expand.

**Device sidebar** (expanded):

```
 Devices · 3 of 8
 ┌────────────────────────────┐
 │ (A) You                    │ ⑩ your own row: "You are known as Amber iPhone"
 │     Amber iPhone  Change   │    with Change
 ├────────────────────────────┤
 │ ● Everyone            ✓    │ ⑥ default target, also a drop target
 │ (T) Teal Mac               │ ⑦ each device: avatar, name, kind, status;
 │     Direct                 │    row is a drop target and a button
 │ (G) Green Pixel            │
 │     Relayed                │
 │ (R) Rose iPad              │
 │     Can't reach · Why?     │ ⑪ reason link opens the troubleshoot overlay
 └────────────────────────────┘
```

**Device details** (`overlay`, from a device's `menu`): name, kind, connection (Direct/Relayed/…), since when, and "Send only to Teal Mac".

## Content and data

| Value | Source |
|---|---|
| Device id | Stable per device, kept in `localStorage` `pd.deviceId`, sent on join, unique per room (#35). Today: a new id per socket (inventory §2.2 peer comes back with a new id) |
| Avatar colour | `hash(deviceId) % 360`, quantised to 12 hues (every 30°) so the colour can be named; drawn locally (`src/room/avatar.ts`). Never loaded from anywhere |
| Initial | First grapheme of the name (`Intl.Segmenter`, exists) |
| Device kind | `phone`, `tablet`, `computer`, from the UA (`src/room/device.ts` rules) on the sender's side. **Needs a `kind` field in `join` and `PeerInfo`** (`shared/signaling.ts`), validated against the three values. Add to #35 **(open)** |
| Default name | `peer.default-name`, generated once per device: `{colour word} {kind word}` where the colour is the avatar's named hue and the kind word is today's guess: "Teal Mac", "Amber iPhone", "Green Android", "Rose iPad", "Indigo Windows PC". Colour words: the swatch names `settings.hue.*` (Red, Orange, Amber, Lime, Green, Teal, Cyan, Blue, Indigo, Violet, Pink, Rose). Stored in `pd.deviceName` |
| Custom name | Settings or "Change" (settings.md); 1–40 characters, trimmed (`MAX_NAME_LENGTH`). **Needs a `rename` signalling message** so others see it without rejoining **(open)**, part of #35 |
| Name clashes | Two devices with the same name in one room: each viewer adds " 2", " 3" to later joiners, locally only |
| In the room / link open | `room.state.peers`, `mesh.state.connected` (`src/room/session.ts`) |
| Direct / relayed | `getStats()` selected candidate pair: `relay` on either side = relayed (#36) |
| Retrying, attempt count, can't connect | Mesh retry state (#36): "can't connect" after 3 failed attempts (~30 s) **(open: number)**; reason `no-relay` when the room's `welcome` had no TURN servers (inventory §2.1 STUN only), else `blocked` |
| Recipient | App state: `"everyone"` or a device id (#33); passed to the composer and to `send` |
| Room capacity | 8 (`worker/roomLogic.ts:5`) |

Check against: 8 devices at 320 px (row scrolls horizontally, Everyone stays pinned); a 40-character name; names with emoji (`intl-emoji`: initial must be the whole emoji cluster), Arabic (`intl-rtl`: name direction `dir="auto"`), combining marks (`intl-combining`); two iPhones in one room; the hostile bidi fixture as a name (bidi controls stripped or shown, never reorder the row).

## States

### Per device

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Connecting (first attempt) | Peer listed, link not open (inventory §2.2 in room, link not open) | Avatar at 60 % opacity with a rotating dashed ring (M5); status word | Pick it (sends will wait for it, composer.md); details | `peer.connecting`: "Connecting…" |
| Connecting, slow | One attempt running for 15 s (M5; the ring already stopped rotating at 5 s) | Static ring; status word changes; "Why?" link | Why?; wait | `peer.slow`: "Still connecting…" Link `peer.help`: "Why?" |
| Direct | Data channel open and `getStats` says host/srflx (#36) | Avatar, no ring, no status word in compact; "Direct" in sidebar and details | Pick; drop on it; details | `peer.direct`: "Direct" |
| Relayed | Open, but through TURN (#36) | Same as direct plus a small relay mark; status word in sidebar | Same | `peer.relayed`: "Relayed". Details: `peer.relayed-detail`: "Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end." |
| Open, type unknown | Open but stats not read yet, or the browser doesn't report it | Treated as connected; no Direct/Relayed word (never claim "Direct" without proof, principle 3) | Same | `peer.connected`: "Connected" |
| Retrying | Link failed and the mesh is retrying (inventory §2.2 link failed, retrying) | Ring changes to a dashed ring; status word with attempt | Wait; details | `peer.retrying`: "Trying again ({attempt} of 3)…" |
| Link closed, reopening | Data channel closed, other device re-offered (inventory §2.2) | Brief connecting ring; no status word unless it lasts > 3 s | — | `peer.connecting` |
| Can't reach | 3 attempts failed (#36) | Avatar dimmed with a warning badge; status word; excluded from Everyone sends (and the composer says so) | Why? (troubleshoot overlay); Try again | `peer.cant-connect`: "Can't reach {device}". Reason `peer.no-relay`: "Your networks don't allow a direct connection, and no relay is available right now." / `peer.blocked`: "Couldn't reach {device}. One of the networks may be blocking it." Button `app.try-again`: "Try again" |
| Last seen (our socket down) | Shell `reconnecting` (inventory §2.2 all links dropped) | Avatars stay, greyed, no ring; status word; they're not sendable | Wait (shell banner) | `peer.last-seen`: "Waiting for the room…" |
| Reconnecting (theirs) | Their socket dropped; same id comes back within a 15 s grace (#35) **(open: server or client grace)** | Avatar stays with a connecting ring instead of leaving and rejoining | — | `peer.reconnecting`: "Reconnecting…" |
| Left | `peer-left` and no return within the grace | Avatar leaves the row; announcement; if it was the picked recipient, see below | — | `peer.left`: "{device} left" |
| Joined | `peer-joined` | Avatar lands (pairing.md has the first-join moment); announcement | — | `peer.joined`: "{device} joined" |
| Receiving from you / sending to you | Transfer in flight | Ring becomes progress (owned by [transfer](transfer.md)) | — | `transfer.*` |

### Recipient

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Everyone (default) | Room opened | Everyone chip/row selected; composer says nothing extra (or "To everyone" on desktop) | Pick a device | `send.recipient-everyone`: "Everyone" |
| Everyone, some unreachable | Some devices connecting or can't connect | Everyone still selected; composer notes who'll miss it (composer.md) | — | `send.recipient-everyone-except`: "Everyone except {device} (can't connect)" |
| One device picked | Tap/click an avatar or row; drop on it (one-off) | Selection ring on that device; composer shows "To: Teal Mac only ✕" | Tap it again, tap Everyone, ✕, or Esc to go back | `send.recipient-one`: "To: {device} only" |
| Picked device left | The picked device leaves | Selection becomes "nobody": the send button is disabled with a reason, not silently widened to everyone, because something meant for one device shouldn't go to the whole room on a quick ⌘V ⌘Enter. composer.md follows the same rule | Tap "Send to everyone instead" (one tap), or pick another device | `send.recipient-gone`: "{device} left. Send to everyone instead?" Button `send.recipient-use-everyone`: "Send to everyone instead" |
| Picked device can't connect | It moves to can't connect | Send stays enabled but will wait/fail per transfer.md; status shows on the avatar | Pick another | — |
| Only one other device | Exactly 2 devices | Picking is still possible but pointless: the Everyone chip reads as the device name | — | `send.recipient-sole`: "{device}" (Everyone chip label when only one other device) |

### Room-level

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Alone | No other device | No presence row on compact (the pairing view is the main area); sidebar shows only You and an "Add a device" row | Show QR | `peer.add-device`: "Add a device" |
| Count | Sidebar header, collapsed header | "3 of 8" in the sidebar; "+2" on stacks | — | `peer.count`: "Devices · {count} of {max}" |
| Room full | 8 devices | (+) hidden; sidebar line; the 9th device gets shell `room.full` | — | `peer.full`: "Room full: {max} devices, the most a room can hold." |
| No relay in this room | `welcome.iceServers` had no TURN (inventory §2.1, §7.5) | Nothing until a device fails to connect; then its reason says so | — | `peer.no-relay` |
| Overflow (compact) | More avatars than fit | Row scrolls horizontally; Everyone chip stays pinned at the start | Scroll | — |
| Your own identity | Always | Sidebar row ⑩ (expanded); in compact, the room menu shows it and Settings edits it | Change | `peer.you-are`: "You are known as {device} in rooms." Own row label `peer.this-device`: "You". Button `peer.change`: "Change" |
| Reduced motion | `prefers-reduced-motion` | Rings don't spin (static dashed ring + text); join/leave fade | — | — |

### Troubleshoot overlay ("Why?")

Symptom → what to try, LocalSend style (analogues A12). One `overlay` with:

| Symptom | Copy |
|---|---|
| No relay available | `peer.fix-no-relay`: "Try putting both devices on the same Wi-Fi, or turn Wi-Fi off on the phone to use mobile data." |
| Blocked network | `peer.fix-blocked`: "Work and school networks sometimes block direct connections. Try another network, or a phone hotspot." |
| VPN | `peer.fix-vpn`: "If either device uses a VPN, try turning it off for a moment." |

## Behaviour

1. **Order:** Everyone first, then devices in join order (stable; a device that reconnects within the grace keeps its place). You are never in the compact row (you can't send to yourself); in the sidebar you're the top row.
2. **Pick a recipient:** tap/click an avatar or row → only that device. Again on the same one, Everyone, the ✕ in the composer, or Esc → back to Everyone. The choice **sticks** for the session (it doesn't reset after each send, so "just for you" can be several sends) and is shown in the composer every time, so it's never invisible.
3. **Details:** the `menu` on an avatar or row (long-press, right-click, "⋯") offers: Send only to {name}, Details, and for your own row, Change name.
4. **Drop on a device (desktop and tablets):** while dragging, each row (or the overlay's chips on compact, shell.md) is a drop target. A drop sends to that device **once**; it doesn't change the sticky recipient. Unreachable devices refuse the drop (`dropEffect = "none"`) and show their status word.
5. **Can't reach:** the device is excluded from Everyone sends; the composer tells the sender (composer.md). Try again restarts the mesh's attempts for that device only.
6. **Rename:** Change opens an inline field (sidebar) or Settings → Device name. Enter saves, Esc cancels, empty restores the generated name. The others see the new name at once (needs `rename`, **(open)**).
7. **Join/leave announcements:** each join and leave is announced in the polite region and shown with the `status` flag (iOS/mac: a line in the presence area for 3 s; Android: snackbar; Windows: inline). Several within 2 s are merged (`peer.joined-many`: "{devices} joined"; 17 §4.3). **(open)** whether the timeline also gets a quiet system row ("Teal Mac joined · 10:42"); that's for timeline.md to decide.
8. **Sounds and haptics** for joins: none. Only arrivals and delivery get them (settings.md), so a busy room isn't noisy.

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Avatar size | 40 in the row, 32 in the sidebar | 40 / 40 (Material list avatar) | 28 (`mac`), 32 (`windows`) in the sidebar; 24 in the title bar stack | 44, seats around the table (15-visualisation) |
| Everyone control | Capsule chip | Filter chip with check | Sidebar row with check | The table centre |
| Picked state | Accent ring 2 px + check badge | Filled tonal chip / ring 3 px | Row selected (`accent` background on `mac`, accent bar on `windows`) | Seat lifts and glows in the hue |
| Status word | `type.caption`, `textSecondary` | `type.caption` | `type.caption`; full sentence in a tooltip too | Under the seat |
| Rings | `progress` flag: thin ring | `progress`: Expressive wavy ring while connecting/transferring | Thin ProgressRing | Hue-tinted ring |
| Device menu | `menu`: pull-down / long-press | `menu`: long-press / ⋮ | Right-click, Shift+F10, ⋯ on hover/focus | follows family |
| Join/leave notice | `status`: inline line | `status`: snackbar | `status`: inline | Seat appears/empties |
| Haptic on pick | — | `vibrate(10)` **(open)** | — | follows family |

## Motion

Moments are defined in [13-motion](../13-motion.md); seats and the table in [15-visualisation](../15-visualisation.md).

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Device joins (M1) | Avatar `scale` 0.6 → 1 + `opacity`; neighbours FLIP; name fades in after | `motion.spring` (ios, android, signature); `motion.medium` + `motion.easeEnter` (desktop) | Fade 150 ms, neighbours jump |
| Device leaves (M2) | `opacity → 0`, `scale → 0.8`; a running transfer ring turns failed first; neighbours close the gap | `motion.short` + `motion.easeExit`; gap `motion.medium` + `motion.easeStandard` | Fade 150 ms |
| Our socket drops (M2) | Whole row dims to last-seen at once | `motion.short`, opacity | Same |
| Connecting (M5) | Dashed ring rotates, one turn per 2 s, avatar at 60 % opacity; stops after 5 s of one attempt (WCAG 2.2.2) | linear 2 s | Static dashed ring |
| Direct/relayed change | Badge crossfade | `motion.short` + `motion.easeStandard` | Instant |
| Pick a device | Selection ring in; composer label crossfades (M16 inline) | `motion.spring` / `motion.short` | Instant |
| Drop target under the pointer (M21) | Accent outline + highlight, no scale | `motion.short` | Same |
| Header collapse to the stack (M22) | scroll-linked | — | 100 ms fade |

## Accessibility

- Presence row: `role="radiogroup"` with `aria-label="Send to"`; Everyone and each device are `role="radio"` with `aria-checked`. Arrow keys move, Space/Enter picks. (It's a single choice, so radios fit better than toggle buttons.)
- Each device's accessible name includes name, kind and state: "Teal Mac, computer, relayed". Status changes are not announced one by one; only join, leave and can't connect are (polite; can't connect is polite too, it's not urgent).
- Device sidebar: `<ul aria-label="Devices in this room">`; the Everyone row is part of the same radiogroup.
- Colour is never the only identifier: every avatar has the name next to it in sidebar, menus and announcements; in compact the name is in the accessible name and shown on long-press/hover.
- Avatar foreground/background pairs pass 4.5:1 for the initial at all 12 hues in both schemes (add to `tokens.test.ts`).
- Drop on a device has a keyboard/touch equivalent: "Send only to …" in the device's menu.
- Targets: avatars use `size.target` even when the drawn circle is smaller.
- Names render with `dir="auto"` and bidi control characters stripped from display (principle 8).

## Acceptance checks

- `data-test="presence-everyone"` is checked when a room opens.
- Clicking `data-test="peer"` for Teal Mac sets the recipient to its id and the composer shows `send.recipient-one`; clicking it again returns to Everyone; Esc does too.
- Recipient stays the same after a successful send.
- When the picked device leaves, the send button is disabled and shows `send.recipient-gone`; it never sends to everyone without a tap.
- A device whose link is open but not yet measured shows neither "Direct" nor "Relayed".
- A relayed connection (fake stats with a `relay` candidate) shows `peer.relayed`.
- After 3 failed attempts the avatar shows `peer.cant-connect` and `data-test="peer-why"`; with `iceServers: null` the reason is `peer.no-relay`.
- During shell `reconnecting`, avatars stay mounted with `data-state="last-seen"`.
- With #35, a device that reconnects within the grace keeps its colour, name and position.
- Two devices named "Mac" are shown as "Mac" and "Mac 2".
- An emoji name's avatar initial is the full emoji cluster.
- Drop on a device row calls the composer with that device as a one-off recipient and leaves the sticky recipient unchanged.
- At 8 devices the (+) button is gone and `peer.full` is shown in the sidebar.
- Join and leave are announced once each in the polite live region; two joins within 2 s produce one merged announcement.
- Reduced motion: no rotating rings.
