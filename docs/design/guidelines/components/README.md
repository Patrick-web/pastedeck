# Component specs

One file per component (or tight group). Every spec follows the template below so they can be compared and checked. Read [principles](../10-principles.md), [adaptation](../11-adaptation.md) and [tokens](../12-tokens.md) first; specs refer to their behaviour flags (`overlay`, `menu`, `status`…) and token roles (`surface`, `type.body`…) by name instead of repeating values.

| Spec | Covers | Workflows |
|---|---|---|
| [shell](shell.md) | App shell, layouts per size class, navigation and back, keyboard shortcuts, connection banner | all |
| [pairing](pairing.md) | Start screen, create/join, room QR and four words, scanner, Rejoin, pairing view in an empty room | W1, W2 |
| [presence](presence.md) | Device avatars and names, your own identity, presence row and sidebar, connection state per device, recipient picking | W2, W6 |
| [composer](composer.md) | Paste/drop anywhere, intent detection, text formatting, code editing, attachments tray, recipient, send button states | W1, W3, W4 |
| [transfer](transfer.md) | Outgoing progress, delivery per device, incoming progress, queue, cancel, retry | W3, W5, W6, W9 |
| [timeline](timeline.md) | The list of pastes: cards per type, sender and time, new-arrival pill, grouping, empty and capped states | W5 |
| [previews](previews.md) | Full viewer and inline previews for text, formatted text, code, link, image, SVG, HEIC, video, audio, PDF, CSV, archive, unknown | W4, W5 |
| [events](events.md) | Host presenter view, host controls, attendee feed, expiry, reports | W7, W8 |
| [settings](settings.md) | Appearance (skin), accent, scheme, device name, sounds/haptics, about and privacy | — |

## Template

```markdown
# <Component>

**Workflows:** W# … **Issues:** #… (engineering prerequisites it depends on)

## Job
One or two sentences: what the user gets done with it.

## Anatomy
ASCII sketch (compact, and expanded if different) with every part named.

## Content and data
What it shows, where each value comes from in the code (or which issue adds it), and the fixtures (`src/design/fixtures.ts`, `design-fixtures/`) it must be checked against.

## States
Table: State | Trigger (inventory ref or issue) | What the user sees | What they can do | Copy (key from 16-content).
Every relevant state from research/01-state-inventory.md must appear. Include empty, loading, error, disabled, offline, overflow and the reduced-motion version.

## Behaviour
Interaction rules in numbered steps: gestures, keyboard, focus order, what happens on each action.

## Skin differences
Table: Aspect | ios | android | desktop (mac/windows) | signature. Only what differs, in terms of the behaviour flags and tokens.

## Motion
Each animated change: trigger → property → token (duration, easing or spring) → reduced-motion version.

## Accessibility
Roles, accessible names, live-region announcements, focus management, target sizes, contrast notes.

## Acceptance checks
Testable bullets (become `data-test` hooks and Vitest/Playwright checks in Phase 2).
```
