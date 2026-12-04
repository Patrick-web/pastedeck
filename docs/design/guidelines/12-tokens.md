# Design tokens

**Status:** Phase 1, revised 2026-12-04.
**Source of truth:** the prototype's `src/prototype/concepts/orbit/terminal.ts` (themes and ladders) and `hierarchy.css` (how the ladders are applied), on top of the Signature base in `src/design/tokens.ts`. §11 says how to collapse `tokens.ts` to the set below. Once that's done, `tokens.ts` is the source of truth and this doc follows it.

## 1. Tiers

| Tier | What | Where |
|---|---|---|
| **Theme** | Raw values for one theme: the five ladders (surface, line, ink, accent, status) | `THEMES` in `tokens.ts` (from `terminal.ts`) |
| **Semantic** | Roles components use: `bg`, `surfaceOverlay`, `borderStrong`, `textMuted`, `type.body`, `size.target`, `motion.step`… | The `Tokens` type; every theme fills every role |
| **CSS** | The roles as custom properties: `--pd-color-*`, `--pd-font-*`, `--pd-type-*`, `--pd-size-*`, `--pd-motion-*` | `cssVariables(tokens)`, written on the app root |

Components only use the CSS variables. They never use raw hex values, never check the theme, and never set `border-radius`, `box-shadow`, gradients or `filter`.

## 2. Themes

One theme is active at a time. It's a setting ([settings](components/settings.md)); the default is **Mono**.

| Theme | Id | Scheme | Character |
|---|---|---|---|
| **Mono** (default) | `mono` | Follows light/dark | Black and white. Ink is the accent; success is ink too, so only danger and warning carry colour |
| **Phosphor** | `phosphor` | Dark only | Green phosphor terminal |
| **Amber** | `amber` | Dark only | Amber terminal |
| **Paper** | `paper` | Light only | Warm off-white paper, near-black ink |
| **Signature colour** | `hue` | Follows light/dark | The user's hue (12 named swatches, 0–330° in 30° steps) fitted onto the same ladders |

- For themes that follow the scheme, light/dark follows `prefers-color-scheme` unless the user picks Light or Dark. Fixed-scheme themes ignore that setting (the setting shows the fixed scheme, disabled).
- `data-theme` and `data-scheme` are set on `<html>` by an inline script before first paint, so there's no flash.
- **Status colours stay in every theme**, so errors still read as errors.

## 3. Ladders

Every theme fills the same ladders, so hierarchy reads the same in all of them.

| Ladder | Step | CSS variable | Use |
|---|---|---|---|
| **surface** | base | `--pd-color-bg` | The page, level 0. Regions sit on it and are told apart by rules, not fills |
| | raised | `--pd-color-surface` | Level 1: cards, packages on the board |
| | overlay | `--pd-color-surface-overlay` | Level 2: sheets, menus, popovers, dialogs. Always with a strong line |
| | sunken | `--pd-color-surface-sunken` | Wells: fields, code, the pairing well, empty meter cells, row hover |
| | inverse | `--pd-color-surface-inverse` | Selected or lit: the ink as a fill (inverse video) |
| **line** | subtle | `--pd-color-border-subtle` | Between items of one list, inside a card, the board's grid dots |
| | default | `--pd-color-border` | Around cards and fields: one thing against the next; idle traces |
| | strong | `--pd-color-border-strong` | Between regions (board │ timeline, header │ body) and around overlays; chip legs |
| **ink** | primary | `--pd-color-text` | Body text, titles, the chip outline |
| | secondary | `--pd-color-text-secondary` | Times, sizes, status lines. Still ≥ 4.5:1 on every surface |
| | muted | `--pd-color-text-muted` | Decoration and disabled only (silkscreen labels, grabber). Never for text a user must read |
| | on inverse | `--pd-color-on-inverse` | Text and icons on the inverse surface |
| **accent** | | `--pd-color-accent`, `--pd-color-on-accent` | Lit trace steps, the paste marker, primary button fill. In Mono, Phosphor, Amber and Paper it equals the primary ink |
| **status** | | `--pd-color-success`, `--pd-color-warning`, `--pd-color-danger`, `--pd-color-on-danger` | ARRIVED; warning icons and fills; FAILED, CAN'T CONNECT, REFUSED, destructive buttons |
| other | | `--pd-color-focus`, `--pd-color-scrim` | Focus rings (= primary ink); behind modal overlays |

