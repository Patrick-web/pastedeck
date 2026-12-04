# Platform reference: iOS, Android, macOS, Windows

**Status:** Phase 0 research, December 2026.
**Purpose:** the numbers and hard limits the native-looking skins have to meet, taken from primary sources. Read it alongside [00-framing.md](../00-framing.md).

**How to read it:**
- Every number has a source key in brackets, such as [HIG-type]. The keys are listed in [§10](#10-sources).
- **(U)** means *unverified*: it comes from memory or a secondary source, and no primary page confirmed it. Check it before building on it.
- Apple sizes are in pt, Android sizes in dp, Windows sizes in epx. All three equal CSS px at 1×.

**What's current (checked 4 Dec 2026):**

| Item | Version | Source |
|---|---|---|
| Safari (iOS and macOS) | 27.2, released 26 Oct 2026 | [BCD] |
| Chrome and Edge | 158 | [BCD] |
| Apple design language | Still Liquid Glass. The HIG added Liquid Glass guidance on 9 Jun 2025 and was last updated 9 Sep 2026 | [HIG-layout] |
| Material | M3 Expressive. Compose Material3 1.5.0 (stable 18 Nov 2026) made button groups, floating toolbars, wavy progress and Expressive theming stable | [CM3-rel] |
| material-web | Frozen at pre-Expressive token set v0_192. Where it disagrees with Compose, Compose is newer | [MW] |
| Safari 27.0 | Mostly fixes. Nothing that changes the PWA picture below | [S27] |

---

## 1. Type

### 1.1 Fonts reachable from CSS

| Platform | `system-ui` / `-apple-system` gives | Other options | Notes |
|---|---|---|---|
| iOS and macOS | SF Pro, with automatic optical sizes [HIG-type] | `ui-rounded` (SF Pro Rounded), `ui-serif` (New York), `ui-monospace` (SF Mono), all since Safari 13.1 [WK-13.1] | Use `-apple-system, system-ui`. Chrome on macOS also maps `system-ui` to SF. |
| Android | Roboto (U); possibly Google Sans on Pixels (U) | Roboto Flex or Google Sans Flex: only if bundled. Google Sans Flex has been open source (OFL) since 18 Nov 2025 (secondary source) [9to5-gsf] | We make no third-party requests, so any font has to ship with the app. |
| Windows | Segoe UI (U) | **Segoe UI Variable** has to be named explicitly: "In HTML … you will need to specify the Segoe UI Variable font in CSS" [WIN-type] | Stack: `"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui`. The face names are (U). |

### 1.2 Type scales

**iOS Dynamic Type at the default ("Large") size** [HIG-type]

| Style | Size / leading (pt) | Weight |
|---|---|---|
| Large Title | 34/41 | Regular (emphasised: Bold) |
| Title 1 | 28/34 | Regular |
| Title 2 | 22/28 | Regular |
| Title 3 | 20/25 | Regular |
| Headline | 17/22 | Semibold |
| Body | 17/22 | Regular |
| Callout | 16/21 | Regular |
| Subhead | 15/20 | Regular |
| Footnote | 13/18 | Regular |
| Caption 1 | 12/16 | Regular |
| Caption 2 | 11/13 | Regular |

- The default text size is 17 pt and the minimum is 11 pt [HIG-a11y].
- Contrast: 4.5:1 for text up to 17 pt, 3:1 at 18 pt or bold [HIG-a11y].

**macOS** [HIG-type]. "macOS doesn't support Dynamic Type." The default size is 13 pt and the minimum 10 pt [HIG-a11y].

| Style | Size / line height (pt) | Weight |
|---|---|---|
| Large Title | 26/32 | Regular |
| Title 1 | 22/26 | Regular |
| Title 2 | 17/22 | Regular |
| Title 3 | 15/20 | Regular |
| Headline | 13/16 | Bold |
| Body | 13/16 | Regular |
| Callout | 12/15 | Regular |
| Subheadline | 11/14 | Regular |
| Footnote, Caption 1, Caption 2 | 10/13 | Regular / Regular / Medium |

**Material 3** [MW-type]. Size and line height in px. Tracking is in px.

| Role | Large | Medium | Small | Weight |
|---|---|---|---|---|
| Display | 57/64 (−0.25) | 45/52 | 36/44 | 400 |
| Headline | 32/40 | 28/36 | 24/32 | 400 |
| Title | 22/28 | 16/24 (0.15) | 14/20 (0.1) | 400 / 500 / 500 |
| Body | 16/24 (0.5) | 14/20 (0.25) | 12/16 (0.4) | 400 |
| Label | 14/20 (0.1) | 12/16 (0.5) | 11/16 (0.5) | 500 |

**Windows (Fluent)** [WIN-type]

| Style | Size / line height (px) | Weight |
|---|---|---|
| Caption | 12/16 | Regular |
| Body | 14/20 | Regular |
| Body Strong | 14/20 | Semibold |
| Body Large | 18/24 | Regular |
| Subtitle | 20/28 | Semibold |
| Title | 28/36 | Semibold |
| Title Large | 40/52 | Semibold |
| Display | 68/92 | Semibold |

- The minimum is 12 px Regular or 14 px Semibold [WIN-type].
- The weights used are 300, 350, 400, 600 and 700 [WIN-type].

**Base size per platform:** desktop native UIs are much denser than mobile ones. Body text is 13 pt on macOS and 14 px on Windows, against 17 pt on iOS and 14–16 px on Android. A desktop skin that keeps 16 px body text looks like a website.

### 1.3 Following the OS text size

| Platform | What CSS sees | How to opt in |
|---|---|---|
| iOS Safari | It ignores Dynamic Type unless the page opts in [Roselli] | Use `font: -apple-system-body` (also `-headline`, `-subheadline`, `-caption1`, `-caption2`, `-footnote`, `-short-*`, `-tall-body`), which follows Dynamic Type [WK-sysfont]. A common pattern is `html { font: -apple-system-body }` with the rest sized in `rem`/`em`. `-apple-system-title1/2/3` and `-largetitle` are (U). |
| Android Chrome | The default page zoom follows the OS font size (Accessibility Page Zoom), which scales the whole layout, not just text [blink-zoom]. | `<meta name="text-scale" content="scale">` (Chrome 146, 10 Mar 2026) makes the root `font-size` follow the OS and browser text scale, and turns off auto-sizing heuristics [Chr146][MDN-ts]. Don't combine it with `env(preferred-text-scale)`, or text is scaled twice [CHR-ts]. |
| macOS | There is no Dynamic Type. Only browser zoom and the browser font size apply. | With `text-scale`, the browser font setting feeds the root size [MDN-ts]. |
| Windows | Windows "Text size" and Chrome: (U) | Same as macOS. |

**Rule:** size text in `rem`, add the `text-scale` meta, and on iOS set the root from `-apple-system-body`. Test at the largest OS text size.

---

## 2. Layout

| Item | iOS | Android (M3) | macOS | Windows |
|---|---|---|---|---|
| Minimum hit target | 44×44 pt default, 28×28 minimum [HIG-a11y] | 48×48 dp [AND-a11y] | 28×28 pt default, 20×20 minimum [HIG-a11y] | 40×40 epx (7.5 mm) [WIN-target] |
| Spacing | ~12 pt padding around bezeled controls, ~24 pt around unbezeled ones [HIG-a11y] | 4 dp grid (U) | Same as iOS [HIG-a11y] | 4 epx grid. 8 between buttons, 12 between content areas, 16 from surface edge to text [WIN-spacing][WIN-bp] |
| Screen margins | 16 pt compact, 20 pt regular (U) | 16 dp compact, 24 dp medium and up (U) | 20 pt (U) | 16 [WIN-spacing] |
| Top bar | Nav bar 44 pt; 96 pt with a large title (U) | Small 64 dp; medium flexible 112 (136 with subtitle); large flexible 120 (152) [CX-appbar] | Unified toolbar about 52 pt (U) | Title bar 32 px; 48 with search or an account picture [WIN-titlebar] |
| Bottom navigation | Tab bar "floats above content" (Liquid Glass) and can shrink on scroll [HIG-tabbar]. Classic height 49 pt (U) | Expressive nav bar 64 dp ("tall" 80); before Expressive 80 dp with a 64×32 indicator [CX-navbar][MW-navbar] | n/a: sidebar, which floats in Liquid Glass [HIG-sidebar] | n/a: NavigationView (left pane) |
| Rail / sidebar | iPad sidebar | Rail 96 dp collapsed (narrow 80), 220–360 dp expanded [CX-rail] | Sidebar sizes follow a system setting [HIG-sidebar] | Compact NavigationView item min height 32 [WX-compact] |
| Buttons | Hit area of at least 44×44 [HIG-buttons] | Expressive heights: XS 32, **S 40 (default)**, M 56, L 96, XL 136 [CX-button] | Control heights mini/small/regular/large ≈ 16/19/22/28 pt (U) | ~32 px standard (derived from padding 11,5,11,6 plus a 20 px line) [WX-button]; 24 compact [WX-compact] |
| FAB | n/a | Small 40, baseline 56, medium 80, large 96 [CX-fab] | n/a | n/a |
| Corner radii | Concentric with their container; no fixed number published [HIG-toolbar] | Shape scale: 0, 4, 8, 12, 16, **20**, 28, **32**, **48**, full (bold = Expressive) [CX-shape] | Larger window radius in Tahoe, concentric (U) | 4 for controls; 8 for windows, flyouts and dialogs; 0 when maximised [WIN-geom] |
| Sheets and dialogs | n/a (see §3) | Bottom sheet: top corners 28, handle 32×4, max width 640, peek 56. Dialog: corners 28, width 280–560 [CX-sheet][CX-dialog] | Sheets are modal cards that dim the parent window [HIG-sheets] | ContentDialog 320–548 wide, 184–756 tall, padding 24, corners 8 [WX-dialog] |
| Breakpoints | Size classes: compact or regular per axis. "Determine layout based on size classes, not device type." [HIG-layout] The point thresholds per device aren't published (U) | Width: compact <600, medium 600–839, expanded 840–1199, large 1200–1599, XL ≥1600. Height: <480, 480–899, ≥900 [AND-wsc] | Window-driven | Small ≤640, medium 641–1007, large ≥1008 [WIN-bp] |

**Suggested shared breakpoints** (derived): `600px` (compact to medium; also roughly iOS compact to regular) and `840px` (two panes). Desktop skins should key off `(pointer: fine)`, not width.

---

## 3. Components and patterns

| Pattern | iOS | Android (M3) | macOS | Windows | What to do on the web |
|---|---|---|---|---|---|
| **Back** | Edge swipe and a back button in the nav bar. How the swipe behaves in a standalone web app is (U) | System back gesture. **Predictive back** is on by default for apps targeting API 36 on Android 16 [AND-16], and was opt-in on 15 [AND-pb]. A standalone PWA: back walks history, then leaves the app (U); the in-page preview is (U) | Esc closes sheets and alerts, Cmd-. cancels [HIG-alerts] | Esc, Alt+←, back button (U) | Every overlay (sheet, viewer, dialog) pushes a history entry, so system back and swipe close it. Esc closes the top layer on desktop. |
| **Modal sheet** | Detents: large is automatic; adding medium lets it rest at both. A grabber cycles the detents. Swipe down to dismiss, and confirm through an action sheet if there are unsaved changes. Cancel on the leading edge, Done on the trailing edge [HIG-sheets] | Modal bottom sheet, handle 32×4, corners 28, max width 640 [CX-sheet] | Sheet attached to the window | ContentDialog | Use `<dialog>` with drag-to-dismiss on touch and Esc on desktop. On wide screens, centre it as a dialog. |
| **Alert / dialog** | Title, optional message, up to 3 buttons. The default button is trailing; Cancel is never the default [HIG-alerts] | Dialog, corners 28, 8 between buttons [CX-dialog] | Same as iOS; Esc cancels [HIG-alerts] | ContentDialog [WX-dialog] | Only for destructive confirmations (leaving the room, ending an event). |
| **Action choices** | Action sheet for choices about an action the user started. Destructive items at the top, Cancel at the bottom, no scrolling [HIG-actionsheet]. Pull-down menu for 3 or more items [HIG-pulldown] | Menu or bottom sheet | Menu | MenuFlyout (Acrylic) [WIN-acrylic] | Per-paste actions: a menu (anchor positioning) on desktop and Android; an action sheet or pull-down on iOS. |
| **Context menu** | Touch and hold or secondary click. Hide unavailable items, about 3 groups at most, destructive items last [HIG-ctx] | Long-press | Right-click | Right-click, Shift+F10, long-press (U) | `contextmenu` event plus a long-press timer. Set `-webkit-touch-callout: none` only on our own targets, not on images the user may want to save. |
| **Toast / snackbar** | **None.** Show status in the interface; alerts are for critical information [HIG-feedback] | Snackbar: 4 s short, 10 s long or indefinite; corners 4; 48 dp (68 two-line); max width 600; slides in 250 ms [C3-snack][MDC-snack] | None (U) | InfoBar inside the app (U) | "Sent", "Arrived on…": a snackbar on Android. On iOS and macOS, inline status on the paste itself (a delivery chip), not a floating toast. |
| **Segmented vs tabs** | Segmented control: about 5 segments on iPhone, 5–7 when wide, equal widths, don't mix text and icons [HIG-seg] | Connected button group (Expressive), inner corners 8 [CX-cbg]; or tabs | Segmented control | SelectorBar or Pivot (U) | The composer type fallback (text, code, image, file): a segmented control on iOS and macOS, a connected button group on Android. |
| **FAB** | Not an iOS pattern | Baseline 56 / medium 80 [CX-fab] | No | No | Only in the Android skin. |
| **Share out** | Share button opens an activity view; don't duplicate system actions [HIG-share] | Sharesheet through `navigator.share` (U) | Share menu | Windows share | `navigator.share({files})` where `canShare` allows it (§7). |
| **Progress** | Prefer determinate; switch to it once the duration is known [HIG-progress] | Linear or circular; Expressive wavy variants are stable [CM3-rel] | Same as iOS | ProgressBar or ProgressRing | Determinate per transfer (bytes); an indeterminate ring while connecting. |
| **Pull to refresh** | The HIG page couldn't be fetched (U) | Pull-to-refresh LoadingIndicator, still experimental [CM3-rel] | n/a | n/a | **Don't add it.** There's nothing to refresh in a live room, and it fights the browser's own gesture. Set `overscroll-behavior-y: contain` on the list. |
| **Swipe actions** | Common in lists (HIG page not fetched, U) | Swipe to dismiss | Trackpad swipe (U) | n/a | Optional "swipe to remove from list". Don't conflict with the edge-swipe zones (§9). |
| **Empty state** | ContentUnavailableView (U) | (U) | (U) | (U) | The empty room *is* the pairing screen: a QR code and the four words. |
| **Haptics** | System patterns (notification, impact, selection), used consistently and optional [HIG-haptics] | Vibration | Force Touch trackpads only (U) | n/a | See §6. |

---

## 4. Motion

### 4.1 Easing curves (CSS-ready)

**Material 3** [MW-motion]

| Token | Value |
|---|---|
| standard | `cubic-bezier(0.2, 0, 0, 1)` |
| standard-decelerate | `cubic-bezier(0, 0, 0, 1)` |
| standard-accelerate | `cubic-bezier(0.3, 0, 1, 1)` |
| emphasized | The spec curve is two segments and can't be written as one cubic-bezier. material-web falls back to `cubic-bezier(0.2, 0, 0, 1)`. Use `linear()` to approximate it. |
| emphasized-decelerate | `cubic-bezier(0.05, 0.7, 0.1, 1)` |
| emphasized-accelerate | `cubic-bezier(0.3, 0, 0.8, 0.15)` |
| legacy | `cubic-bezier(0.4, 0, 0.2, 1)` |

Durations (ms) [MW-motion]:

| Group | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| short | 50 | 100 | 150 | 200 |
| medium | 250 | 300 | 350 | 400 |
| long | 450 | 500 | 550 | 600 |
| extra-long | 700 | 800 | 900 | 1000 |

**Windows**

| Source | Values |
|---|---|
| WinUI [WIN-motion] | 83 / 167 / 250 ms. Fast out, slow in `cubic-bezier(0, 0, 0, 1)` for entering; slow out, fast in `cubic-bezier(1, 0, 1, 1)` for exiting |
| Fluent 2 web [FL-curves][FL-dur] | Durations 50–500 ms. decelerateMax `(0.1, 0.9, 0.2, 1)`, decelerateMid `(0, 0, 0, 1)`, accelerateMid `(1, 0, 1, 1)`, easyEase `(0.33, 0, 0.67, 1)`, easyEaseMax `(0.8, 0, 0.2, 1)` |

### 4.2 Springs

**Apple (SwiftUI)**

| API | Values | Source |
|---|---|---|
| `Animation.default` | Spring, response 0.55, damping fraction 1.0 (iOS 17+) | [SUI-default] |
| `.spring(duration:bounce:)` | Defaults: duration 0.5, bounce 0 | [SUI-spring] |
| `.smooth` / `.snappy` / `.bouncy` | Duration 0.5; bounce 0 / 0.15 / 0.3 | [SUI-presets] |
| Conversion to physics (mass 1) | stiffness = (2π / duration)². Damping = (1 − bounce) · 4π / duration for bounce ≥ 0 | [WWDC23-springs] |

The WWDC code listing appears to have lost parentheses; this is the consistent form, since critical damping is 4π / duration. Example: `.snappy` comes to stiffness ≈ 158, damping ≈ 21.4.

The sheet presentation spring and the UIKit default duration (about 0.25–0.35 s) are (U).

**M3 Expressive motion schemes** [CX-motion]. Values are damping ratio / stiffness.

| Scheme | Fast | Default | Slow |
|---|---|---|---|
| Standard, spatial | 0.9 / 1400 | 0.9 / 700 | 0.9 / 300 |
| Expressive, spatial | 0.6 / 800 | 0.8 / 380 | 0.8 / 200 |
| Effects, both schemes (colour, opacity) | 1.0 / 3800 | 1.0 / 1600 | 1.0 / 800 |

**Springs in CSS:** there is no native spring. Pre-compute the spring into a CSS `linear()` easing (Baseline in all current engines; Safari version (U)) with a fixed duration, or run it in JS with the Web Animations API (WAAPI) for interruptible, gesture-driven motion such as sheet drags. Damping ratios of 0.9–1.0 barely overshoot, so on those paths a cubic-bezier is close enough.

### 4.3 Standard transitions

| Transition | iOS | Android | Desktop |
|---|---|---|---|
| Push (drill in) | Horizontal slide, previous screen parallaxes | Shared axis X, or slide plus fade (M3 pattern; numbers (U)) | Mostly none: content swaps in place |
| Modal present | Sheet slides up with a spring; parent recedes (Liquid Glass) | Bottom sheet slides up; scrim fades | Fade and scale, or a sheet from the toolbar (macOS) |
| Element to detail (paste card to viewer) | Zoom transition | Container transform (M3 pattern; numbers (U)) | Fade, or a short zoom |
| Fit for the web | View Transitions API (same-document) covers push and container transform with `view-transition-name`. Safari 18+ supports it; Safari 27 fixed several bugs [S27]. |

### 4.4 Reduced motion

- **Apple:** tighten springs, track gestures directly, swap x/y/z movement for fades, and avoid animating blur and depth [HIG-a11y].
- **Everywhere:** honour `prefers-reduced-motion: reduce`, supported in all engines [BCD]. Replace slides and zooms with fades of ≤150 ms. Keep progress feedback.

---

## 5. Colour and materials

| Item | iOS / macOS | Android | Windows | What CSS can match |
|---|---|---|---|---|
| Accent | System blue `#0088FF` light, `rgb(0,145,255)` dark; increased-contrast versions `rgb(30,110,244)` / `rgb(92,184,255)` [HIG-color] | Material You: dynamic colour from the wallpaper | The user's Windows accent | `AccentColor` / `AccentColorText`. Chrome reflects the real OS accent **only inside installed web apps** on the initial profile: Chrome 149 per [BCD], 150 per [Chr150]. The page can't read it in a tab. **Safari returns fixed values** (blue/black) [BCD]. **Chrome Android returns nothing**: Android support is only "planned", so **a web page can't get Material You colours** [blink-accent]. `accent-color: auto` follows the OS in installed apps from M147 (desktop only) [blink-accent]. |
| Other system colours | Red `rgb(255,56,60)`, green `rgb(52,199,89)`, orange `rgb(255,141,40)`, gray6 `rgb(242,242,247)` / `rgb(28,28,30)`, with dark and increased-contrast variants [HIG-color] | Tonal palette roles (U: spec site not readable) | Fluent tokens | Hard-code per skin. Use `prefers-contrast: more` (all engines) to pick the increased-contrast set [BCD]. |
| Dark mode | Yes | Yes | Yes | `prefers-color-scheme` plus `color-scheme: light dark` on `:root`. The app currently toggles `.darkOn`; it should default to the system setting. |
| Materials | **Liquid Glass is for the navigation and control layer only, never content.** Use it sparingly. The regular variant for most things; the clear variant only over rich media, with a 35% dim if the content is bright [HIG-materials]. Content materials: ultraThin, thin, regular, thick [HIG-materials] | Mostly opaque tonal surfaces | Mica: opaque, samples the wallpaper, used as the app base and title bar, solid when inactive. Acrylic: blur, tint and noise, for flyouts and menus; solid in Battery Saver [WIN-mica][WIN-acrylic] | `backdrop-filter: blur() saturate()` (unprefixed since Safari 18 [WK-18]) approximates the Apple materials and Acrylic. Liquid Glass refraction and specular edges can't be done convincingly in CSS. Approximate with blur, a 1 px inner highlight and a tint, and don't pretend. Mica can't be done: the page can't see the wallpaper. Use a flat tinted surface. |
| Reduce transparency | Setting exists | n/a | Setting exists | `prefers-reduced-transparency` works in Chrome 118+ only; **Safari doesn't support it** [BCD]. Keep blurred surfaces legible even without the blur. |
| Browser chrome tint | **Safari 26+ ignores `theme-color` in the browser** [BCD][WK-301756]. It tints the toolbars from the `body` background, or from a fixed or sticky element near an edge [WK-301756]. Installed web apps still use theme-color [BCD] | `theme-color` is used, and ignored in native dark mode unless the app is installed [BCD] | Title bar colour of installed apps [BCD] | Set the `body` background to match the top bar, give fixed bars an opaque background, and provide `theme-color` with `media="(prefers-color-scheme: dark)"` variants. |

---

## 6. Feedback

| Item | iOS | Android | macOS | Windows |
|---|---|---|---|---|
| Haptics from the web | **`navigator.vibrate`: not supported, still true in Safari 27.2** [BCD]. A known workaround: toggling an `<input type="checkbox" switch>` fires the system haptic (switch since Safari 17.4 [WK-switch], haptic since Safari 18 [SAF18]). Triggering it from script is a hack WebKit may close; bug 285120 asks for user activation [WK-285120] (U) | `navigator.vibrate` works, needs sticky user activation [MDN-vib][BCD] | None | `vibrate` exists in Chromium but there's usually no motor |
| Recommendation | No haptics on iOS by default. If added, use the switch trick behind feature detection, only for "arrived", and expect it to break. | Short `vibrate(10–20)` on arrival and confirmation, opt-out in settings. | — | — |
| Sound | None by default (U) | | | |
| Focus ring | Keyboard focus on iPad uses a ring or highlight in the accent colour; a ring for text fields [HIG-focus] | 3 px ring, 2 px outward offset, secondary colour [MW-focus] | Same as iOS (accent ring) [HIG-focus] | 2 px outer stroke and 1 px inner, 1 px gap from the control [WIN-focus] |
| State layers | Highlight or dim on press | hover 0.08, focus 0.10, pressed 0.10, dragged 0.16, disabled 0.38 [CX-state] | Pressed or highlighted | Hover and pressed fill changes |
| Hover vs touch | iPad pointer: highlight, lift or hover effects [HIG-pointer] | Some Samsung devices wrongly match `(hover: hover)` [BCD] | Hover is fine | Hover is fine |

Rules:
- Use `:focus-visible` for rings, styled per skin.
- Never rely on hover alone, which is a problem in the current app (framing §5). Gate hover styles with `@media (hover: hover) and (pointer: fine)`.

---

## 7. PWA capabilities

Columns: **iOS** = iOS and iPadOS home-screen web app (Safari 27.2). **Android** = Chrome Android 158. **Desktop Chromium** = Chrome and Edge 158 on macOS and Windows. **macOS Safari** = Add to Dock web app. All from [BCD] unless another source is given.

| Capability | iOS | Android | Desktop Chromium | macOS Safari |
|---|---|---|---|---|
| **Install** | Share > Add to Home Screen. **Since iOS 26 every site added opens as a web app by default, with "zero requirements for installability"** [WK-26]. No `beforeinstallprompt` | `beforeinstallprompt` once install criteria are met: manifest name, 192 and 512 icons, `start_url`, `display`, and some engagement. No service worker needed [webdev-install] | Same event; install icon in the address bar [webdev-install] | File > Add to Dock (17+), works for any site [WK-17]. No prompt event |
| `standalone` | Yes | Yes | Yes | Yes |
| `fullscreen`, `minimal-ui` | No | Yes | Yes | No |
| `display_override` | No | Yes | Yes | No |
| `window-controls-overlay` | n/a | No | **Yes (105+)**: put our own UI in the title bar | No |
| `env(safe-area-inset-*)` | Yes; needs `viewport-fit=cover` | Yes | Yes (usually 0) | Yes |
| Status bar / title bar colour | `theme-color` in installed apps only [BCD]. `apple-mobile-web-app-status-bar-style` behaviour in iOS 26+ is (U) | `theme-color` | `theme-color` for the title bar | `theme-color` for web apps (26+) |
| **Web Share (send)**, incl. files | Yes (`canShare` 14+) | Yes | Windows and ChromeOS since 89, **macOS since 128**; Edge full since 93. Linux (U) [BCD] | Yes |
| **Web Share Target (receive)** | **No** | **Yes, installed only.** Files need POST + `multipart/form-data` handled in a service worker [CHR-wst] | Chrome desktop 89+ per BCD; Edge on Windows, installed only [EDGE-share]. macOS (U) | **No** |
| File Handling (`file_handlers`) | No | No | Yes (102+) | No |
| Badging (`setAppBadge`) | 16.4+, home-screen apps, needs notification permission [WK-push] | **No** | Windows and macOS 81+ | 17+ (Sonoma) |
| Push | 16.4+, **home-screen apps only**, permission asked from a gesture [WK-push]. Declarative Web Push 18.4+ [WK-18.4] | Yes | Yes | 16+ |
| **Background: WebSocket and WebRTC** | **Suspended when the app is backgrounded or the screen locks.** Sockets drop; bug 308073 (iOS 26.3, also in standalone): a new WebSocket can hang in CONNECTING after resume until reload [WK-308073]. What happens to the data channel is (U), but expect it to be dead | Hidden pages **freeze after about 1 minute** (Chrome 139+, rolling out) [blink-freeze]. Pages using WebRTC aren't discarded [CHR-lifecycle]. Whether a data channel prevents freezing is (U) | Intensive timer throttling skipped while an `RTCDataChannel` is open; WebSocket alone gets no exemption [CHR-throttle] | (U). Treat like iOS when the window is hidden |
| Page Lifecycle `freeze`/`resume` | No (use `visibilitychange`, `pageshow`) | Yes | Yes | No |
| **Clipboard write** | Inside a gesture. text/plain, text/html, text/uri-list, image/png. `ClipboardItem` can take a Promise, so it can be resolved after async work [WK-clip] | Gesture or permission; one `ClipboardItem` [BCD] | Same as Android | Same as iOS |
| **Clipboard read** | `read`/`readText` inside a gesture show a system **"Paste" callout** the user has to tap; skipped if the content came from the same origin [WK-clip]. Safari 27 made the paste-access request async [S27] | Needs the `clipboard-read` permission prompt [BCD] | Same as Android | "Paste" menu item [WK-clip] |
| Paste and drop of files | `paste` event `clipboardData.files` | `paste` files | Drop and paste | Drop and paste |
| **Camera for QR** (`getUserMedia`) | Works in standalone (since about iOS 13.4) [WK-185448]; permission was lost on hash changes and between launches (bug 215884, status (U)) [WK-215884] | Yes | Yes | Yes |
| **BarcodeDetector** | **Behind a flag** | Yes (83+) | **macOS and ChromeOS only, not Windows or Linux** | Behind a flag |
| Screen Wake Lock | **18.4+** in home-screen apps; broken there in 16.4–18.3 [BCD][WK-18.4] | Yes | Yes | 16.4+ |
| `navigator.vibrate` | **No** | Yes | Yes (no motor) | No |
| File picker | `<input type=file>` offers Photo Library, Take Photo or Choose File (U); `capture` supported | `<input type=file>`. `accept="image/*"` may open the Android Photo Picker without a camera option (community reports, U) | `showOpenFilePicker` / `showSaveFilePicker` (86+) | `<input>` only. File System Access pickers: No. Safari 26 added a WritableStream for files [WK-26] |
| Saving received files | `<a download>` on a blob URL in standalone mode (U). Fall back to `navigator.share({files})` → "Save to Files/Photos" | `<a download>` | `showSaveFilePicker` or `<a download>` | `<a download>` |
| Storage quota | Up to 60% of disk per origin for browser apps; home-screen apps likewise [WK-storage] | (U) | (U) | Same as iOS [WK-storage] |
| Eviction | Safari: 7-day cap on script-writable storage. Home-screen apps keep their own day counter and are effectively exempt [WK-itp] | `persist()` | `persist()` | Same as iOS |
| **Separate storage per install** | The home-screen app's storage is separate from Safari's (implied by [WK-itp]; (U) as stated) | Shared with Chrome (U) | Shared with the browser profile (U) | Dock app copies cookies only at install, not localStorage or IndexedDB [WK-17] |

### Consequences for Paste Deck

1. **iOS can't receive a share** (no share target). W3 on iOS has to be "open the app, then pick". Put the picker one tap from the composer.
2. **iOS kills the connection in the background.** On `visibilitychange` → visible:
   - tear down and rejoin the room, and rebuild the mesh;
   - say "Reconnecting…" plainly;
   - keep a reload fallback for bug 308073.

   Show plainly that a transfer can't continue while the screen is locked, and fail it with a clear W9 message. The Wake Lock (iOS 18.4+) can keep the screen on during a transfer.
3. **Android freezes hidden pages after about 1 minute**, so rejoin there too.
4. **QR scanning needs a bundled decoder** (JS or WASM, for example zxing-wasm). `BarcodeDetector` is missing on iOS, Safari, Windows and Linux. Use it only as a fast path.
5. **The remembered room (§9 Q1) won't carry from the Safari tab to the installed app.** The rejoin link (the `#fragment`) is the bridge. "Add to Home Screen" should happen while in the room, or the installed app shows the pairing screen.
6. **Clipboard read on iOS needs a tap on the system "Paste" callout,** so a "Paste from clipboard" button costs two taps there. Prefer the native `paste` event, which needs no prompt.

---

## 8. Platform detection

Detect **capabilities and input**, not brands, except to choose the default skin.

| Signal | Reliable for | Pitfalls |
|---|---|---|
| `navigator.userAgentData.platform` / `.mobile` | Android, Windows, macOS, ChromeOS in Chromium 90+ [BCD] | **Not in Safari or Firefox** [BCD] |
| `Sec-CH-UA-Platform` client hint | Same, server side | Chromium only; irrelevant here, since the Worker serves static files |
| User-Agent string | iPhone, Android | **iPadOS sends the macOS UA** [WK-13]. Firefox and Chrome on iOS are WebKit with other UA tokens |
| iPad detection | `/Macintosh/.test(ua) && navigator.maxTouchPoints > 1` (U) | A heuristic; touchscreen Macs would break it |
| `navigator.standalone` | iOS home-screen launch | Non-standard, iOS only; not in BCD (U) |
| `@media (display-mode: standalone)` | Installed app, everywhere [BCD] | `window-controls-overlay` mode is distinct on desktop Chromium |
| `(pointer: coarse/fine)`, `(hover: hover/none)`, `any-pointer` | Touch vs mouse layout | Hybrids (iPad with a trackpad, Windows touch laptops) change at runtime; some Samsung devices wrongly report `hover: hover` [BCD]. Listen for changes. |
| `@supports (font: -apple-system-body)` | Apple WebKit | Also true on macOS Safari |
| `@supports (-webkit-touch-callout: none)` | iOS and iPadOS WebKit [BCD] | Feature, not brand |
| `prefers-reduced-motion`, `prefers-color-scheme`, `prefers-contrast` | All engines [BCD] | — |
| `prefers-reduced-transparency` | Chromium 118+ | Not in Safari [BCD] |

**Suggested default-skin rule:**

| Order | Condition | Skin |
|---|---|---|
| 1 | `-webkit-touch-callout` supported, or (Mac UA and `maxTouchPoints > 1`) | iOS |
| 2 | `userAgentData.platform === "Android"`, or the UA contains Android | Android |
| 3 | Mac UA or `userAgentData.platform === "macOS"` | macOS |
| 4 | Anything else | Windows / generic desktop |

Layout density then follows `pointer`, not the skin, so an iPad with a trackpad still works. Always let the user override in settings.

---

## 9. The uncanny valley

| Imitation | What goes wrong | Recommendation |
|---|---|---|
| **Custom edge-swipe back on iOS** | Safari (and standalone apps (U)) own the left edge for history back. A JS swipe-back competes with it, the page slides twice, and the gesture feels laggy. | Don't build a JS edge-swipe. Push a history entry per overlay, so the system gesture does the work. |
| **Scroll physics** | JS-driven scrolling or scroll-jacking never matches native momentum and rubber-banding. | Native scrolling only. Use `overscroll-behavior: contain` on inner scrollers (partial in Safari: no effect without overflow [BCD]). Never disable body rubber-banding with `touchmove` `preventDefault`. |
| **Fake status bars, home indicators, notches** | They're wrong on every other device and duplicate the real chrome. | Never draw them. Use `env(safe-area-inset-*)` with `viewport-fit=cover`. |
| **Liquid Glass in CSS** | Blur without refraction looks like 2015 iOS 7, and heavy `backdrop-filter` drops frames on budget Android (the framing doc's 60 fps target). | Glass only on bars and floating controls (HIG rule), a light blur, and a solid fallback under `prefers-reduced-transparency` and on low-end devices. |
| **Springs as CSS easing** | Overshoot that can't be interrupted feels rubbery when a gesture reverses mid-animation. | WAAPI for anything the user drags (sheets); CSS `linear()` springs only for fire-and-forget motion. |
| **Sheets** | Missing detents, a grabber that does nothing, no velocity-based dismiss, background scroll bleeding through. | Drag-to-dismiss with a velocity threshold. Lock body scroll with `overscroll-behavior` on the sheet. On desktop, a centred dialog instead. |
| **Long-press menus** | They fight the iOS text-selection and image callouts, and fire during scrolling. | A timer around 500 ms (U) cancelled by movement; `-webkit-touch-callout: none` and `user-select: none` only on the press target. |
| **Pull-to-refresh** | It duplicates or conflicts with the browser's own, and there's nothing to refresh. | Leave it out. |
| **Toasts on iOS and macOS** | They're an Android idiom; on Apple platforms they read as "web app". | Inline status (§3). |
| **Fonts** | A web font that "looks like SF", or Roboto on iOS, gives it away instantly. | System stacks per skin (§1.1). Bundle Roboto Flex or Google Sans Flex only for the Android skin. |
| **Hover affordances on touch** | Actions that only appear on hover are invisible on touch (current app). | Always-visible primary actions; hover only adds emphasis. |
| **Tap highlight and delays** | Grey flash on tap, double-tap zoom on buttons. | `-webkit-tap-highlight-color: transparent` plus our own pressed state; `touch-action: manipulation`. |
| **Desktop density** | Mobile-sized controls and 16 px text in a Mac or Windows window. | Desktop skins use 13 pt (macOS) or 14 px (Windows) body text and 28 / 32 px controls (§1, §2). |
| **Window chrome on desktop** | An app header under the OS title bar wastes 32–52 px. | Use `window-controls-overlay` on desktop Chromium to put the room name and peers in the title bar. Fall back to standalone. |

---

## 10. Sources

**Apple** (HIG = `https://developer.apple.com/design/human-interface-guidelines/`)

| Key | URL |
|---|---|
| HIG-type | HIG + `typography` |
| HIG-a11y | HIG + `accessibility` |
| HIG-layout | HIG + `layout` |
| HIG-tabbar | HIG + `tab-bars` |
| HIG-toolbar | HIG + `toolbars` |
| HIG-sidebar | HIG + `sidebars` |
| HIG-buttons | HIG + `buttons` |
| HIG-sheets | HIG + `sheets` |
| HIG-alerts | HIG + `alerts` |
| HIG-actionsheet | HIG + `action-sheets` |
| HIG-pulldown | HIG + `pull-down-buttons` |
| HIG-ctx | HIG + `context-menus` |
| HIG-seg | HIG + `segmented-controls` |
| HIG-progress | HIG + `progress-indicators` |
| HIG-share | HIG + `activity-views` |
| HIG-feedback | HIG + `feedback` |
| HIG-haptics | HIG + `playing-haptics` |
| HIG-focus | HIG + `focus-and-selection` |
| HIG-pointer | HIG + `pointing-devices` |
| HIG-color | HIG + `color` |
| HIG-materials | HIG + `materials` |
| SUI-default | https://developer.apple.com/documentation/swiftui/animation/default |
| SUI-spring | https://developer.apple.com/documentation/swiftui/animation/spring(duration:bounce:blendduration:) |
| SUI-presets | https://developer.apple.com/documentation/swiftui/animation/snappy(duration:extrabounce:) (and `smooth`, `bouncy`) |
| WWDC23-springs | https://developer.apple.com/videos/play/wwdc2023/10158/ |
| SAF18 | https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes |
| S27 | https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes |

**WebKit**

| Key | URL |
|---|---|
| WK-sysfont | https://webkit.org/blog/3709/using-the-system-font-in-web-content/ |
| WK-13.1 | https://webkit.org/blog/10247/new-webkit-features-in-safari-13-1/ |
| WK-13 | https://webkit.org/blog/9674/new-webkit-features-in-safari-13/ |
| WK-17 | https://webkit.org/blog/14445/webkit-features-in-safari-17-0/ |
| WK-18 | https://webkit.org/blog/15865/webkit-features-in-safari-18-0/ |
| WK-18.4 | https://webkit.org/blog/16574/webkit-features-in-safari-18-4/ |
| WK-26 | https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |
| WK-push | https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ |
| WK-storage | https://webkit.org/blog/14403/updates-to-storage-policy/ |
| WK-itp | https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/ |
| WK-clip | https://webkit.org/blog/10855/async-clipboard-api/ |
| WK-switch | https://webkit.org/blog/15054/an-html-switch-control/ |
| WK-301756 | https://bugs.webkit.org/show_bug.cgi?id=301756 (theme-color and toolbar tint; WebKit engineer comment, 7 Nov 2025) |
| WK-308073 | https://bugs.webkit.org/show_bug.cgi?id=308073 |
| WK-185448 | https://bugs.webkit.org/show_bug.cgi?id=185448 |
| WK-215884 | https://bugs.webkit.org/show_bug.cgi?id=215884 |
| WK-285120 | https://bugs.webkit.org/show_bug.cgi?id=285120 |

**Google / Android / Chrome** (CX = `https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/`; C3 = the same path without `tokens/`; MW = `https://github.com/material-components/material-web/blob/main/tokens/versions/v0_192/`)

| Key | URL |
|---|---|
| MW | https://github.com/material-components/material-web/tree/main/tokens |
| MW-type | MW + `_md-sys-typescale.scss` |
| MW-motion | MW + `_md-sys-motion.scss` |
| MW-navbar | MW + `_md-comp-navigation-bar.scss` |
| MW-focus | https://github.com/material-components/material-web/blob/main/tokens/_md-comp-focus-ring.scss |
| CX-shape | CX + `ShapeTokens.kt` |
| CX-appbar | CX + `AppBarSmallTokens.kt`, `AppBarMediumFlexibleTokens.kt`, `AppBarLargeFlexibleTokens.kt` |
| CX-navbar | CX + `NavigationBarTokens.kt` |
| CX-rail | CX + `NavigationRailCollapsedTokens.kt`, `NavigationRailExpandedTokens.kt` |
| CX-fab | CX + `Fab*Tokens.kt` |
| CX-button | CX + `ButtonXSmallTokens.kt` … `ButtonXLargeTokens.kt` |
| CX-cbg | CX + `ConnectedButtonGroupSmallTokens.kt` |
| CX-sheet | CX + `SheetBottomTokens.kt`; C3 + `SheetDefaults.kt` |
| CX-dialog | CX + `DialogTokens.kt`; C3 + `AlertDialog.kt` |
| CX-motion | CX + `StandardMotionTokens.kt`, `ExpressiveMotionTokens.kt` |
| CX-state | CX + `StateLayerTokens.kt` |
| C3-snack | C3 + `SnackbarHost.kt`, `Snackbar.kt` |
| MDC-snack | https://github.com/material-components/material-components-android/blob/master/lib/java/com/google/android/material/snackbar/BaseTransientBottomBar.java |
| CM3-rel | https://developer.android.com/jetpack/androidx/releases/compose-material3 |
| AND-a11y | https://developer.android.com/guide/topics/ui/accessibility/apps |
| AND-wsc | https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes |
| AND-pb | https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture |
| AND-16 | https://developer.android.com/about/versions/16/behavior-changes-16 |
| 9to5-gsf | https://9to5google.com/2025/11/18/google-sans-flex-font-available/ (secondary) |
| blink-zoom | https://groups.google.com/a/chromium.org/g/blink-dev/c/rTNCw0lHmZk |
| blink-accent | https://groups.google.com/a/chromium.org/g/blink-dev/c/uSDN66x2nHc |
| blink-freeze | https://groups.google.com/a/chromium.org/g/blink-dev/c/NXZ_aTNzR2w |
| Chr146 | https://developer.chrome.com/release-notes/146 |
| Chr150 | https://developer.chrome.com/release-notes/150 |
| CHR-ts | https://developer.chrome.com/docs/modern-web-guidance/guides/accessibility/respect-os-text-scale |
| CHR-wst | https://developer.chrome.com/docs/capabilities/web-apis/web-share-target |
| CHR-lifecycle | https://developer.chrome.com/docs/web-platform/page-lifecycle-api |
| CHR-throttle | https://developer.chrome.com/blog/timer-throttling-in-chrome-88 |
| webdev-install | https://web.dev/articles/install-criteria |

**Microsoft** (WX = `https://github.com/microsoft/microsoft-ui-xaml/blob/main/controls/dev/`; FL = `https://github.com/microsoft/fluentui/blob/master/packages/tokens/src/global/`)

| Key | URL |
|---|---|
| WIN-type | https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography |
| WIN-bp | https://learn.microsoft.com/en-us/windows/apps/design/layout/screen-sizes-and-breakpoints-for-responsive-design |
| WIN-target | https://learn.microsoft.com/en-us/windows/apps/develop/input/guidelines-for-targeting |
| WIN-spacing | https://learn.microsoft.com/en-us/windows/apps/design/basics/content-basics |
| WIN-geom | https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/geometry |
| WIN-titlebar | https://learn.microsoft.com/en-us/windows/apps/design/basics/titlebar-design |
| WIN-motion | https://learn.microsoft.com/en-us/windows/apps/design/motion/timing-and-easing |
| WIN-mica | https://learn.microsoft.com/en-us/windows/apps/design/style/mica |
| WIN-acrylic | https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic |
| WIN-focus | https://learn.microsoft.com/en-us/windows/apps/design/input/guidelines-for-visualfeedback |
| WX-button | WX + `CommonStyles/Button_themeresources.xaml` |
| WX-dialog | WX + `CommonStyles/ContentDialog_themeresources.xaml` |
| WX-compact | WX + `dll/DensityStyles/Compact.xaml` |
| FL-curves | FL + `curves.ts` |
| FL-dur | FL + `durations.ts` |
| EDGE-share | https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/share |

**Cross-browser**

| Key | URL |
|---|---|
| BCD | MDN browser-compat-data v8.1.12 (3 Dec 2026), https://github.com/mdn/browser-compat-data. It feeds the compatibility tables on developer.mozilla.org; keys queried directly. |
| MDN-ts | https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/text-scale |
| MDN-vib | https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate |
| Roselli | https://adrianroselli.com/2026/02/honoring-mobile-os-text-size.html (secondary) |
