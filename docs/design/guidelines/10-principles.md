# Principles

**Status:** Phase 1 draft, December 2026. Builds on [the framing](../00-framing.md) and [the research](../research/README.md).

These principles decide arguments. When two good ideas conflict, the one that serves the higher principle wins. They hold for every skin, including Signature.

## 1. The other screen is the point

Paste Deck exists to put something on *another* device. Every screen answers three questions without the user having to look for the answers:

1. **Who's here?** Which devices are in the room, and can I reach them right now?
2. **Where is my thing?** Queued, sending, arrived on which devices, or failed and why.
3. **What just arrived, and from whom?**

If a design makes any of these harder to see, it is wrong, however good it looks.

*In practice:* presence is always visible in the room (never hidden in a menu). Delivery state sits on the paste itself. Arrivals name the sender.

## 2. Seconds, not steps

The repeat case (W1) has to beat emailing yourself. Count taps from opening the app to the paste visible on the other screen and design to reduce them.

*In practice:*
- Paste anywhere, drop anywhere. The composer works out the type; tabs are a fallback.
- Rejoin the last room in one tap (framing §9, Q1).
- One main action per arrival: Copy, Open, View or Save.
- Defaults that are right most of the time: send to everyone; code is detected as code.

## 3. Say what's true

The app's promise is the one in [framing §1](../00-framing.md#1-problem-statement): "Pastes go straight to the other devices, encrypted. If a direct connection isn't possible, they pass through a relay, still encrypted end to end; the relay can't read them. Nothing is stored." Never "nothing goes through our server". Events are the exception: encrypted, stored, deleted on a timer. The UI must never claim more than the code knows.

*In practice:*
- "Sent" only means handed over. "Arrived" needs an acknowledgement (#32).
- "Direct" only when `getStats()` says so; "Relayed" otherwise (#36). A relay isn't a failure; say it neutrally.
- Never show a spinner without a reason or a limit. Anything that waits says what it's waiting for and what happens next (the top complaint about AirDrop, [analogues](../research/03-analogues.md)).
- Every failure names who or what failed, why in plain words, and what the user can do (W9).

## 4. Native in behaviour, honest in looks

The default skins feel at home on iOS, Android and desktop because they **behave** like the platform: navigation and back, sheets, menus, density, type, focus, feedback timing. They **look** close to the platform, but we don't fake what the web can't do well (glass refraction, wallpaper colours, haptics on iOS, system edge swipes). A good honest approximation beats a bad imitation ([platform reference §9](../research/02-platform-reference.md#9-the-uncanny-valley)).

*In practice:* system fonts, system back, platform hit targets and density, platform motion curves, no fake status bars, no JS scroll physics.

## 5. One product, several skins

Skins change *appearance and platform idiom*, never *what the app can do or how a workflow goes*. Every workflow has the same steps in every skin; only the controls that carry them differ (a segmented control on iOS, a button group on Android).

*In practice:* one component contract per component, with skin differences expressed as tokens and a small set of behaviour flags ([adaptation](11-adaptation.md)). No forked components per skin.

## 6. Delight that carries information

Motion and visuals explain something: where a paste went, who joined, how far a transfer is, that a connection is direct. Decoration that explains nothing is cut, especially anything that loops forever.

*In practice:* animations start from the thing that caused them (the avatar that joined, the card that was sent). Idle screens are still. Ambient motion stops when it has nothing to say (PairDrop's ripples stop when the first device appears).

## 7. Everyone can use it

Accessibility is part of the spec of every component, not a later pass.

*In practice:*
- Platform minimum hit targets (44 pt iOS, 48 dp Android, 28–40 px desktop).
- Text follows the OS text size (`-apple-system-body`, `text-scale` meta).
- Every state change that matters is announced (arrivals, delivery, failures).
- Reduced motion swaps movement for fades; nothing important is conveyed only by motion or colour.
- WCAG 2.2 AA contrast in every skin and mode, checked by a test (`src/design/tokens.test.ts`).

## 8. Untrusted content stays inert

Everything another device sends is data, never code or a request. Previews are built so that a hostile paste can't run, load or mislead.

*In practice:*
- Received pastes always go through `readIncomingPaste`; links open only through `linkUrl`.
- Images render only through `<img>` with a blob URL, including SVG.
- Formatted text renders an allow-listed node tree, never peer HTML.
- Code views reveal hidden bidirectional characters.
- No third-party requests for fonts, icons, highlighting or previews.

## 9. Fast on a cheap phone

The design has to hit 60 fps and an INP under 200 ms on a budget Android phone, not just on a MacBook.

*In practice:* animate only `transform` and `opacity`; blur only on bars, with a solid fallback; virtualise long lists and long text; lazy-load highlighting and previews.

---

## Non-goals

- Pixel-perfect copies of iOS or Android components.
- Features that need a server to store room content, or accounts.
- Link previews or anything else that contacts a third-party site.
- Ambient decoration that doesn't explain something (principle 6).
- Different features per platform, except where the platform makes it impossible (no share target on iOS) and then only the *entry point* differs.

## Voice

Plain, short, specific. Write like a calm person standing next to the user.

| Do | Don't |
|---|---|
| "Arrived on MacBook" | "Success!" |
| "Pixel 8 left before the file finished. Send again?" | "Error: transfer failed" |
| "Connected through a relay. Still private: it's encrypted end to end." | "Fallback TURN mode" |
| "Too big: 100 MB per file" | "File exceeds maximum allowed size" |
| Device names and real numbers | Jargon (WebRTC, peer, socket, ICE) |

The full message catalogue is in [16-content](16-content.md).