### Hierarchy rules

From `hierarchy.css`. They replace shadows, glows and tints.

| Thing | Surface | Line |
|---|---|---|
| Regions (sidebar │ timeline, header │ body, panel │ stage) | base | **strong** rule between them, not a fill |
| Cards | raised | default border, 1 px |
| Your own cards and posts | raised | default border plus a **3 px left rule in `--pd-color-text`** instead of a tint |
| Items in one list | — | **subtle** rule between items only ([list](components/list.md)) |
| Overlays: sheets, dialogs, menus, popovers, the relay explanation, the Add-device card | overlay | **strong** border, 1 px; sheets only on top. No shadow |
| Sheet header | overlay | subtle rule under it |
| Wells: fields, link fields, banners | sunken | default border; text fields use **strong** (see §4 note) |
| Selected (Everyone chip, a picked package, a selected list row) | inverse | — |
| Toasts and notices | inverse | strong border |
| Primary button | accent fill, on-accent text | — |
| Secondary button | transparent | default border, text in primary ink |
| Destructive button | danger fill, on-danger text | — |
| A card the board points to (`lit`) | — | 2 px outline in primary ink, offset 2 px |

## 4. Values per theme

Copied from `terminal.ts`. Contrast ratios were measured against the worst of base, raised, overlay and sunken.

| Role | Mono dark | Mono light | Phosphor | Amber | Paper |
|---|---|---|---|---|---|
| surface base | `#000000` | `#ffffff` | `#020a04` | `#0d0700` | `#f4f1ea` |
| surface raised | `#0c0c0c` | `#ffffff` | `#06140a` | `#160c02` | `#fbf9f4` |
| surface overlay | `#161616` | `#ffffff` | `#0b1f10` | `#211305` | `#ffffff` |
| surface sunken | `#000000` | `#f0f0f0` | `#000000` | `#000000` | `#e9e5db` |
| surface inverse | `#f2f2f2` | `#000000` | `#5cff8a` | `#ffb000` | `#1a1814` |
| line subtle | `#262626` | `#e3e3e3` | `#1b5a2a` | `#5a3a0a` | `#ddd8cc` |
| line default | `#4d4d4d` | `#a8a8a8` | `#2a8a43` | `#8c5a10` | `#a39d8f` |
| line strong | `#8c8c8c` | `#000000` | `#4fd673` | `#d18a14` | `#1a1814` |
| ink primary | `#f2f2f2` | `#000000` | `#5cff8a` | `#ffb000` | `#1a1814` |
| ink secondary | `#a6a6a6` | `#575757` | `#3bbf5f` | `#c98c12` | `#5a554b` |
| ink muted | `#5c5c5c` | `#9e9e9e` | `#1f6b33` | `#6e450b` | `#a39d8f` |
| on inverse | `#000000` | `#ffffff` | `#020a04` | `#0d0700` | `#f4f1ea` |
| accent / on accent | `#f2f2f2` / `#000000` | `#000000` / `#ffffff` | `#5cff8a` / `#020a04` | `#ffb000` / `#0d0700` | `#1a1814` / `#f4f1ea` |
| success | `#f2f2f2` | `#000000` | `#5cff8a` | `#ffb000` | `#1a1814` |
| warning | `#e6c34a` | `#8a6400` | `#e6d84a` | `#ffd966` | `#8a6400` |
| danger / on danger | `#ff5f56` / `#000000` | `#c4170f` / `#ffffff` | `#ff6b5c` / `#020a04` | `#ff5c4d` / `#0d0700` | `#b3261e` / `#ffffff` |
| scrim | `rgba(0,0,0,.72)` | `rgba(0,0,0,.4)` | `rgba(0,0,0,.75)` | `rgba(0,0,0,.75)` | `rgba(26,24,20,.4)` |
| focus | = ink primary | = ink primary | = ink primary | = ink primary | = ink primary |
| **Measured:** secondary | 7.4:1 | 6.3:1 | 7.2:1 | 6.2:1 | 5.9:1 |
| danger | 6.1:1 | 5.3:1 | 6.2:1 | 5.9:1 | 5.2:1 |
| line default on base | 2.5:1 | 2.4:1 | 4.6:1 | 3.4:1 | 2.4:1 |
| line strong on base | 6.3:1 | 21:1 | 10.7:1 | 7.0:1 | 15.7:1 |

