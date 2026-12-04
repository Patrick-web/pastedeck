# Settings

**Workflows:** none directly; supports W1 (device name, forget last room), W2 (recognisable names), W5 (arrival sound and vibration). **Issues:** #35 (stable device id and name), #37 (last room stored on the device).

## Job

Lets the user change how Paste Deck looks and sounds on this device, what it's called in rooms, and what it remembers; and tells them plainly what is stored where.

## Anatomy

**Compact** (`overlay`: iOS sheet at the large detent, Android modal bottom sheet expanded to full height):

```
┌──────────────────────────────┐
│ Settings                Done │ ① title, close (iOS: Done trailing)
│                              │
│ THIS DEVICE                  │ ② section (`settings.section.*`)
│ Name           Amber iPhone ›│ ③ device name (row opens an edit field)
│ You are known as Amber iPhone│
│ in rooms.                    │
│                              │
│ APPEARANCE                   │
│ Style  [Match this device|Signature] ④ appearance (typePicker-style control)
│ Colours  [System|Light|Dark] │ ⑤ colour scheme
│ Accent   ○ System ● ● ● ● ●… │ ⑥ accent: System + 12 hue swatches
│                              │
│ SOUND                        │
│ Sound on arrival       [ ○ ] │ ⑦ switch
│ Vibrate on arrival     [ ● ] │ ⑧ Android only
│                              │
│ REMEMBERED ON THIS DEVICE    │
│ Last room                    │ ⑨ code + Forget
│ maple river tiger cloud Forget│
│                              │
│ ABOUT                        │
│ Privacy: what's stored where›│ ⑩ opens a page
│ Acceptable use              ↗│ ⑪ link
│ Version 2.3.0 (a1b2c3d)      │ ⑫ version (`settings.version`)
└──────────────────────────────┘
```

**Expanded** (sidebar page): the sidebar's content slides to Settings with "‹ Room" at the top; the timeline stays visible on the right so appearance changes preview live on real content. Same sections, `type.body` rows, desktop density.

**Medium, or desktop window < 840 px:** centred dialog (`overlay` on desktop), max 560 px wide.

**Privacy page** (pushed inside the same overlay or sidebar page):

```
‹ Settings     Privacy
What happens to what you send
  Rooms ........................  table ⑬
  Events .......................
What this device remembers ......  list ⑭
[ Forget everything on this device ] ⑮
```

## Content and data

