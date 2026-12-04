# Paste Deck UI rework: product framing

**Status:** reviewed (December 2026). Decisions are in [§9](#9-decisions-december-2026); statements marked [A] are still unverified.
**Visual direction (2026-12-04):** one look on every platform, the circuit board drawn like a terminal ([§9 Q6](#9-decisions-december-2026), [guidelines](guidelines/README.md)). Platform changes layout and input only.
**Purpose:** the base the rest of the rework builds on: the research (Phase 0), the guidelines (Phase 1) and the prototypes (Phase 2). Every component, state and visual choice in later docs should trace back to a workflow here.

**How to read it:** statements marked **[F]** are facts taken from the code or `docs/code-review.md`. Statements marked **[A]** are assumptions. They need you to confirm them, watch someone use the app, or measure them before anything is built on them.

---

## 1. Problem statement

> Moving a snippet, link, photo or file between two devices that don't share an account or ecosystem (iPhone and Windows, Android and Mac, my laptop and a colleague's) takes too many steps: emailing yourself, a chat app, a cloud upload. Each of those leaves a copy on someone's server. **Paste Deck should make "get this onto that screen" take seconds, with nothing stored anywhere, on any pair of devices with a browser.**

Secondary problem (event mode):

> A speaker who wants a room full of people to get their slides, links and code has to choose between a shortened link on a slide, a shared drive with accounts and permissions, or emailing everyone afterwards. **Paste Deck events let attendees scan once and receive everything the speaker posts, even if they join late, with the content encrypted and deleted automatically afterwards.**

What makes Paste Deck different, and so what the design has to communicate:
1. **No accounts, no install needed.** **[F]**
2. **It works between any two devices.** **[F]** (WebRTC plus a TURN fallback)
3. **Nothing is stored.** Pastes go straight to the other devices, encrypted. If a direct connection isn't possible, they pass through a relay, still encrypted end to end; the relay can't read them. Nothing is stored. **[F]** Never claim "nothing goes through our server": a relay is a server. Events are the exception: their content is encrypted in the host's browser, stored on the server, and deleted on a timer. **[F]**
4. **It's fast for the repeat case.** **[A]** This isn't true yet; see [§5](#5-where-the-current-app-gets-in-the-way).

## 2. Who it's for (situations, not personas)

Listed in reading order. U1, U2 and U5/U6 get equal design weight (§9, Q2).

| # | Situation | Devices | What they care about | Frequency **[A]** |
|---|---|---|---|---|
| U1 | **Me, between my own devices.** Usually phone ↔ laptop on different ecosystems. | 2, owned by one person | Speed; the repeat case; not having to think | Several times a day for a heavy user |
| U2 | **Two people, side by side.** "Send me that photo / link." | 2, different owners | Joining a stranger's device quickly; knowing it went to the *right* device | Occasional |
| U3 | **Developer pairing / support.** Sharing code, logs, config, a stack trace. | 2–3 laptops, sometimes remote | Code fidelity (whitespace, highlighting, copy exactly); large text | Occasional, in bursts |
| U4 | **Small group in one place.** A meeting or a class sharing a handful of files. | 3–8 **[F: the 8-peer cap]** | Seeing who's in the room; sending to everyone | Rare |
| U5 | **Event host.** A speaker or organiser. | 1 host laptop + projector | Getting the QR code on screen; posting without fumbling in front of an audience; trusting expiry | Rare, but high stakes (public, live) |
| U6 | **Event attendee.** Scans a QR code from the audience. | Their phone, often on poor venue Wi-Fi | Zero friction; finding the thing the speaker just mentioned; downloading later | Once per event |

**Who it's not for** (non-goals, **[A]**): keeping content long term (that's a cloud drive), group chat, real-time collaborative editing, anyone who needs an audit trail, or transfers over many GB.

## 3. Constraints the design must respect

All **[F]**, from CLAUDE.md and the code.

- **Nothing stored for rooms.** Both devices must be online at the same time. There's no inbox, so a paste sent to an empty room goes nowhere (`no-peers`).
- **Rooms vanish when the last device leaves.** There are no saved devices, so every new session starts with pairing.
- **Room codes are four BIP-39 words**, carried in the link's `#fragment`. They're readable aloud and typeable.
- **8 devices per room.** One limit for images and files: `MAX_SEND_BYTES` = 100 MB. At most 4 incoming files at once per device. The received list keeps 100 pastes.
- **Send results** the UI must show: `sent`, `empty`, `not-connected`, `no-peers`, `too-big`, `failed`.
- **The connection can be direct or relayed** (TURN). Devices can be in a connecting state, and the room socket reconnects with backoff.
- **No third-party requests.** Fonts, highlighting grammars, icons and avatars must all be bundled. The one exception is Turnstile when hosting an event.
- **Received content is untrusted.** It always goes through `readIncomingPaste`, and links open only through `linkUrl`. There's no raw HTML from peers; that matters for "styled text" ([§7](#7-implications-for-the-rework)).
- **Event limits come from `shared/plans.ts`** (free: 100 MB per file, 500 MB per event, 200 attendees, 500 posts, deleted 24 h after the event ends, 7 days at most). An event is live, then ended, then expired.
- **The PWA has platform limits** (to check in Phase 0). iOS has no Web Share Target and no `navigator.vibrate`, and Safari suspends WebRTC in background tabs. Android Chrome supports Share Target, file handling and badging.

## 4. Workflows

W1–W3, W7 and W8 get equal design weight (§9, Q2).

Each workflow lists its **trigger**, the **ideal steps**, how often it happens, and what failure costs. "Ideal" means what the rework should aim for, not what the app does today.

### W1: Repeat send between my own devices (U1)
- **Trigger:** "I have it on my phone and need it on my laptop" (or the reverse).
- **Ideal:**
  1. Open Paste Deck on both devices (an installed PWA on the phone, a pinned tab on the laptop).
  2. They're already together, or one tap away.
  3. Paste, share or drop the content.
  4. It appears on the other device.
  5. Copy or save it with one action.
- **Target:** under 10 s from opening the app. **[A]**
- **Failure cost:** low per attempt, but high overall: if it's slower than emailing yourself, people stop using it.
- **Resolved:** "rooms vanish when empty" **[F]** works against "already together". Each device remembers its last room and offers Rejoin (§9, Q1).

### W2: First-time pairing of two devices (U1, U2)
- **Trigger:** first use, or any time after a room has emptied.
- **Ideal:**
  1. Device A opens the app and gets a room.
  2. Device B joins by **scanning a QR code shown on A**, or by typing the four words if it has no camera or is a desktop.
  3. Both see each other appear, as a device name plus avatar.
  4. They're ready to send.
- **Target:** under 20 s, with no help needed. **[A]**
- **Failure cost:** high. This is the first impression, and if it fails people don't try the product again.
- **Today:** rooms have no QR code (only events do) **[F]**. "Copy link" copies to the device that already has the room, which doesn't help the other device. **[F]**

### W3: Send a photo or file from my phone (U1, U2)
- **Trigger:** the user is in Photos or Files, or the content is already in the app.
- **Ideal (Android):** Share sheet → Paste Deck → pick a device (or everyone) → done.
- **Ideal (iOS, which has no share target):** open Paste Deck → pick the photo, with the system picker one tap from the composer → send.
- **Feedback:** transfer progress, then a confirmation such as "Arrived on MacBook".
- **Failure cost:** medium. Large files fail late, so warn about the size limit before sending, not after.

### W4: Share code or logs accurately (U3)
- **Trigger:** "Look at this function" or "here's the stack trace."
- **Ideal:**
  1. Paste anywhere in the app (desktop ⌘V / Ctrl+V with no field focused).
  2. The app detects code and suggests the code type, with an editable language.
  3. Send.
  4. The receiver sees it highlighted, with exact whitespace, line numbers and wrap on/off.
  5. One action copies the text *exactly as sent*.
- **Failure cost:** medium. Mangled whitespace or "smart" quotes make it useless.

### W5: Receive and act on a paste (all)
- **Trigger:** something arrives, possibly while the user is looking elsewhere.
- **Ideal:**
  1. The arrival is noticeable but not disruptive, and says who sent it.
  2. The next step is obvious per type: text → copy; link → open, via `linkUrl`; image → view or save; file → preview if possible, then save; code → copy.
  3. A full-size preview is available for each type.
- **Failure cost:** medium. If people don't notice something arrived, they think the send failed.

### W6: Small group, send to everyone or one device (U4)
- **Trigger:** "I'll put it in the room", or "just for you."
- **Ideal:** see everyone in the room and their connection state (direct, relayed, connecting). Send to everyone by default, or pick one device (§9, Q3). See who received it.
- **Failure cost:** low to medium.

### W7: Host an event (U5)
- **Trigger:** preparing for or giving a talk.
- **Ideal:**
  1. Host an event (Turnstile).
  2. A presentation-friendly QR code and short link, sized for a projector.
  3. Post text, links, code and files during the talk with minimal UI on the projected screen.
  4. See how many attendees are live.
  5. End the event (starts the 24 h clock) or delete it now.
- **Failure cost:** high. It's public, live, and embarrassing when it goes wrong. The host must never project their *host* link. **[F]** (The current UI warns about this.)

### W8: Attend an event (U6)
- **Trigger:** scanning a QR code on a slide.
- **Ideal:**
  1. Scan.
  2. See everything posted so far, newest first, with clear labels.
  3. New posts arrive live.
  4. Download files, which are decrypted locally.
  5. Come back later and still find everything until it expires, with the expiry shown plainly.
- **Failure cost:** medium. Poor venue Wi-Fi is the norm.

### W9: Recover from failure (all)
- **Covers:** peer not connected yet, a connection that dropped during a transfer, `too-big`, `no-peers`, a relay-only network, the room socket reconnecting, an expired event, a full event or room.
- **Ideal:** each case says what happened in plain words, what the app is doing about it, and what the user can do. Nothing fails silently.

## 5. Where the current app gets in the way

All **[F]**, observed in `main` at `41d2f61`.

- **Pairing:** rooms have no QR code, and "Copy link" is on the device that already has the room. The only way to join from a phone is to type four words.
- **Repeat use:** rooms vanish when empty, and there's no "last room" or remembered device, so every session starts with pairing.
- **Sending on mobile:** the composer is behind a floating button and opens as an overlay with four tabs. There's no paste-anywhere, drag-and-drop or share target.
- **Receiving:** pastes appear as cards in a grid. Text and code are cut at 200 characters, and there's no indication of who sent what. Highlighting uses highlight.js with automatic detection.
- **Feedback:** send results are shown, but there's no "arrived on device X" confirmation and no per-peer delivery state.
- **Visual system:** a single pink theme, a mix of `animate.css` and ad-hoc Tailwind classes, a hardcoded `text-red-700`, and hover-only affordances that don't work on touch.
- **The manifest** has no `share_target`, `shortcuts`, `screenshots` or `display_override`.

## 6. Success measures

Targets are **[A]**. They'll be measured with real users and real devices in Phase 2.

| Measure | Target |
|---|---|
| W2: first pairing without help | 5 of 5 new users; median under 20 s |
| W1: repeat send, opening the app until the paste is visible on the other device | median under 10 s |
| W5: user notices an arrival without being told | 5 of 5 |
| W9: user can say what went wrong and what to do, for each failure | 5 of 5 per failure state |
| W8: attendee from scan to first download, on venue-like 3G | under 15 s |
| Board legibility: from a screenshot, say who's here, which link is relayed and where each paste is | 5 of 5 |
| Smoothness | 60 fps on the board and in sheets on a budget Android phone; INP under 200 ms |

## 7. Implications for the rework

These follow from the above, are still **[A]**, and are for discussion.

1. **Pairing is the flagship screen, not the paste grid.** A room QR code, a code readable aloud, nearby-looking presence, and "they've joined" feedback deserve the most design and motion work.
2. **The repeat case may need a product change, not just UI.** Something like a remembered last room, rejoined automatically, would fit the no-storage rule, since only the code is kept, on the device. Decided: offer Rejoin (§9, Q1).
3. **Composer by intent, not by tabs.** Paste anywhere, drop anywhere, and a share target on Android. The app suggests a type (text, code, link, image, file) instead of asking first. The four tabs become a fallback.
4. **The received list is a timeline with senders** ("from Pixel 8, 2 min ago"). Actions differ per type, and each type has its own preview.
5. **Delivery is visible:** per-peer state (connecting, direct, relayed) and per-paste "arrived on …".
6. **Styled text must stay safe.** Use a small markdown subset rendered to an allow-listed node tree, never `v-html` of peer content. Code highlighting needs a local, lazy-loaded grammar set, chosen in Phase 0 (Shiki, Prism or the current highlight.js).
7. **Event mode is a different mode, not a room with extras.** The host needs a projector-safe "presenter" layout that never shows the host link; attendees need a read-only feed.
8. **Platform adaptation is about layout and input only:** navigation and back, sheets vs dialogs, pickers, share, haptics where they exist, safe areas, target sizes and keyboard. The look is the same everywhere (§9 Q6).

## 8. Out of scope for the rework

**[A]**

- Accounts, saved device lists on a server, or any server-side room storage.
- Link previews, or anything else that contacts third-party sites.
- Paid plans and billing UI. Plan limits are displayed but not sold.
- Native apps. PWA only.

## 9. Decisions (December 2026)

- **Q1 Repeat pairing:** each device remembers its last room code locally and offers a **Rejoin** button when the app opens. It doesn't rejoin automatically. The server still forgets rooms when they empty. This resolves the W1 tension.
- **Q2 Main use:** **all equally.** W1 (own devices), W2 (two people) and W7/W8 (events) get the same design weight. The ranking in §2 and §4 is a reading order, not a priority order.
- **Q3 Recipients:** a send goes to **everyone in the room by default**, and the sender can pick one device instead. Needs per-peer sending in `send.ts` and per-peer delivery state in the UI.
- **Q4 Test devices:** iPhone, Android phone, Mac. Windows/Linux and tablets are checked by emulation only.
- **Q5 User tests:** **not before Phase 0.** We'll start from research and test the Phase 2 prototypes with people later. The [A]s in §2, §4 and §6 stay assumptions until then.
- **Q6 Look:** ~~native by default, Signature as an option~~ (superseded 2026-12-04). **One look everywhere: the circuit board** ("Orbit" concept, circuit drawing), drawn like a terminal: no rounded corners, lines at 0°/45°/90°, progress in discrete steps, no shadows, glows or gradients, nothing moving while idle. Platform skins (iOS, Android, macOS, Windows looks) and the other concepts (Table, Lanes, other drawings) are dropped. Platform still decides layout and input.
- **Q7 Styled text:** **the sender can format text** (a small toolbar and markdown shortcuts), and the receiver sees it formatted. Rendering stays an allow-listed subset; no peer HTML (§7.6).
- **Q8 Themes:** **black and white by default** (Mono, follows light/dark). Opt-in themes: Phosphor (dark), Amber (dark), Paper (light), Signature colour (the user's hue). Every theme fills the same surface/line/ink ladders; status colours stay in every theme.
- **Q9 Type:** **Google Sans Flex** for reading text, **Space Grotesk** for headings, labels, numbers, state words and the drawing; code in a real monospace. Both bundled (SIL OFL), never fetched.
- **Q10 Copy:** **labels, not explanations.** No helper sentences, hints, legends or captions; only privacy and legally required lines; at most one sentence behind a tap.
