# Principles

**Status:** Phase 1, revised 2026-12-04 for the single circuit-board look. Builds on [the framing](../00-framing.md).

These principles decide arguments. When two good ideas conflict, the one that serves the higher principle wins.

## 1. The other screen is the point

Paste Deck exists to put something on *another* device. Every screen answers three questions at a glance:

1. **Who's here?** Which devices are in the room, and can I reach them now?
2. **Where is my thing?** Waiting, sending, sent, arrived, or failed.
3. **What just arrived, and from whom?**

If a design makes any of these harder to see, it's wrong, however good it looks.

*In practice:* the board ([15](15-visualisation.md)) is always on screen in a room, or shrinks to a rail; it never hides in a menu. Delivery state sits on the paste and on the trace. Arrivals name the sender.

## 2. Seconds, not steps

The repeat case (W1) has to beat emailing yourself. Count taps from opening the app to the paste showing on the other screen, and cut them.

*In practice:* paste anywhere, drop anywhere; the composer works out the type. Rejoin the last room in one tap. One main action per arrival (Copy, Open, View, Save). Send to everyone by default.

## 3. Say what's true

The promise: pastes go straight to the other devices, encrypted; if a direct route isn't possible they pass through a relay, still encrypted end to end; nothing is stored. Never "nothing goes through our server". Events are the exception: encrypted, stored, deleted on a timer.

*In practice:*
- SENT means handed over. ARRIVED needs an acknowledgement (#32).
- A direct trace only when `getStats()` says so; otherwise a via labelled RELAY (#36). A relay isn't a failure.
- A step lights only when its share of the bytes is through. Progress never rounds up to done.
- Nothing waits without a word saying what it's waiting for.
- Every failure names who or what failed, in one short line.

## 4. One look, everywhere

Paste Deck has **one look on every platform**: the circuit board, drawn like a terminal. iOS, Android, Mac, Windows and the PWA all get the same type, colours, shapes and drawing. There are no platform skins.

Platform still decides **layout and input**: safe areas, touch target sizes, pointer vs touch, keyboard shortcuts, share sheets, bottom sheets on compact widths and dialogs or side panels on wide ones ([11](11-adaptation.md)). Every workflow has the same steps everywhere.

## 5. A terminal, not a toy

The look is a TUI drawn with care. These are rules, not a mood:

| Rule | In practice |
|---|---|
| **Square** | No rounded corners anywhere: buttons, cards, sheets, avatars, pills, chips, QR frames |
| **Straight** | Lines run at 0°, 45° or 90° only. No curves, arcs or circles in the drawing |
| **Stepped** | Progress is shown in discrete, countable steps (lit segments, 20-cell meters), never a smooth bar or a spinner |
| **Flat** | No shadows, glows, gradients or blur. Hierarchy comes from the surface and line ladders ([12 §3](12-tokens.md#3-ladders)) |
| **Still** | Nothing moves while idle. Motion happens only when something changes, and stops |
| **Inverse for "on"** | Selected and lit things are drawn in inverse video |
| **Black and white first** | The default theme is Mono. Colour themes are opt-in. Status colours (danger, warning) stay in every theme |

## 6. Labels, not explanations

The interface names things and states; it doesn't explain itself. No helper sentences, hints, legends or captions. Use short names and state words: RELAY, SENDING 40%, FAILED, "Live · 0 connected", "Deleted 24 hours after it ends".

Two exceptions: lines that privacy or the law require ("Encrypted · kept until it’s deleted", "Anyone with it can post as you"), and a single sentence behind a tap where a word alone could mislead (RELAY → "No direct route on this network; still end-to-end encrypted."). Rules and examples: [16-content](16-content.md).

## 7. Motion that carries information

Motion shows something changing: a trace lighting step by step as bytes go through, a package blinking when something arrives from it, the locker filling. Decoration that explains nothing is cut, and nothing loops ([13](13-motion.md)).

## 8. Everyone can use it

Accessibility is part of every spec.

*In practice:*
- 44 px targets on touch, 32 px with a fine pointer; seats on the board are always at least 44 px.
- Text follows the OS text size.
- The drawing is `aria-hidden`; a real radiogroup of buttons sits over it with full spoken summaries ([15 §5](15-visualisation.md#5-accessibility)).
- Changes that matter are announced; counts change at most once a second.
- Reduced motion keeps every state and drops the movement.
- WCAG 2.2 AA contrast in every theme, checked by a test.

## 9. Untrusted content stays inert

Everything another device sends is data, never code or a request.

*In practice:* received pastes always go through `readIncomingPaste`; links open only through `linkUrl`; images only via `<img>` and a blob URL; formatted text is an allow-listed node tree; code views reveal hidden bidirectional characters; fonts, icons and highlighting are bundled.

## 10. Fast on a cheap phone

60 fps and INP under 200 ms on a budget Android phone.

*In practice:* animate only `transform`, `opacity` and SVG stroke colour on the drawing; stepped animations instead of continuous ones; no `requestAnimationFrame` loops while idle; virtualise long lists; lazy-load highlighting and previews.

---

## Non-goals

- Imitating iOS, Android, macOS or Windows visuals.
- Server storage for rooms, or accounts.
- Link previews or anything else that contacts a third-party site.
- Decoration that doesn't explain something.
- Different features per platform, except where the platform makes it impossible (no share target on iOS); then only the entry point differs.

## Voice

Short, specific, calm.

| Do | Don't |
|---|---|
| ARRIVED | "Success!" |
| FAILED · "Pixel 8 left" | "Error: transfer failed" |
| RELAY (tap: "No direct route on this network; still end-to-end encrypted.") | "Fallback TURN mode" |
| "Too big · 100 MB per file" | "File exceeds maximum allowed size" |
| "Nothing yet" | "What you send and receive shows up here, newest first." |
| Device names and real numbers | Jargon (WebRTC, peer, socket, ICE) |