**Signature colour** is computed from the hue (`signatureColors(hue, scheme, more)` in `tokens.ts`) and fitted onto the ladders exactly as `fromColors()` in `terminal.ts` does:

| Ladder step | From the hue palette |
|---|---|
| base, raised, overlay, sunken | `bg`, `surface`, `surfaceRaised`, `surfaceSunken` |
| inverse / on inverse | `accent` / `onAccent` |
| line subtle | `color-mix(in oklab, border 55%, bg)` |
| line default | `border` |
| line strong | `textSecondary` (dark), `text` (light) |
| ink primary, secondary | `text`, `textSecondary` |
| ink muted | `color-mix(in oklab, textSecondary 55%, bg)` |
| accent, status, scrim | unchanged |

**Notes and decisions:**
- **Line default is under 3:1 on base in Mono and Paper.** That's fine for card borders and dividers (decorative), but a text field's boundary must reach 3:1 (WCAG 1.4.11). So **text fields and checkboxes use `border-strong`**; cards keep `border`.
- **Warning** is for icons and fills only. Paper's warning is 4.3:1, so warning *text* uses primary ink next to a warning icon.
- **`prefers-contrast: more`:** secondary ink becomes primary, line default becomes line strong, line subtle becomes line default. Muted stays decorative.
- **Success is ink** in the four fixed themes, so ARRIVED reads by word and the settle step, not by green.
- `tokens.test.ts` checks every theme × scheme × contrast: primary and secondary ≥ 4.5:1 on all four surfaces; on-inverse, on-accent and on-danger ≥ 4.5:1; danger ≥ 4.5:1 on base and raised; focus, line strong and accent ≥ 3:1 on base; and the Signature theme at all 12 hues.

## 5. Shape

| Token | Value |
|---|---|
| Corner radius | **0, everywhere.** No `--pd-radius-*` variables. A global rule sets `border-radius: 0` on every element and pseudo-element in the app; components never set one |
| Border widths | 1 px for cards, fields, overlays and list rules; 1.5 px for packages on the board; 2 px for the chip, the focus outline and the locker; 3 px for the "own" left rule and the focus ring on board seats |
| Line angles | 0°, 45°, 90° only (traces, buses, icons drawn for the board) |
| Line caps and joins | `butt` caps, `miter` joins on every SVG stroke |
| Shadows, glows, gradients, blur | None. `box-shadow` only as an inset hairline trick where a second border is needed (the via pad) |

## 6. Type

**Faces.** Both bundled with `@fontsource-variable` (Latin subsets, `woff2`), SIL Open Font License; never fetched from another site.

| Variable | Face | For |
|---|---|---|
| `--pd-font-ui` | `"Google Sans Flex Variable", system-ui, sans-serif` | Reading text: paste text, card bodies, dialog bodies, field input |
| `--pd-font-label` | `"Space Grotesk Variable", system-ui, sans-serif` | Headings, labels, buttons, numbers, state words, list overlines and values, the whole drawing |
| `--pd-font-code` | `ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", monospace` | Code blocks, inline code, one-time codes. Space Grotesk is not monospace, so code never uses the label face |

