# Design tokens

**Status:** Phase 1 draft, December 2026.
**Source of truth:** `src/design/tokens.ts`. This doc explains it; when they disagree, the code wins and this doc gets fixed.

## 1. Tiers

| Tier | What | Where |
|---|---|---|
| **Primitive** | Raw values: hex colours, font stacks, the 4 px grid, platform curves and springs | Constants in `tokens.ts` (`IOS`, `ANDROID`, `MAC`, `WINDOWS`, `signatureColors()`, `STATIC`) |
| **Semantic** | Roles components use: `bg`, `surface`, `text`, `accent`, `danger`, `type.body`, `radius.card`, `size.target`, `motion.spring`… | The `SkinTokens` type. Every skin fills every role; TypeScript enforces it |
| **Skin** | The values one skin gives the roles, for a scheme (light/dark), contrast (normal/more), pointer (fine/coarse) and, for Signature, a hue | `skinTokens(skin, options)` |

Components never use primitives or check the skin name. They use semantic roles as CSS custom properties (`--pd-color-surface`, `--pd-type-body-size`, `--pd-radius-card`…) from `cssVariables(tokens)`, plus the behaviour flags in [11-adaptation §2](11-adaptation.md#2-behaviour-flags).

**Decision:** tokens are a typed TypeScript module, not DTCG JSON built with Style Dictionary as first planned. It's one less dependency, TypeScript checks that every skin fills every role, the contrast test runs on the real values, and Signature colours are computed from the hue at runtime (which static JSON can't do). If a design tool needs DTCG later, it can be generated from this module.

## 2. Using them