| Setting | Stored in (this device only) | Default | Applies |
|---|---|---|---|
| Device name | `pd.deviceName` (#35) | Generated: `{colour} {kind}`, e.g. "Amber iPhone" (presence.md) | Sent to rooms on join and on change (`rename`, **(open)** in presence.md) |
| Device id | `pd.deviceId` (#35) | Random on first run | Not shown, except in Privacy ("a random id for this device") |
| Appearance | `pd.appearance`: `native` \| `signature` | `native` ("Match this device") | Read by the inline start script (shell.md), so it's right on the first frame |
| Colour scheme | `pd.scheme`: `system` \| `light` \| `dark` | `system` | Same. Replaces today's `darkOn` key |
| Accent | `pd.hue`: `system` \| 0–330 in steps of 30 | `system` in native skins; Signature uses a hue always (default 0) | Same. Replaces today's `hue` key. Twelve named swatches, not a free slider, so every choice is one `tokens.test.ts` checks (decided; 11 §1 and 13 M18 follow it) |
| Sound on arrival | `pd.sound`: boolean | off (`sound` flag) | Arrivals and "Arrived on …" (timeline.md, transfer.md) |
| Vibrate | `pd.haptics`: boolean | on (`haptics` flag, Android) | Same moments; only where `navigator.vibrate` exists |
| Last room | `pd.lastRoom = { code, at }` (#37) | — | Rejoin card (pairing.md) |
| Version | Build-time constant (`import.meta.env`) + short commit | — | — |

**Migration:** on first run of the rework, read the old `darkOn` and `hue` keys once: `darkOn` → `pd.scheme = "dark"`; `hue` → the Signature hue, rounded to the nearest 30°. Native skins still start on the System accent **(open: or use the old hue as the accent too)**. Then delete the old keys.

**What's stored where** (the Privacy page; must match the code exactly, principle 3):

| What | Where | For how long |
|---|---|---|
| Room pastes and files | Nowhere. They go straight to the other devices, encrypted. If a direct connection isn't possible they pass through Cloudflare's relay, still encrypted end to end; the relay can't read them | Never stored |
| Room code and device names | In the room on Cloudflare's servers, in memory, while at least one device is in the room (to introduce devices) | Until the last device leaves |
| Relay credentials | In the room's storage on Cloudflare | Deleted when the room empties |
| Event posts and files | On Cloudflare, encrypted in the host's browser; the key is only in the link | Until the event expires (events.md) |
| Your IP address | Seen by Cloudflare for each connection; used for the per-network connection limit | Not kept by Paste Deck **(open: confirm what Cloudflare logs on this plan)** |
| On this device | Device name and id, last room, appearance, sound | Until you forget them or clear site data |

Fixtures: a 40-character name; emoji, Arabic and combining-mark names (`intl-emoji`, `intl-rtl`, `intl-combining` as names); every one of the 12 hues in light and dark (tokens.test.ts already covers Signature contrast).

## States

| State | Trigger | What the user sees | What they can do | Copy |
|---|---|---|---|---|
| Closed | — | Gear in the room menu (compact), sidebar footer (expanded), ⌘/Ctrl+, (shell.md). On the start screen: gear in the top corner | Open | `settings.title` (accessible name): "Settings" |
| Open | Opened | Sections as in Anatomy | Change anything; close | `settings.title`: "Settings"; `app.done`: "Done" (iOS). Sections `settings.section.device`, `settings.section.appearance`, `settings.section.sound`, `settings.section.remembered`, `settings.section.about` |
| Name: viewing | — | Name + explainer | Edit | `settings.device-name`: "Name"; `peer.you-are`: "You are known as {device} in rooms." |
| Name: editing | Row tapped | Text field, max 40, character counter from 30 | Save (Enter / Done); Cancel (Esc) | `settings.device-name-hint`: "Other devices in a room see this name." |
| Name: empty on save | Saved blank | Reverts to the generated name; inline note | — | `settings.name-reset`: "Back to {device}." |
| Name: too long | > 40 characters | Input stops at 40; counter shows 40/40 | — | `settings.name-count`: "{count}/{max}" |
| Name: saved in a room | Saved while connected | `status` flag; others see it at once (needs `rename`) | — | `settings.name-saved`: "Saved. {devices} now see you as {device}." |
| Name: saved, not in a room | Saved on the start screen | `status` flag | — | `settings.name-saved-later`: "Saved. Rooms will see the new name." |
| Appearance | Picked | Whole app crossfades to the other skin (M18) | Switch back | `settings.style`: "Style"; `settings.appearance-match`: "Match this device"; `settings.appearance-signature`: "Signature". Hint `settings.style-hint`: "Match this device looks like the rest of your {platform}. Signature is Paste Deck's own look." |
| Colour scheme | Picked | Instant change (M18) | — | `settings.scheme`: "Colours"; `settings.scheme-system`: "Automatic" (per skin, [16 §3](../16-content.md#3-wording-per-skin)), `settings.scheme-light`: "Light", `settings.scheme-dark`: "Dark" |
| Accent: System | Default in native skins | System swatch selected | Pick a hue | `settings.accent`: "Accent"; `settings.accent-system`: "System" |
| Accent: hue | Swatch picked | Accent changes live | Pick another; back to System | Swatch names, 0–330° in 30° steps: `settings.hue.red` "Red", `settings.hue.orange` "Orange", `settings.hue.amber` "Amber", `settings.hue.lime` "Lime", `settings.hue.green` "Green", `settings.hue.teal` "Teal", `settings.hue.cyan` "Cyan", `settings.hue.blue` "Blue", `settings.hue.indigo` "Indigo", `settings.hue.violet` "Violet", `settings.hue.pink` "Pink", `settings.hue.rose` "Rose" |
| Accent in Signature | Appearance = Signature | System swatch hidden; a hue is always selected | Pick a hue | `settings.accent-signature`: "Signature uses your colour everywhere." |
| Sound | Toggled | Switch; when turned on, plays the sound once as a preview | — | `settings.sound`: "Sound on arrival"; `settings.sound-hint`: "A short sound when something arrives or is delivered." |
| Vibrate (Android) | Toggled | Switch; when turned on, vibrates once | — | `settings.haptics`: "Vibrate on arrival" |
| Vibrate unavailable | No `navigator.vibrate` (iOS, desktop) | Row not shown | — | — |
| Last room known | `pd.lastRoom` set | Code and "last used" time, Forget button | Forget | `settings.last-room`: "Last room"; `settings.last-room-sub`: "{code} · last used {relative}"; `settings.forget`: "Forget" |
| Last room forgotten | Forget | Row shows nothing remembered; `status` flag with Undo (10 s, 17 §1) | Undo | `settings.forgotten`: "Forgot {code}. The start screen won't offer to rejoin it." `app.undo`: "Undo" |
| No last room | Nothing stored | Row text only | — | `settings.no-last-room`: "No room remembered." |
| Forget everything | Privacy page button | `confirm` flag | Forget; Cancel | `settings.forget-all-confirm`: "Forget everything on this device? Your name, last room and settings go back to the defaults. This doesn't affect other devices." Buttons `settings.forget-all`: "Forget everything", `app.cancel`: "Cancel" |
| Forgot everything | Confirmed | All `pd.*` keys removed; new id and name generated; if in a room, rejoin with the new identity **(open: or require leaving first)** | — | `settings.forgot-all`: "Done. This device is now known as {device}." |
| Storage blocked | `localStorage` throws (private mode, storage disabled) | Settings still work for this visit; one line at the top | — | `settings.no-storage`: "This browser isn't letting Paste Deck save settings, so they'll reset when you close it." |
| Privacy page | About › Privacy | Table ⑬ and list ⑭ | Back | `settings.privacy`: "Privacy"; lead `settings.privacy-lead`: "Pastes go straight to the other devices, encrypted. If a direct connection isn't possible, they pass through a relay, still encrypted end to end; the relay can't read them. Nothing is stored." |
| Acceptable use | Link | Opens `/acceptable-use.html` in a new tab (desktop) or in the browser (installed app) | — | `app.acceptable-use`: "Acceptable use" |
| Install | Not installed and installable | "Install Paste Deck" row (pairing.md has the rules) | Install | `pairing.install` |
| Reduced motion | `prefers-reduced-motion` | Skin switch is instant; sheets fade | — | — |

***About the promise (decided):** never claim "nothing goes through our server": with a relay, bytes can pass through Cloudflare's TURN relay, encrypted end to end. The claim everywhere is `settings.privacy-lead` ([principle 3](../10-principles.md#3-say-whats-true), framing §1). Events are the exception and say so: encrypted, stored, deleted on a timer.

## Behaviour

1. **Opening, per layout:**
   - Compact: `overlay` (iOS sheet, large detent; Android bottom sheet, full height; drag down or back to close). Pushes one history entry (shell.md); Privacy pushes another.
   - Medium and desktop below 840 px: centred dialog (`overlay` desktop). Esc closes.
   - Expanded: a sidebar page. The sidebar's room content is replaced by Settings with a "‹ Room" back button; the timeline stays visible. Back, Esc or "‹ Room" returns. Also pushes a history entry.
   - ⌘/Ctrl+, opens it from anywhere (shell.md).
2. **Every change applies at once and is saved at once.** No Save button, no Cancel, except the name field (Enter saves, Esc cancels) and Forget everything (confirm).
3. **Appearance and accent preview live** on the real app behind (expanded: the timeline; compact: the sheet itself changes skin, so the user sees it).
4. **Switching skin keeps the user's place:** the overlay stays open and focus stays on the Style control. Signature uses the same layout family as the device's native skin (11 §1), so the overlay keeps its presentation; only tokens change.
5. **Name edits** are sent to the room after Save, not on each keystroke.
6. **Forget last room** has Undo instead of a confirmation (cheap to undo, cheap to lose).
7. **The vibrate row** exists only where `navigator.vibrate` does (`haptics` flag). **Sound** exists everywhere (`sound` flag), off by default; the sound file is bundled, short (< 300 ms) and quiet.
8. **Signature** is described in one line; there's no gallery of skins. Picking a specific native skin by hand (e.g. the Android look on a Mac) is not offered: `?skin=` exists for testing only (11 §1).

## Skin differences

| Aspect | ios | android | desktop (mac/windows) | signature |
|---|---|---|---|---|
| Container | Sheet, large detent, grabber, "Done" trailing | Bottom sheet full height, or full-screen with a top app bar and ← | Sidebar page (expanded) or dialog; `mac`: sheet attached to the window top | Follows the device's family |
| Layout | Inset grouped list, uppercase footnote section headers | Material list with section titles, dividers | Two-column form (label left, control right) on desktop | Follows family, hue-tinted |
| Style and scheme controls | Segmented controls | Connected button groups | Segmented (`mac`), radio buttons or SelectorBar (`windows`) | Follows family |
| Switches | iOS switch (`<input type="checkbox" switch>` where supported) | Material 3 switch | `mac` checkbox; `windows` toggle switch | Follows family |
| Accent swatches | 28 pt circles in a scrolling row, check on selected | 40 dp circles in a grid | 20 px swatches in a row | Larger swatches on the table edge |
| Saved feedback | `status`: inline | `status`: snackbar | `status`: inline | Follows family |
| Vibrate row | Hidden | Shown | Hidden | Follows family |

## Motion

Moments from [13-motion](../13-motion.md):

| Moment | Property | Token | Reduced motion |
|---|---|---|---|
| Open/close (M13 sheet, M14 dialog) | per `overlay` | `motion.spring` (sheets), `motion.medium` + `motion.easeEnter` (dialogs) | Fade 150 ms |
| Sidebar page push/pop | Sidebar content `translateX` + `opacity` (expanded) | `motion.medium` + `motion.easeStandard` | Fade 150 ms |
| Skin, scheme, accent (M18) | Root crossfade; system-driven changes instant; accent swatch change instant while choosing | `motion.medium` + `motion.easeStandard` | Instant |
| Saved / forgotten (M16) | Inline label or snackbar | per M16 | Fade 150 ms |
| Forget last room row | Row collapses (M19) | `motion.short` + `motion.easeExit` | Fade |

## Accessibility

- The overlay is a modal `dialog` with `aria-labelledby` the "Settings" title; the sidebar page is a `region` with the same label, and focus moves to its heading when it opens.
- Each section is a `group` with its header as the label.
- Style, Colours and Accent are `radiogroup`s (arrow keys move, selection follows focus); each swatch has its colour name as its accessible name ("Teal"), and the selected one is checked, not only outlined.
- Switches use `role="switch"` with `aria-checked`, labelled by their row text.
- Name field: `<label>` "Name", `maxlength="40"`, counter in `aria-describedby`, announced only at 35+ characters.
- Saved and forgotten messages go through the polite live region (shell.md); Undo is reachable by keyboard for its 5 s and the timer pauses while it's focused.
- The skin switch keeps focus on the control that caused it.
- Swatch targets meet `size.target` even when the drawn circle is smaller.

## Acceptance checks

- `data-test="settings"` opens as a sheet on compact (`data-presentation="sheet"`), dialog on medium, sidebar page on expanded.
- Browser back closes Settings; on the Privacy page, back returns to Settings first.
- Picking Signature sets `data-skin="signature"` on `<html>` and stores `pd.appearance = "signature"`; reloading paints Signature on the first frame.
- Colours: System follows `prefers-color-scheme` (emulated); Light and Dark override it; old `darkOn` is migrated and removed.
- Accent: System is selected by default in native skins and absent in Signature; 12 swatches, each with a name.
- `data-test="device-name"` saves on Enter, cancels on Esc, reverts to the generated name when blank, and stops at 40 characters.
- In a room, saving the name sends one `rename` (when #35 lands) and shows `settings.name-saved` naming the other devices.
- The vibrate row is absent when `navigator.vibrate` is undefined.
- `data-test="forget-last-room"` removes `pd.lastRoom`; Undo restores it; the start screen then shows or hides Rejoin accordingly.
- Forget everything asks with `confirm` and removes every `pd.*` key.
- With `localStorage` throwing, Settings opens and shows `settings.no-storage`.
- The Privacy table text matches the code (a review check whenever signalling, TURN or event storage changes).
- No `alert()` anywhere in Settings; the old "Dark Mode On/Off" bug (inventory §7.24) can't recur because the scheme is a three-way control, not a boolean label.
