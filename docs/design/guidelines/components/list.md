# List (PList, PListItem)

**Workflows:** all (settings, event panel, file lists, menus of actions). **Prototype:** `src/prototype/parts/PList.vue`, `src/prototype/parts/PListItem.vue`.

## Job

One list component for every vertical or horizontal run of rows: labelled values, settings rows, actions, file lists, usage meters. It draws rules **between** items only, so a list never starts or ends with a line, and it keeps the terminal look: square, flat, separated by rules, not fills.

## Anatomy

Vertical, stacked items (default):

```
 [ic]  OVERLINE                         trailing
       Title                            value or control
       Subtitle
       [below: e.g. ▮▮▮▮▮▮▮▯▯▯▯▯▯▯▯▯▯▯▯▯ meter]
 ───────────────────────────────────────────────   ← rule between items only
 [ic]  Title                            trailing
```

Inline item (`mode="inline"`): `Title  subtitle ………………… trailing` on one line, title and subtitle cut with an ellipsis.

Inset (`inset`): rules start after the leading icon, like a settings list:

```
 [ic]  Theme                           Mono
       ─────────────────────────────────────
 [ic]  Light / dark                  System
```

Horizontal (`direction="horizontal"`): items sit in a row, divided by vertical rules, and wrap on narrow widths:

```
 Posts        │ Storage       │ Connected
 12 of 500    │ 84 of 500 MB  │ 37 of 200
```

Framed (`framed`): a 1 px `--pd-color-border` outline round the whole list, with 12 px side padding inside.

## Props, slots, events

**PList**

| Prop | Values | Default | Effect |
|---|---|---|---|
| `direction` | `vertical` \| `horizontal` | `vertical` | Stack, or row that wraps. Horizontal items are `flex: 1 1 0`, min width **8rem**, 12 px side padding (the first item has none unless framed) |
| `size` | `regular` \| `dense` | `regular` | Row padding **12 px** vs **7 px** top and bottom; gap 12 vs 10 px; leading slot width **20 vs 16 px** |
| `dividers` | boolean | `true` | Rules between items |
| `inset` | boolean | `false` | Vertical rules start after the leading slot (lead + gap + side padding) |
| `framed` | boolean | `false` | Outline in `--pd-color-border`, 12 px side padding |
| `tag` | `ul` \| `ol` \| `div` | `ul` | Element. With `div`, it gets `role="list"` and items must set `plain` |
| `label` | string | — | `aria-label` for the list |

**PListItem**

| Prop | Values | Effect |
|---|---|---|
| `mode` | `stacked` \| `inline` | Stacked: overline, title, subtitle in a column. Inline: title then subtitle on one baseline, nowrap with ellipsis |
| `title`, `subtitle`, `overline`, `value` | string | Text for the slots of the same name (`value` fills trailing) |
| `as` | `""` \| `button` \| `a` | The row itself becomes the control and emits `select`. `button` gets `type="button"`; `a` uses `href` |
| `href` | string | For `as="a"` |
| `danger` | boolean | Title and leading icon in `--pd-color-danger` |
| `selected` | boolean | Inverse video: row background `--pd-color-surface-inverse`, text `--pd-color-on-inverse`; subtitle, overline and trailing inherit it |
| `plain` | boolean | Renders a `div` with `role="listitem"` (when the PList is a `div`) |

| Slot | Use | Style |
|---|---|---|
| `leading` | Icon (decorative, `aria-hidden`) | Centred in the lead width, `--pd-color-text-secondary` |
| default | Title | `--pd-font-ui`, body size, ellipsis |
| `overline` | Category word above the title | `--pd-font-label`, caption size, uppercase, 0.06em tracking, `--pd-color-text-secondary` |
| `subtitle` | One more line | Footnote size, `--pd-color-text-secondary`, wraps anywhere (stacked) |
| `trailing` | Value, icon or control | `--pd-font-label`, footnote size, **tabular numbers**, `--pd-color-text-secondary` |
| `below` | Full-width part under the row: a stepped meter, a warning label | Padding-bottom = row padding; pulled up by half the row padding |

Event: `select` (only when `as` is set).

## Rules

