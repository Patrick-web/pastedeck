# Phase 1 guidelines

How the reworked Paste Deck looks, behaves and reads. They build on [the framing](../00-framing.md) and [the research](../research/README.md).

**Direction (locked 2026-12-04):** one look everywhere, the **circuit board** drawn like a terminal: square, straight lines at 0°/45°/90°, progress in lit steps, nothing moving while idle, black and white by default with opt-in themes, labels instead of explanations. Platform changes layout and input only. The prototype that led here (`src/prototype/`) was deleted on 2026-12-04; paths to it in these docs refer to commit `394d64c`. The working reference is now the app itself: `src/screens/` and `src/ui/`.

| Doc | What it decides |
|---|---|
| [10 Principles](10-principles.md) | The ten rules that settle arguments, including the terminal rules; non-goals; voice |
| [11 Adapting to the device](11-adaptation.md) | One look; what still adapts: compact/expanded layouts at 840 px, sheets vs dialogs, touch vs pointer, safe areas, shortcuts, share |
| [12 Tokens](12-tokens.md) | Themes and their surface/line/ink ladders with exact values, fonts, type scale, space, motion; the target token set for `src/design/tokens.ts` |
| [13 Motion](13-motion.md) | Stepped motion on the board, every animated moment, the timeline sheet, reduced motion |
| [Components](components/README.md) | One spec per component: anatomy, states, behaviour, platform differences, motion, accessibility, checks; includes the [list](components/list.md) |
| [15 Visualisation](15-visualisation.md) | The circuit board: the room board (chip, packages, traces, via) and the event board (host, locker, LEDs) |
| [16 Content](16-content.md) | Labels, not explanations: rules, before/after examples and the message catalogue |
| [17 Accessibility and performance](17-accessibility-performance.md) | Rules, budgets and how they're measured |

## Decision log

Newest last. Each entry says what was decided and why, so later changes can argue with the reason, not the outcome.

| Date | Decision | Why | Where |
|---|---|---|---|
| 2026-12-04 | Remember the last room on the device and offer **Rejoin**; don't rejoin automatically | Fast repeat use without surprising anyone; the server still forgets empty rooms | framing §9 Q1 |
| 2026-12-04 | Own devices, two people and events get **equal** design weight | User decision | framing §9 Q2 |
| 2026-12-04 | Send to **everyone by default**, with the option to pick one device | Keeps the common case one step; covers "just for you" | framing §9 Q3 |
| 2026-12-04 | ~~**Native skins by default**; Signature is a setting~~ Superseded the same day: one look | User decision | framing §9 Q6 |
| 2026-12-04 | The sender can **format text**; receivers render an allow-listed subset | User decision; safety (principle 8) | framing §9 Q7 |
| 2026-12-04 | ~~Five skins: `ios`, `android`, `mac`, `windows`, `signature`. `mac` and `windows` share one desktop layout and behaviour set~~ Superseded | Desktop platforms differ mostly in tokens, not workflow | 11 §1 |
| 2026-12-04 | ~~Skins differ only through **tokens and a fixed set of behaviour flags**; components never check the skin name~~ Superseded | One component per job; no forks (principle 5) | 11 §2 |
| 2026-12-04 | ~~**Density follows the pointer**, not the skin~~ Superseded | iPads with trackpads, touch laptops | 11 §1 |
| 2026-12-04 | Rooms: the expanded timeline column is **oldest first, pinned to the end** next to the composer; the compact timeline sheet is **newest first**; event attendee feeds are **newest first** | The column reads like a conversation; the sheet's handle sits next to the latest; attendees want the latest | 11 §3 |
| 2026-12-04 | The **empty room is the pairing view**: your chip above a J1 · EMPTY socket holding the pairing card | Nothing to show until another device joins; pairing is the next step | 15 §3.7 |
| 2026-12-04 | ~~No toasts on iOS and macOS: **inline status**. Snackbars on Android~~ Superseded | Platform idiom (PR §3, §9) | 11 §2 |
| 2026-12-04 | No haptics on iOS; short vibration on Android, opt-out | iOS Safari has no `navigator.vibrate` (PR §6) | 11 §2 |
| 2026-12-04 | Tokens are a **typed TS module**, not DTCG JSON + Style Dictionary | Type-checked completeness, contrast tested on real values, Signature colours computed from the hue | 12 §1 |
| 2026-12-04 | ~~iOS/macOS filled buttons use **`#1E6EF4`**, not system blue `#0088FF`~~ Superseded | System blue gives white labels 3.5:1; AA needs 4.5 | 12 §3 |
| 2026-12-04 | ~~**System fonts only**, except an optional bundled display font for Signature~~ Superseded | No third-party requests; a fake SF gives the game away (PR §9) | 12 §4 |
| 2026-12-04 | One label, **"Plain text"**, for code in an unknown language | Same word in composer, timeline and previews | 16 |
| 2026-12-04 | **One look on every platform: the circuit board** (Orbit concept, circuit drawing). Platform skins, Table, Lanes and the other drawings dropped | User decision | 10 §4, 15 §7 |
| 2026-12-04 | **Terminal rules**: no rounded corners anywhere, lines at 0°/45°/90°, stepped progress, no shadows/glows/gradients, nothing moving while idle | User decision | 10 §5, 12 §5, 13 |
| 2026-12-04 | **Mono (black and white) by default**; Phosphor, Amber, Paper and Signature colour are opt-in; status colours in every theme | User decision | 12 §2 |
| 2026-12-04 | Every theme fills the same **surface / line / ink ladders**; regions separated by strong rules, cards raised, overlays with strong lines, own posts by a heavy left rule, selected and toasts inverse | Hierarchy reads the same in every theme without shadows | 12 §3 |
| 2026-12-04 | Text fields use **border-strong** | Line default is under 3:1 on base in Mono and Paper (WCAG 1.4.11) | 12 §4 |
| 2026-12-04 | Fonts **Google Sans Flex** (reading) and **Space Grotesk** (headings, labels, numbers, state words, drawing), bundled; code in a real monospace | User decision; both SIL OFL | 12 §6 |
| 2026-12-04 | **Labels, not explanations**; one sentence behind a tap at most; only privacy/legal lines stay | User decision | 10 §6, 16 |
| 2026-12-04 | **Layouts by container width**: compact < 840 px, expanded ≥ 840 px | Matches the prototype; no medium class needed with a sheet over the board | 11 §3 |
| 2026-12-04 | Meters are **20 stepped cells**; event uploads light **one step per 8 MB part** | Countable, honest progress | 13 §3, 15 §4.2 |
| 2026-12-04 | **PList / PListItem** for every list: rules only between items | One list component, consistent hierarchy | components/list.md |
| 2026-12-04 | Lucide icons, 2 px stroke, square caps, miter joins | Fits the terminal look | 12 §8 |
| 2026-12-04 | Received files are capped by memory too: **200 MB on phones, 500 MB elsewhere**, oldest dropped first | A count cap alone allows 10 GB of blobs | timeline, 17 §6.6 |
| 2026-12-04 | ~~**Lucide** icons (Apple, Windows, Signature skins), **Material Symbols** (Android)~~ Superseded | SF Symbols' licence doesn't allow use outside Apple platforms | 12 §6 |