**Numbers:** `font-variant-numeric: tabular-nums` on anything that changes while you look at it (percentages, counts, sizes in progress, timers, the kept-post count).

**Scale** (size/line in px at default text size; written in `rem` so it follows the OS text size):

| Role | Size / line | Weight | Tracking | Face |
|---|---|---|---|---|
| `largeTitle` | 36 / 40 | 750 | −0.5 px | label |
| `title` | 24 / 30 | 650 | −0.2 px | label |
| `headline` | 17 / 22 | 600 | 0 | label |
| `body` | 16 / 24 | 400 | 0 | ui |
| `callout` | 15 / 22 | 400 | 0 | ui |
| `subhead` | 14 / 20 | 600 | 0 | label |
| `footnote` | 13 / 18 | 400 | 0 | ui |
| `caption` | 12 / 16 | 500 | 0 | label |
| `code` | 14 / 21 | 400 | 0 | code |

- **State words and overlines:** label face, uppercase, caption size, `letter-spacing: 0.06em`.
- **Inside the drawing** sizes are fixed px scaled with the board, not type roles: silkscreen 9 px (0.06em, muted), package name 11.5 px bold (10.5 dense), package state 10 px (0.04em), chip "YOU" 15 px weight 800 (0.1em; 13 dense). The event board scales from one base size: 11 px, 9.5 px in the strip, `clamp(12px, 3% of height, 30px)` on the projector.
- Editable fields are at least 16 px (iOS Safari zooms smaller fields on focus).

## 7. Space and size

| Token | CSS | Value |
|---|---|---|
| Grid | `--pd-space` | 4 px. Common steps 4, 8, 12, 16, 20, 24, 32, 48 |
| Hit target | `--pd-size-target` | 44 px with a coarse pointer, 32 px with a fine pointer. Board seats, the via, the sheet handle, rail tiles: 44 px always |
| Control height | `--pd-size-control` | 44 px coarse, 36 px fine |
| Top bar | `--pd-size-bar` | 56 px (plus the top safe area) |
| Screen margin | `--pd-size-margin` | 16 px |

## 8. Icons

Lucide (ISC), bundled per icon as SVG components, **2 px stroke, square caps, miter joins**, 16/18/20/22 px. The prototype's set is `src/prototype/parts/icons.ts`. File-type icons from `src/utils/fileIcon.ts` are redrawn in the same style. Icons on the board (device kinds, the lock on the via, the paste marker) are 10–12 px.

## 9. Motion

| Token | CSS | Value | For |
|---|---|---|---|
| short | `--pd-motion-short` | 180 ms | State changes on one control, crossfades of a label or number |
| medium | `--pd-motion-medium` | 320 ms | Something enters (menu, toast, dialog, list item) |
| long | `--pd-motion-long` | 520 ms | Sheet stops, the board tucking into the rail |
| step | `--pd-motion-step` | 70 ms | One step of a stepped animation on the board |
| easeStandard | `--pd-motion-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Moves within the screen |
| easeEnter | `--pd-motion-ease-enter` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Entrances |
| easeExit | `--pd-motion-ease-exit` | `cubic-bezier(0.3, 0, 0.8, 0.15)` | Exits |

No springs and no overshoot. The drawing uses `steps()` timing, never a curve. When and how: [13-motion](13-motion.md).

## 10. Using them

- The app writes `cssVariables(tokens(...))` onto its root and rewrites them when the theme, scheme, contrast, pointer or hue changes.
- Tailwind maps its colour names to the variables (`bg-surface` → `var(--pd-color-surface)`, `border-strong` → `var(--pd-color-border-strong)`…), replacing today's `bg-app-bg`, `bg-base-color`. Tailwind's `rounded-*` and `shadow-*` utilities are disabled in the config.
- Theme switches are instant; no crossfade of the whole page.

## 11. Collapsing `tokens.ts`

`src/design/tokens.ts` still has the five skins (`ios`, `android`, `mac`, `windows`, `signature`). The app uses **only the Signature base plus the terminal themes**. Collapse it to:

```ts
export const THEMES = ["mono", "phosphor", "amber", "paper", "hue"] as const;
export type ThemeId = (typeof THEMES)[number];

