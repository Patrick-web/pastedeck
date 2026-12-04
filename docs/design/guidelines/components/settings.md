# Settings

**Workflows:** none directly; supports W1 (device name, forget last room), W2 (recognisable names), W5 (arrival sound and vibration). **Issues:** #35 (stable device id and name), #37 (last room stored on the device).

## Job

Change how Paste Deck looks and sounds on this device, what it's called in rooms, and what it remembers; and say plainly what is stored where.

## Anatomy

One column of [PList](list.md)s (inset rules, rows as buttons), one list per section, sections headed by an overline in the label face. Sections are separated by space, not rules; the container is an overlay with a strong border.

```
┌──────────────────────────────────────┐
│ Settings                         [✕] │
│══════════════════════════════════════│ strong rule
│ THIS DEVICE                          │
│ [▯] Name                Amber iPhone │
│                                      │
│ APPEARANCE                           │
│ [◧] Theme                       Mono │ → opens the theme list
│     ───────────────────────────────  │ inset rule
│ [◐] Light / dark              System │ → opens the scheme list
│ [■] Colour                      Teal │ only with Signature colour
│                                      │
│ SOUND                                │
│ [♪] Sound on arrival           [OFF] │
│     ───────────────────────────────  │
│ [≋] Vibrate on arrival          [ON] │ Android only
│                                      │
│ REMEMBERED                           │
│ [↺] Last room            Forget      │
│     maple river tiger cloud · 2 h    │
│                                      │
│ ABOUT                                │
│ [🔒] Privacy                       › │
│     ───────────────────────────────  │
│ [↗] Acceptable use                 ↗ │
│     ───────────────────────────────  │
│     Version          2.3.0 · a1b2c3d │
└──────────────────────────────────────┘
```

**Theme list** (pushed in the same container; picked row = inverse video, the list is a radiogroup):

```
 ‹ Settings      Theme
 ┃█ Mono                    LIGHT / DARK █┃  ← selected: inverse
   Phosphor                      DARK ONLY
   Amber                         DARK ONLY
   Paper                        LIGHT ONLY
   Signature colour           LIGHT / DARK
```

Each row's leading slot is a square swatch: 16 px, split diagonally (45°) into the theme's base and ink, 1 px border. No previews beyond that: the app behind changes live.

**Light / dark list:** System, Light, Dark. For a fixed-scheme theme the row is disabled and shows the fixed scheme as its value ("Dark", "Light"); no explanation.

**Colour list** (Signature colour only): 12 rows, leading square swatch of the hue, title = name (Red, Orange, Amber, Lime, Green, Teal, Cyan, Blue, Indigo, Violet, Pink, Rose). Expanded layouts may show the 12 as a 6 × 2 grid of square swatches with names under them; still a radiogroup.

**Privacy page** (pushed): a table of what goes where (below) and **Forget everything on this device** (danger button).

Switches are square: a 36 × 20 px box with a 16 px square knob; on = inverse fill with `ON`, off = outline with `OFF` (label face, caption size). They are toggle buttons with text, not colour-only.

## Content and data

