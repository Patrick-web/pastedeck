# Phase 1 guidelines

How the reworked Paste Deck looks, behaves and reads, on every platform. They build on [the framing](../00-framing.md) and [the research](../research/README.md), and hold whichever visual direction wins.

| Doc | What it decides |
|---|---|
| [10 Principles](10-principles.md) | The nine rules that settle arguments, non-goals, voice |
| [11 Adapting to the device](11-adaptation.md) | Skins and how one is chosen, behaviour flags, layouts per size class, input |
| [12 Tokens](12-tokens.md) | Colour, type, space, shape, icons and motion values per skin (`src/design/tokens.ts`) |
| [13 Motion](13-motion.md) | Every animated moment, per skin, and its reduced-motion version |
| [Components](components/README.md) | One spec per component: anatomy, states, behaviour, skins, motion, accessibility, checks |
| [15 Visualisation](15-visualisation.md) | Showing the room, the people, transfers and privacy; the Signature concept |
| [16 Content](16-content.md) | Voice and the message catalogue for every state |
| [17 Accessibility and performance](17-accessibility-performance.md) | Rules, budgets and how they're measured |

## Decision log

Newest last. Each entry says what was decided and why, so later changes can argue with the reason, not the outcome.

| Date | Decision | Why | Where |
|---|---|---|---|
| 2026-12-04 | Remember the last room on the device and offer **Rejoin**; don't rejoin automatically | Fast repeat use without surprising anyone; the server still forgets empty rooms | framing §9 Q1 |
| 2026-12-04 | Own devices, two people and events get **equal** design weight | User decision | framing §9 Q2 |
| 2026-12-04 | Send to **everyone by default**, with the option to pick one device | Keeps the common case one step; covers "just for you" | framing §9 Q3 |
| 2026-12-04 | **Native skins by default**; Signature is a setting | User decision | framing §9 Q6 |
| 2026-12-04 | The sender can **format text**; receivers render an allow-listed subset | User decision; safety (principle 8) | framing §9 Q7 |
| 2026-12-04 | Five skins: `ios`, `android`, `mac`, `windows`, `signature`. `mac` and `windows` share one desktop layout and behaviour set | Desktop platforms differ mostly in tokens, not workflow | 11 §1 |
| 2026-12-04 | Skins differ only through **tokens and a fixed set of behaviour flags**; components never check the skin name | One component per job; no forks (principle 5) | 11 §2 |
| 2026-12-04 | **Density follows the pointer**, not the skin | iPads with trackpads, touch laptops | 11 §1 |
| 2026-12-04 | Rooms are a **timeline with newest at the bottom** next to the composer; event attendee feeds are **newest first** | Rooms behave like a conversation with yourself; attendees arrive late and want the latest | 11 §3 |
| 2026-12-04 | The **empty room is the pairing view** | Nothing to show until another device joins; pairing is the next step | 11 §3, analogues |
| 2026-12-04 | No toasts on iOS and macOS: **inline status**. Snackbars on Android | Platform idiom (PR §3, §9) | 11 §2 |
| 2026-12-04 | No haptics on iOS; short vibration on Android, opt-out | iOS Safari has no `navigator.vibrate` (PR §6) | 11 §2 |
| 2026-12-04 | Tokens are a **typed TS module**, not DTCG JSON + Style Dictionary | Type-checked completeness, contrast tested on real values, Signature colours computed from the hue | 12 §1 |
| 2026-12-04 | iOS/macOS filled buttons use **`#1E6EF4`**, not system blue `#0088FF` | System blue gives white labels 3.5:1; AA needs 4.5 | 12 §3 |
| 2026-12-04 | **System fonts only**, except an optional bundled display font for Signature | No third-party requests; a fake SF gives the game away (PR §9) | 12 §4 |
| 2026-12-04 | One label, **"Plain text"**, for code in an unknown language | Same word in composer, timeline and previews | 16 |
| 2026-12-04 | Received files are capped by memory too: **200 MB on phones, 500 MB elsewhere**, oldest dropped first | A count cap alone allows 10 GB of blobs | timeline, 17 §6.6 |
| 2026-12-04 | **Lucide** icons (Apple, Windows, Signature skins), **Material Symbols** (Android) | SF Symbols' licence doesn't allow use outside Apple platforms | 12 §6 |

## Open questions

Every item marked **(open)** in the Phase 1 documents, deduplicated. Each line names where it's discussed; settle it there and remove it here.

### Product

1. Tapping a device's pile in Signature: scroll to its latest paste, or filter the timeline to it? ([15](15-visualisation.md) §3, §6)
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
23. Settings migration: use the old hue as the accent in native skins too. ([settings](components/settings.md))
24. Paste Deck's own "Reduce motion" switch, or follow the OS only. ([13](13-motion.md) §8, §10)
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

1. Title case for iOS/macOS alert buttons and macOS menus, or sentence case everywhere. ([16](16-content.md) §1, §3)
2. British ("colour") or US spelling in the UI. ([16](16-content.md))
3. Localisation beyond English (keys and ICU plurals keep it possible). ([16](16-content.md))

### Visual

1. A 360 px Signature sidebar on desktop when the native sidebar is 280 px. ([15](15-visualisation.md))
2. Seat names at 5–7 devices: initials only on compact? ([15](15-visualisation.md))
3. The large-text threshold (150 %) for falling back to the native presence row. ([15](15-visualisation.md))
4. Desktop skins: keep the M4 waiting pulse, or text only. ([13](13-motion.md) §4, §10)
5. Presenter view: a D key for a dark set in dim rooms. ([events](components/events.md))

### Testing

1. Which budget Android phone is the reference device. ([17](17-accessibility-performance.md) §6, §9)
2. Sheet velocity and projection thresholds, tuned on the test devices. ([13](13-motion.md) §5, §10)
3. View Transitions and scroll-driven animation support in Firefox and Safari, and the fallbacks used. ([13](13-motion.md) §3, §10)
4. Turnstile's non-interactive mode always offers an accessible path (WCAG 3.3.8). ([17](17-accessibility-performance.md) §1, §9)
5. Presenter QR size and the 10× decoding rule on a real projector. ([events](components/events.md))
6. Code-detection thresholds tuned against the fixtures. ([composer](components/composer.md))
7. Whether iOS Smart Punctuation still changes quotes in the code field. ([composer](components/composer.md))
8. Whether an iOS home-screen app added inside a room keeps the `#code` or uses `start_url`. ([pairing](components/pairing.md))