export interface ColorSet {
  bg: string; surface: string; surfaceOverlay: string; surfaceSunken: string;
  surfaceInverse: string; onInverse: string;
  borderSubtle: string; border: string; borderStrong: string;
  text: string; textSecondary: string; textMuted: string;
  accent: string; onAccent: string; focus: string;
  success: string; warning: string; danger: string; onDanger: string;
  scrim: string;
}

export interface Tokens {
  theme: ThemeId;
  scheme: "light" | "dark";
  colors: ColorSet;
  font: { ui: string; label: string; code: string };
  type: Record<TypeRole, TypeStyle>;      // the scale in §6
  space: 4;
  size: { target: number; control: number; bar: number; margin: number };
  motion: { short: number; medium: number; long: number; step: number;
            easeStandard: string; easeEnter: string; easeExit: string };
}

export interface TokenOptions {
  theme?: ThemeId;            // default "mono"
  scheme?: "light" | "dark";  // ignored by fixed-scheme themes
  hue?: number;               // for "hue"
  contrastMore?: boolean;
  pointer?: "fine" | "coarse";
}

export function tokens(options?: TokenOptions): Tokens;
export function cssVariables(tokens: Tokens): Record<string, string>;
```

| Remove | Replace with |
|---|---|
| `SKINS`, `SkinName`, `skin` field, `skinTokens()` | `THEMES`, `ThemeId`, `tokens()` |
| `IOS`, `ANDROID`, `MAC`, `WINDOWS` palettes and their `STATIC` entries | The four fixed themes from `terminal.ts` (`MONO_DARK`, `MONO_LIGHT`, `PHOSPHOR`, `AMBER`, `PAPER`) |
| `signatureColors()` used directly | Kept, but only through the `fromColors()` mapping in §4 |
| `ColorSet.surfaceRaised` (`--pd-color-surface-raised`) | `surfaceOverlay` (`--pd-color-surface-overlay`) |
| `ColorSet.accentText` | `text` (links are underlined primary ink) |
| `hierarchyVars()` in `terminal.ts` | Part of `ColorSet`: `surfaceInverse`, `onInverse`, `borderSubtle`, `borderStrong`, `textMuted` |
| `font.display`, `font.mono` | `font.label`, `font.code` (the prototype maps both `display` and `mono` to Space Grotesk; code then overrides to monospace in `hierarchy.css`) |
| `radius` and `--pd-radius-*` | Nothing; global `border-radius: 0` |
| `motion.spring`, `--pd-motion-spring-*` | Nothing; add `motion.step` |
| `COARSE_SIZE` only for desktop skins | Pointer-based sizes for everyone (§7) |
| `tokens.test.ts` loops over skins | Loops over themes × schemes × contrast, plus 12 hues for `hue` (§4) |

The resulting CSS variables:

```
--pd-color-bg              --pd-color-surface          --pd-color-surface-overlay
--pd-color-surface-sunken  --pd-color-surface-inverse  --pd-color-on-inverse
--pd-color-border-subtle   --pd-color-border           --pd-color-border-strong
--pd-color-text            --pd-color-text-secondary   --pd-color-text-muted
--pd-color-accent          --pd-color-on-accent        --pd-color-focus
--pd-color-success         --pd-color-warning          --pd-color-danger
--pd-color-on-danger       --pd-color-scrim
--pd-font-ui  --pd-font-label  --pd-font-code
--pd-type-<role>-size|line|weight|tracking   (largeTitle … code, kebab-case)
--pd-space  --pd-size-target  --pd-size-control  --pd-size-bar  --pd-size-margin
--pd-motion-short  --pd-motion-medium  --pd-motion-long  --pd-motion-step
--pd-motion-ease-standard  --pd-motion-ease-enter  --pd-motion-ease-exit
```