| Setting | Stored (this device only) | Default | Applies |
|---|---|---|---|
| Device name | `pd.deviceName` (#35) | Generated `{colour} {kind}`, e.g. "Amber iPhone" ([presence](presence.md)) | Sent on join and on change (`rename`, **(open)**) |
| Device id | `pd.deviceId` (#35) | Random | Not shown except in Privacy |
| Theme | `pd.theme`: `mono` \| `phosphor` \| `amber` \| `paper` \| `hue` | `mono` | Read by the inline start script ([shell](shell.md)) so the first frame is right |
| Light / dark | `pd.scheme`: `system` \| `light` \| `dark` | `system` | Ignored by Phosphor and Amber (dark) and Paper (light). Replaces `darkOn` |
| Colour (Signature) | `pd.hue`: 0–330 in steps of 30 | 0 | Only for `hue`. Replaces the old `hue` key. 12 named swatches so every value is tested in `tokens.test.ts` |
| Sound on arrival | `pd.sound` | off | Arrivals and "Arrived" ([timeline](timeline.md), [transfer](transfer.md)) |
| Vibrate | `pd.haptics` | on | Only where `navigator.vibrate` exists (Android) |
| Last room | `pd.lastRoom = { code, at }` (#37) | — | Rejoin ([pairing](pairing.md)) |
| Version | Build constant + short commit | — | — |

Theme values and ladders are in [12-tokens](../12-tokens.md); themes never change layout, only colour.

**Migration (first run):** `darkOn` → `pd.scheme = "dark"`; old `hue` → `pd.hue` rounded to 30°, but `pd.theme` stays `mono` (the old pink is not forced on anyone) **(open: switch users who had a non-default hue to Signature colour?)**. Then delete `darkOn`, `hue` and any `pd.appearance` / `pd.skin` from earlier builds.

**What's stored where** (Privacy page; must match the code, principle 3). This is the one place in the app with sentences; it's a privacy statement, not UI help.

| What | Where | How long |
|---|---|---|
| Room pastes and files | Nowhere. Straight to the other devices, encrypted; through Cloudflare's relay if needed, still end-to-end encrypted | Never stored |
| Room code, device names | In the room on Cloudflare, in memory, to introduce devices | Until the last device leaves |
| Relay credentials | The room's storage on Cloudflare | Deleted when the room empties |
| Event posts and files | On Cloudflare, encrypted in the host's browser; the key is only in the link | Until the event is deleted ([events](events.md)) |
| Your IP address | Seen by Cloudflare per connection; used for the connection limit | Not kept by Paste Deck **(open: what Cloudflare logs)** |
| On this device | Name, id, last room, theme, sound | Until you forget them or clear site data |

Fixtures: 40-character name; emoji, Arabic and combining-mark names; every theme × light/dark × normal/more contrast, and all 12 hues (tokens.test.ts).

## States

| State | Trigger | Shows | Can do | Copy |
|---|---|---|---|---|
| Closed | — | Settings button in the room menu (compact), panel footer (expanded), ⌘/Ctrl+, ; gear on the start screen | Open | `settings.title`: "Settings" |
| Open | Opened | Sections | Change; close | Section overlines `settings.section.device` "This device", `.appearance` "Appearance", `.sound` "Sound", `.remembered` "Remembered", `.about` "About" |
| Name: viewing | — | Row with the name as value | Edit | `settings.device-name`: "Name" |
| Name: editing | Row tapped | Text field (sunken, strong border), max 40, counter from 30 | Save (Enter); Cancel (Esc) | `settings.name-count`: "{count}/40" |
| Name: blank on save | Saved empty | Reverts to the generated name | — | `settings.name-reset`: "Reset to {device}" |
| Name: saved | Saved | Inline label swap on the row, 2 s | — | `settings.name-saved`: "Saved" |
| Theme | Row picked | Whole app changes at once (M18); picked row inverse | Pick another | `settings.theme`: "Theme"; `settings.theme.mono` "Mono", `.phosphor` "Phosphor", `.amber` "Amber", `.paper` "Paper", `.hue` "Signature colour"; values `settings.theme.follows` "Light / dark", `.dark-only` "Dark only", `.light-only` "Light only" |
| Light / dark | Picked | Instant | — | `settings.scheme`: "Light / dark"; `settings.scheme-system` "System", `-light` "Light", `-dark` "Dark" |
| Light / dark fixed | Phosphor, Amber or Paper | Row disabled, value = fixed scheme | — | (value only) |
| Colour | Signature colour picked | Colour row appears; hue list | Pick a hue | `settings.colour`: "Colour"; `settings.hue.red` … `settings.hue.rose` |
| Sound | Toggled | Switch; plays once when turned on | — | `settings.sound`: "Sound on arrival" |
| Vibrate | Toggled (Android) | Switch; vibrates once when turned on | — | `settings.haptics`: "Vibrate on arrival" |
| Vibrate unavailable | No `navigator.vibrate` | Row absent | — | — |
| Last room | `pd.lastRoom` set | Code · last used, Forget | Forget | `settings.last-room`: "Last room"; `settings.forget`: "Forget" |
| Forgotten | Forget | Row shows "None"; inverse toast with Undo (10 s, paused on focus) | Undo | `settings.forgotten`: "Forgot {code}"; `app.undo` |
| No last room | Nothing stored | Value "None" | — | `settings.no-last-room`: "None" |
| Forget everything | Privacy page | `confirm` dialog | Forget; Cancel | `settings.forget-all-confirm`: "Forget everything on this device?"; body: "Name, last room and settings reset."; `settings.forget-all`: "Forget everything" |
| Forgot everything | Confirmed | All `pd.*` removed; new id and name | — | `settings.forgot-all`: "Now {device}" |
| Storage blocked | `localStorage` throws | One warning line at the top | — | `settings.no-storage`: "Settings won't be saved" |
| Privacy | Row | Table | Back | `settings.privacy`: "Privacy"; lead `settings.privacy-lead`: "Nothing is stored. Pastes go straight to the other devices, encrypted, or through a relay that can't read them." |
| Acceptable use | Row | Opens `/acceptable-use.html` | — | `app.acceptable-use` |
| Install | Installable | "Install Paste Deck" row | Install | `pairing.install` |

**The promise:** never "nothing goes through our server" (a relay is a server). Events say they're stored.

*Prototype gap:* the prototype has no settings screen; the theme is chosen in the prototype switcher (`PrototypeApp.vue`, `THEMES` in `terminal.ts`). Use `THEMES` order and labels, except "Mono (black and white)" → "Mono".

## Behaviour

1. **Opening:** compact = bottom sheet (full height; drag down or back closes); expanded = side panel replacing the room's left region, with "‹ Room" at the top, the board and timeline still visible. ⌘/Ctrl+, from anywhere. Pushes a history entry; sub-lists (Theme, Light / dark, Colour, Privacy) push another.
2. **Every change applies and saves at once.** No Save/Cancel except the name field and Forget everything.
3. **Theme changes preview live** on the real app; focus stays on the picked row.
4. Picking Phosphor, Amber or Paper keeps `pd.scheme` as it was; switching back to Mono or Signature colour uses it again.
5. Name edits go to the room after Save, not per keystroke.
6. Forget last room has Undo, no confirmation.
7. Vibrate row only where `navigator.vibrate` exists; Sound everywhere, off by default; bundled sound < 300 ms.
8. No explanation lines under rows. Theme names and value labels are the whole description.
9. `?theme=` and `?scheme=` in the URL force a value for testing only (never stored).

## Platform differences

| Aspect | Compact (< 840 px) | Expanded (≥ 840 px) |
|---|---|---|
| Container | Bottom sheet, overlay surface, strong top rule, grabber | Side panel (left region, strong right rule) |
| Sub-lists | Push inside the sheet | Push inside the panel |
| Confirm | Dialog (overlay, strong border) | Same |

| Aspect | Touch | Pointer / keyboard |
|---|---|---|
| Row height | 44 px | 32 px |
| Shortcut | — | ⌘/Ctrl+, opens; Esc closes |
| Vibrate row | Android only | — |

## Motion

From [13-motion](../13-motion.md).

| Moment | What changes | Token | Reduced motion |
|---|---|---|---|
| Open/close (M13 sheet, M14 panel) | Slide from the edge, no overshoot | `--pd-motion-medium`, ease-enter; close `--pd-motion-short` | Fade 150 ms |
| Sub-list push/pop | Content swaps | instant | Instant |
| Theme / scheme / colour (M18) | Root changes in one step; no crossfade, no wipe | instant | Instant |
| Saved, forgotten (M16) | Label swap; inverse toast | instant | Same |
| Forget row | Value changes in place | instant | Same |

## Accessibility

- Sheet: modal `dialog` labelled "Settings"; side panel: `region` with the same label, focus to its heading on open.
- Each section is a `group` named by its overline.
- Theme, Light / dark and Colour are `radiogroup`s: arrow keys move, selection follows focus; rows `role="radio"` with `aria-checked`; disabled scheme rows have `aria-disabled` and the fixed value in their name ("Light / dark, Dark, fixed by theme").
- Swatches are decorative (`aria-hidden`); the name carries the choice.
- Switches: `role="switch"`, `aria-checked`, labelled by the row; the ON/OFF text is visible.
- Name field: `<label>`, `maxlength="40"`, counter in `aria-describedby`, announced from 35 characters.
- Saved and forgotten go through the polite live region; Undo reachable by keyboard, timer paused on focus.
- Every theme meets the contrast checks in [12-tokens](../12-tokens.md); switching never moves focus.

## Acceptance checks

- `data-test="settings"` opens as a sheet on compact (`data-presentation="sheet"`) and a side panel on expanded.
- Back closes Settings; from a sub-list, back returns to Settings first.
- Picking Phosphor sets `data-theme="phosphor"` and `data-scheme="dark"` on `<html>`, stores `pd.theme`, and keeps `pd.scheme` unchanged; reloading paints Phosphor on the first frame.
- With Paper, the Light / dark row is disabled and shows "Light"; with Mono it is enabled.
- Colour row exists only with Signature colour; 12 named options; the picked one has `aria-checked="true"` and inverse video.
- No element in Settings has a non-zero `border-radius`, a shadow or a gradient; no row has a subtitle that explains the setting.
- `data-test="device-name"` saves on Enter, cancels on Esc, reverts when blank, stops at 40.
- In a room, saving the name sends one `rename` (#35).
- Vibrate row absent without `navigator.vibrate`.
- `data-test="forget-last-room"` removes `pd.lastRoom`; Undo restores it.
- Forget everything confirms and removes every `pd.*` key.
- With `localStorage` throwing, Settings opens and shows `settings.no-storage`.
- Old `darkOn`, `hue`, `pd.appearance` keys are migrated or removed on first run.
- The Privacy table matches the code (review check when signalling, TURN or event storage changes).