## Open questions

Every item marked **(open)** in the Phase 1 documents, deduplicated. Each line names where it's discussed; settle it there and remove it here.

### Product

1. Clicking a package on the board: pick it as recipient only, or also filter the timeline to it? ([15](15-visualisation.md) §8)
3. Send limit per file or in total (#28). ([16](16-content.md), [composer](components/composer.md))
4. Attachments plus text in one send: how they're grouped in the timeline. ([composer](components/composer.md), [timeline](components/timeline.md))
5. Very long text: "Send as file", or chunk large text natively. ([composer](components/composer.md))
6. Keep draft text in `sessionStorage` across a reload. ([composer](components/composer.md))
7. An "Enter sends" setting for chat-style users. ([composer](components/composer.md))
8. "Send only this" in an attachment tile's menu. ([composer](components/composer.md))
9. Dropping a folder: refuse it, or zip it? ([composer](components/composer.md))
10. HEIC: convert on send, and a lazy decoder for receivers that can't show it. ([composer](components/composer.md), [previews](components/previews.md))
11. Markdown tables in formatted text (the one common case the subset loses). ([composer](components/composer.md))
12. Viewer extras after the first version: JSON tree view, in-viewer search, opening one archive entry, PDF page count. ([previews](components/previews.md))
13. Archive listing in the first version, or the icon card only. ([previews](components/previews.md))
14. Show international domain names in Unicode by default for single-script names. ([previews](components/previews.md))
15. Save all: a local ZIP to avoid the multiple-downloads prompt, or one download per file. ([timeline](components/timeline.md))
16. Selection and bulk actions in the timeline. ([timeline](components/timeline.md))
17. A quiet timeline row for joins and leaves. ([presence](components/presence.md))
18. Keyboard shortcuts for picking a recipient (Alt+1…8 collides with macOS Option characters). ([shell](components/shell.md))
19. A short haptic when picking a recipient. ([presence](components/presence.md))
20. Undo after a receiver cancels a file (needs the sender to resume). ([transfer](components/transfer.md))
21. Before #35, what Send again offers for a device that left and came back. ([transfer](components/transfer.md))
22. "Forget everything" while in a room: rejoin with the new identity, or require leaving first. ([settings](components/settings.md))
23. Settings migration: should users with a non-default old hue start on Signature colour instead of Mono? ([settings](components/settings.md))
24. Paste Deck's own "Reduce motion" switch, or follow the OS only. ([13](13-motion.md) §8)
25. Optional event name, encrypted like posts. ([events](components/events.md))
26. A short attendee link for projectors without giving the server the key. ([events](components/events.md))
27. Attendees see the count after the event ends. ([16](16-content.md), [events](components/events.md))
28. "Back to your event" on the start screen while the host link is in history. ([events](components/events.md))
29. The "I've saved it" step for the host link: too heavy? ([events](components/events.md), [16](16-content.md) `event.host.save-link-done`)
30. A first-time hint in the presenter view that P returns to the host view. ([events](components/events.md))
31. One automatic retry after an event `rate-limited` refusal. ([events](components/events.md))

### Engineering

1. Retry limits in `src/room/mesh.ts`; they set `peer.cant-connect` (3 attempts or ~30 s) and `transfer.device.unreachable` (30 s). ([presence](components/presence.md), [transfer](components/transfer.md), [13](13-motion.md) §4 M5, [16](16-content.md))
2. Other transfer thresholds: no acknowledgement after 30 s, stalled after 15 s. ([transfer](components/transfer.md), [16](16-content.md))
3. Reconnect grace for a peer (15 s, #35): in the Worker or in the client. ([presence](components/presence.md))
4. A `kind` field in `join` and `PeerInfo` for device icons (#35). ([presence](components/presence.md))
5. A `rename` signalling message so a new name shows without rejoining (#35). ([presence](components/presence.md), [settings](components/settings.md))
6. Telling a full room (429) from a refused origin (403): the Worker accepts the upgrade and closes with a reason. ([shell](components/shell.md))
7. Move the room's device limit from `worker/roomLogic.ts` to `shared/` so copy can use it. ([16](16-content.md) `room.full`)
8. Decimal sizes (#28): `MAX_SEND_BYTES` and `plans.ts` in round decimal MB. ([16](16-content.md), [events](components/events.md), [composer](components/composer.md))
9. Event errors carry no post id; add one so refusals attach to the right post. ([events](components/events.md))
10. Cancel for event uploads and attendee downloads (#41). ([transfer](components/transfer.md), [events](components/events.md))
11. Risk of losing the host link if the tab crashes in the presenter view. ([events](components/events.md))
12. Formatted-text editor: a minimal structured editor or a textarea with a Preview toggle. ([composer](components/composer.md))
13. Formatted-text parser: `marked`'s lexer or an alternative; measure in Phase 2. ([previews](components/previews.md))
14. Final list of highlighted languages. ([previews](components/previews.md))
15. A JS QR decoder for the scanner fallback within 50 KB gzip. ([17](17-accessibility-performance.md) §6, §9)
16. Sending reads files a chunk at a time (`send.ts`, `build.ts`); check in Phase 2. ([17](17-accessibility-performance.md) §6.6)
17. F6 / Ctrl+F6 region cycling on desktop to reach snackbars and banners. ([17](17-accessibility-performance.md) §2, §9)
18. What Cloudflare logs about IP addresses on this plan. ([settings](components/settings.md))

### Content

1. Uppercase state words (SENDING, RELAY) in languages where uppercase changes meaning or length. ([16](16-content.md))
2. British ("colour") or US spelling in the UI. ([16](16-content.md))
3. Localisation beyond English (keys and ICU plurals keep it possible). ([16](16-content.md))

### Visual

1. Package names at 7–8 devices on a 360 px phone: the 74 px minimum package width with real names. ([15](15-visualisation.md) §8)
2. The OS text size at which the compact board hands over to the rail. ([15](15-visualisation.md) §8)
3. Syntax colouring in Mono and Paper by weight and ink level rather than hue. ([previews](components/previews.md))
4. Real subset sizes of the two bundled fonts against the 60 KB budget each. ([17](17-accessibility-performance.md) §6.2)
5. Presenter view: a D key for a dark set in dim rooms. ([events](components/events.md))

### Testing

1. Which budget Android phone is the reference device. ([17](17-accessibility-performance.md) §6, §9)
2. Timeline sheet projection factor and rubber band, tuned on the test devices. ([13](13-motion.md) §5, §8)
3. Turnstile's non-interactive mode always offers an accessible path (WCAG 3.3.8). ([17](17-accessibility-performance.md) §1, §9)
4. Presenter QR size and the 10× decoding rule on a real projector. ([events](components/events.md))
5. Code-detection thresholds tuned against the fixtures. ([composer](components/composer.md))
6. Whether iOS Smart Punctuation still changes quotes in the code field. ([composer](components/composer.md))
7. Whether an iOS home-screen app added inside a room keeps the `#code` or uses `start_url`. ([pairing](components/pairing.md))
