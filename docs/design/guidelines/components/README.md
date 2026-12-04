# Component specs

One file per component (or tight group), all in the one Paste Deck look: the circuit board and the terminal rules (square, flat, straight lines, stepped progress, black and white by default). Read [principles](../10-principles.md), [adaptation](../11-adaptation.md), [tokens](../12-tokens.md) and [visualisation](../15-visualisation.md) first; specs refer to behaviour flags (`overlay`, `menu`, `status`…), CSS tokens (`--pd-color-surface`, `--pd-font-label`…) and motion moments (M1–M25) by name instead of repeating values. Copy keys come from [16-content](../16-content.md). Where a spec and the app disagree, the spec wins and says so in a "Prototype gap" note. The prototype that led here (`src/prototype/`) was deleted on 2026-12-04; paths to it in these docs refer to commit `394d64c`. The working reference is now the app itself: `src/screens/` and `src/ui/`.

| Spec | Covers | Workflows |
|---|---|---|
| [shell](shell.md) | App shell, compact and expanded layouts, navigation and back, keyboard shortcuts, connection banner | all |
| [pairing](pairing.md) | Start screen, create/join, room QR and four words, scanner, Rejoin, the empty room | W1, W2 |
| [presence](presence.md) | Your chip and the device packages on the board, connection state per device, picking a recipient | W2, W6 |
| [composer](composer.md) | Paste/drop anywhere, intent detection, text formatting, code editing, attachments, send button states | W1, W3, W4 |
| [transfer](transfer.md) | Outgoing and incoming progress in steps, delivery per device, cancel, retry | W3, W5, W6, W9 |
| [timeline](timeline.md) | The list of pastes: cards per type, sender and time, new-arrival pill, grouping, empty and capped states | W5 |
| [previews](previews.md) | Full viewer and inline previews for every kind; saving and sharing out | W4, W5 |
| [events](events.md) | The event board, host view, presenter view, attendee feed, usage, expiry, reports | W7, W8 |
| [list](list.md) | PList / PListItem: the one list component (rules between items, rows as buttons, meters below) | all |
| [settings](settings.md) | Themes (Mono, Phosphor, Amber, Paper, Signature colour), light/dark, device name, sound, privacy | — |

## Rules every spec follows

- **No rounded corners**, no shadows, glows, gradients or blur. Lines at 0°, 45° or 90° only.
- **Hierarchy from the theme ladders**, not decoration: regions on the base surface split by strong rules; cards raised with a default border; overlays with a strong border; wells sunken; selected and lit = inverse video; your own posts get a 3 px left rule.
- **Progress in counted steps** (20-cell meters, stepped traces); lit = `floor(progress × n)`, full only when done.
- **Nothing moves while idle.** Counts change at most once a second.
- **Labels, not explanations.** State words in the drawing are uppercase in the label face (`SENDING 40%`, `FAILED`, `RELAY`). One-sentence explanations only behind a tap. Required privacy lines stay.

## Template

```markdown
# <Component>

**Workflows:** W# … **Issues:** #… (engineering prerequisites it depends on)

## Job
One or two sentences: what the user gets done with it.

## Anatomy
ASCII sketch (compact, and expanded if different) with every part named, and the tokens each part uses.

## Content and data
What it shows, where each value comes from in the code (or which issue adds it), and the fixtures (`src/design/fixtures.ts`, `design-fixtures/`) it must be checked against.

## States
Table: State | Trigger (inventory ref or issue) | What the user sees | What they can do | Copy (key from 16-content, terse text).
Every relevant state from research/01-state-inventory.md must appear. Include empty, loading, error, disabled, offline, overflow and the reduced-motion version.

## Behaviour
Interaction rules in numbered steps: gestures, keyboard, focus order, what happens on each action.

## Platform differences
Layout and input only, never visual style: compact (< 840 px container width) vs expanded, sheet vs dialog or side panel, touch vs pointer target sizes, safe areas, keyboard shortcuts, share in/out, haptics (Android only).

## Motion
Each change: trigger → what changes (stepped where it's progress) → token (`--pd-motion-*`) → reduced-motion version.

## Accessibility
Roles, accessible names, live-region announcements, focus management, target sizes, contrast notes.

## Acceptance checks
Testable bullets (become `data-test` hooks and Vitest/Playwright checks).
```