- An inline script in `index.html` sets `data-skin`, `data-scheme` and the Signature hue on `<html>` before first paint (no flash of the wrong skin). The app then writes `cssVariables(skinTokens(...))` onto `:root` and updates them when the scheme, contrast, pointer or hue changes.
- Tailwind maps its colour and radius names to the variables (`bg-surface` → `var(--pd-color-surface)`), replacing today's `bg-app-bg`, `bg-base-color`… The old names go away in the rework.
- Text sizes are written in `rem` derived from the token px, with the root following the OS text size (`-apple-system-body` on iOS, `<meta name="text-scale" content="scale">` elsewhere; [platform reference §1.3](../research/02-platform-reference.md#13-following-the-os-text-size)).

## 3. Colour

Roles (all in `ColorSet`):

| Role | Use | Requirement (tested) |
|---|---|---|
| `bg` | Window/page background | — |
| `surface`, `surfaceRaised`, `surfaceSunken` | Cards and composer; menus and sheets; fields, code blocks, the pairing well | — |
| `text`, `textSecondary` | Body; timestamps, sizes, hints | ≥ 4.5:1 on all four surfaces |
| `accentText`, `danger`, `success` | Links and accent text; errors; "Arrived" | ≥ 4.5:1 on `bg` and `surface` |
| `accent` + `onAccent`, `danger` + `onDanger` | Filled buttons | label ≥ 4.5:1 |
| `focus`, `accent`, `warning` | Focus rings, selected indicators, warning icons | ≥ 3:1 on `bg` (non-text) |
| `border`, `scrim` | Separators; behind overlays | decorative |

`src/design/tokens.test.ts` checks all 63 combinations: 4 native skins × light/dark × normal/more contrast, plus Signature at 12 hues × light/dark × normal/more contrast.

**Decisions made while testing:**
- **Apple's system blue (`#0088FF`) gives white button labels only 3.5:1.** iOS and macOS filled buttons use Apple's own increased-contrast blue, `#1E6EF4` (4.57:1). Tints and links keep a system-like blue that passes on the background.
- **iOS secondary text** is solid `#5E5E63`, not Apple's 60 % `secondaryLabel`, which is about 3:1 on grouped backgrounds.
- **macOS focus ring** is `#0071E3` in light mode (`#0088FF` is 2.98:1 on the window background).
- **Android** uses the Material 3 baseline scheme. A web page can't read Material You colours ([PR §5](../research/02-platform-reference.md#5-colour-and-materials)). When the user picks an accent hue, Phase 2 generates Material tonal roles from it.
- **Signature** keeps today's identity: colours come from the user's hue (default 0, today's pink), generated in OKLCH so lightness is even across hues, then nudged until they pass. Warnings never carry text by colour alone: warning text uses `text` next to a warning icon.

## 4. Type

Nine roles per skin: `largeTitle`, `title`, `headline`, `body`, `callout`, `subhead`, `footnote`, `caption`, `code`.

| Role | iOS | Android | macOS | Windows | Signature |
|---|---|---|---|---|---|
| largeTitle | 34/41 bold | 28/36 | 26/32 bold | 28/36 semibold | 36/40 heavy, display font |
| title | 22/28 semibold | 22/28 | 17/22 semibold | 20/28 semibold | 24/30 display font |
| headline | 17/22 semibold | 16/24 medium | 13/16 bold | 14/20 semibold | 17/22 semibold |
| body | **17/22** | **16/24** | **13/16** | **14/20** | **16/24** |
| footnote / caption | 13/18, 12/16 | 12/16, 11/16 | 10/13, 10/13 | 12/16, 12/16 | 13/18, 12/16 |
| code | 16/21 (Safari zooms into fields under 16 px) | 14/20 | 12/16 | 13/20 | 14/21 |

Size/line in px at default text size. **Any editable field on iOS uses at least 16 px**, or Safari zooms the page when it gets focus. Fonts are always system stacks (SF via `-apple-system`, Roboto, Segoe UI Variable, `ui-monospace`/Cascadia/Roboto Mono). Nothing is fetched.

**Signature display font (proposal):** Bricolage Grotesque, variable, OFL. Bundled as a Latin subset (`woff2`, ~40–60 KB) and used only for `largeTitle`, `title` and the room's four words. Body text stays on the system font for speed and legibility. To confirm in Phase 2 against the bundle budget ([17-accessibility-performance](17-accessibility-performance.md)).

## 5. Space, shape, size

- **Grid:** 4 px everywhere. Common steps: 4, 8, 12, 16, 20, 24, 32, 48.

| | iOS | Android | macOS | Windows | Signature |
|---|---|---|---|---|---|
| Hit target | 44 | 48 | 28 (44 coarse) | 32 (44 coarse) | 44 |
| Control height | 44 | 40 | 28 | 32 | 48 |
| Top bar | 44 | 64 | 52 | 32 (title bar) | 56 |
| Screen margin | 16 | 16 | 20 | 16 | 16 |
| Radius: control / field / card / sheet | 12 / 10 / 18 / 28 | 20 (full) / 4 / 16 / 28 | 6 / 6 / 10 / 12 | 4 / 4 / 8 / 8 | 14 / 12 / 22 / 32 |

Corners follow the platform: iOS keeps inner radii concentric with their container (inner = outer − padding); Android buttons are fully round; Windows stays at 4/8.

**Elevation** (Phase 2 values): iOS and macOS separate layers with material and a hairline, not shadows; Android uses tonal surfaces (`surfaceRaised`) and a small shadow only on menus and FABs; Windows uses its flyout shadow; Signature uses soft coloured shadows tinted with the hue.

## 6. Icons

No icon fonts or sprites from other sites. SF Symbols can't be used outside Apple's platforms (licence), so:

| Skins | Set | Licence | Style |
|---|---|---|---|
| iOS, macOS, Windows | Lucide | ISC | 1.75 px stroke (iOS/mac), 1.5 (Windows) |
| Android | Material Symbols Rounded | Apache 2.0 | weight 400, fill on selected |
| Signature | Lucide | ISC | 2.25 px stroke, rounded caps |

Only the icons used are bundled (imported as SVG components), and the file-type icons from `src/utils/fileIcon.ts` are redrawn in each set.

## 7. Motion

Each skin has `short` / `medium` / `long` durations, three easings (`easeStandard`, `easeEnter`, `easeExit`) and one spring (`stiffness`, `damping`, mass 1).

| | short / medium / long (ms) | Enter easing | Spring k / c |
|---|---|---|---|
| iOS | 200 / 350 / 500 | `cubic-bezier(0, 0, 0.2, 1)` | 158 / 21.4 (SwiftUI `.snappy`) |
| Android | 150 / 300 / 500 | `cubic-bezier(0.05, 0.7, 0.1, 1)` (emphasized decelerate) | 380 / 31.2 (Expressive default spatial) |
| macOS | 150 / 250 / 350 | `cubic-bezier(0, 0, 0.2, 1)` | 158 / 25.1 (`.smooth`) |
| Windows | 83 / 167 / 250 | `cubic-bezier(0, 0, 0, 1)` | 400 / 40 (critically damped) |
| Signature | 180 / 320 / 520 | `cubic-bezier(0.05, 0.7, 0.1, 1)` | 300 / 24.2 (ratio 0.7: a visible, short bounce) |

How and when each is used, and the reduced-motion set, are in [13-motion](13-motion.md).