1. **Rules between items only:** never before the first or after the last. Vertical lists use top rules on item 2…n; horizontal lists use left rules.
2. **Rule colour: `--pd-color-border-subtle`** (items inside one list, [12-tokens](../12-tokens.md)). The frame uses `--pd-color-border`. *Prototype gap:* PList draws dividers in `--pd-color-border`; switch to `border-subtle`.
3. Inset rules are drawn as a 1 px background line sized `100% − lead − gap − side padding`, right-aligned, so the rule starts under the title.
4. No rounded corners, no shadows, no fills except the hover and selected states.
5. **Interactive rows** (`as` set): min-height `--pd-size-target`; hover = `--pd-color-surface-sunken` fill; focus = 2 px `--pd-color-focus` outline, offset −2 px (inside the row). The whole row is the target, not just the text.
6. Changing numbers in `trailing` use tabular figures and change at most once a second ([13-motion](../13-motion.md) M20).
7. Copy: titles are labels ("Posts", "Theme", "End event…"); no helper sentences in subtitles. A subtitle carries a value ("maple river tiger cloud · 2 min ago"), not an explanation.

## Where it's used

| Place | Configuration |
|---|---|
| Event usage panel ([events](events.md#plan-usage)) | `size="dense"`, items `mode="inline"`, title "Posts" / "Storage" / "Connected", value "12 of 500"; `below` holds a **20-cell stepped meter** and, at ≥ 90 %, a warning label with an icon |
| Event controls | `size="dense"`, items `as="button"`: "End event…" (leading ✕), "Delete…" (`danger`), "Leave" |
| Settings ([settings](settings.md)) | `inset`, rows `as="button"` that open a choice; choices themselves are a list with the picked row `selected` |
| File lists in a card or viewer ([previews](previews.md), [timeline](timeline.md)) | `size="dense"`, leading file icon, title = name (middle-truncated), trailing = size |
| Delivery details ([transfer](transfer.md)) | One row per device: leading device icon, title = name, trailing = state word |
| Summary strips | `direction="horizontal"` for side-by-side figures |

**Stepped meter** (the `below` slot): a grid of **20** equal cells, 2 px gap, 8 px high. Empty cell: 1 px `--pd-color-border` outline. Lit cell: `--pd-color-text` fill. Warning row: lit cells `--pd-color-warning`, always with a warning icon and text. Lit cells = `round(min(1, used / max) × 20)` for usage meters; for progress meters use `floor(progress × 20)` and all 20 only when complete ([13-motion](../13-motion.md)).

## Platform differences

| Aspect | Touch (`pointer: coarse`) | Pointer (`pointer: fine`) |
|---|---|---|
| Interactive row min height | 44 px | 32 px |
| Hover fill | None | Sunken fill |

Nothing else changes per platform.

## Motion

None. Rows don't animate in or out; selection changes instantly (inverse video). List inserts follow the parent's rule (M19).

## Accessibility

- `ul`/`ol` with `li` by default; with `tag="div"`, `role="list"` and items `plain` (`role="listitem"`).
- Leading icons are `aria-hidden`; the title is the accessible name of a row control.
- Interactive rows are real `<button>` or `<a>` elements filling the row; selected rows in a choice list sit inside a `radiogroup` with `role="radio"` and `aria-checked`, not just inverse colours.
- Meters: `role="meter"`, `aria-label` = row title, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax`, `aria-valuetext` = the visible value ("84 MB of 500 MB").
- Danger rows also carry their meaning in the label ("Delete…"), never by colour alone.

## Acceptance checks

- A 3-item vertical list renders exactly 2 rules; a 1-item list renders none.
- Inset rules start at the title's left edge (lead + gap + padding).
- A horizontal list at 320 px wraps items at 8rem and keeps vertical rules only between items on the same row's flow.
- `as="button"` rows emit `select` on click, Enter and Space, are at least `--pd-size-target` high, and show the inset focus outline.
- `selected` rows have `--pd-color-surface-inverse` background and `aria-checked="true"` when in a radiogroup.
- Dividers use `--pd-color-border-subtle`; the frame uses `--pd-color-border`.
- A usage meter at 84 of 500 lights 3 of 20 cells and has `aria-valuetext="84 MB of 500 MB"`.
