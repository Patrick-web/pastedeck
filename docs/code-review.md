# Paste Deck: Code Review for the v2 Rewrite

**Scope:** the whole repo at `00a68cf` (branch `v2`): the Vue 3 frontend in `src/` and the Deno Socket.IO relay in `server/server.ts`.
**Goal:** decide what to keep, fix or redesign for v2.
**Context for v2:**
- The app will be **public**.
- The **upload feature and Supabase storage are being dropped**. v2 will only send pastes peer to peer, with no data stored on a server.

Because Supabase is going away, its bugs (the password gate, the `nerror` error bug, hardcoded storage URLs, pagination) are **not** reviewed in detail. They are listed in [§5 Removal list](#5-removal-list).

The review concentrates on the code that survives: the **emit** path (sending a paste live to other clients), the relay server and the frontend structure.

Severity levels: **Critical** = must be fixed before a public launch · **High** = real bug or serious risk · **Medium** = a correctness or robustness problem · **Low** = cleanup.

---

## 1. Top 5 things to fix first

1. **Every paste goes to every visitor** (C1). There are no rooms and no pairing. On a public site, anything you emit is delivered to strangers.
2. **The paste isn't actually sent peer to peer** (C2). All content passes through the relay server and is written to its logs. 100 MB messages multiplied by every client is a denial-of-service and cost risk.
3. **Remote content is trusted and auto-fetched** (H1, H2). A remote peer controls the URLs your browser fetches, and visitor IDs are sent to third parties.
4. **The relay's state breaks with more than one process** (H3). The client list is kept in memory, which doesn't hold up on Deno Deploy.
5. **File handling bugs** (M1–M4): files you removed still get sent, images can be sent past the size limit, blob URLs are never freed, and live pastes have no unique IDs.

---

## 2. Findings

### Critical

#### C1: Every emitted paste is broadcast to every connected client
- **Where:** `server/server.ts:23-26` (`io.emit('new-paste', data)`); emit calls in `src/components/uploaders/*.vue`
- **What's wrong:** there are no rooms, sessions or pairing. Any paste emitted by any client is delivered to **every** socket connected to `wss://pastedeck.deno.dev`.
- **Failure scenario:** a public user emits a password, a private photo or a document to their own laptop, and every other visitor on the site receives it in their paste grid and can download it. The reverse also works: anyone can push content (spam, abuse, a malware file named `invoice.pdf`) into every visitor's screen. A script needs only a few lines to connect and broadcast.
- **Fix for v2:** make pairing the core of the design. Use a short room code or a QR code. Peers join a room and messages go only to that room. Rooms should be private and short-lived, and joining should need the code, which should be long enough to resist guessing.

#### C2: The "peer-to-peer" path goes through the server, which logs content and amplifies large messages
- **Where:** `server/server.ts:9` (`maxHttpBufferSize: 1e8`), `server/server.ts:24` (`console.log(data)`), and the file and image emit code (`FileUploader.vue` `emitFiles`, `ImageUploader.vue` `emitImages`), which send the whole `ArrayBuffer` in one message
- **What's wrong:**
  - Every paste, including whole files, passes through the relay. The relay logs the full payload, file buffers included. That contradicts "no server-side data storage", because the content ends up in the hosting provider's logs.
  - One client can send a 100 MB message, and the server re-sends it to N clients. That is N × 100 MB of outgoing traffic per message.
  - The file is sent as a single message, so there is no progress bar, no flow control and no resuming.
- **Failure scenario:** a malicious client sends 100 MB messages in a loop. Bandwidth and memory blow up on the relay and on every connected browser, because each copy is held in memory as a blob. Separately, any user's private paste is written in plaintext to the Deno Deploy logs.
- **Fix for v2:** use **WebRTC data channels** (for example PeerJS or simple-peer), and keep the server **only for connection setup**: it lets peers find each other and exchange connection details. Content then goes directly between browsers and is encrypted by WebRTC. Send files in chunks of about 64 KB and watch the channel's `bufferedAmount` so you don't send faster than the connection can take. Remove content logging. If you keep a relay as a fallback, limit message size and rate per connection. You will also need a TURN server for peers that can't connect directly.

### High

#### H1: A remote peer controls what the receiving browser fetches (link previews)
- **Where:** `src/components/PasteCard.vue` `mounted` → `fetchLinkPreview`; template lines that bind `linkPreview.image`
- **What's wrong:** for every text paste that looks like a URL, **every receiving client** automatically calls `https://link-preview.deno.dev/?url=${link}`. The URL is not encoded with `encodeURIComponent`. The client then loads whatever `image` URL that service returns.
- **Failure scenario:** combined with C1, an attacker emits `https://attacker.example/track` and learns the IP address and user agent of every connected visitor without anyone clicking anything. A URL containing `&` or `#` breaks the request.
- **Fix:** don't fetch previews automatically for content from other peers, or only fetch after the user clicks. Encode the URL. Consider dropping link previews in v2.

#### H2: Visitor IDs are sent to every client and to a third party
- **Where:** `server/server.ts:17-20` (`connection-success` sends the full `clients` array; `new-client-connected` broadcasts each new ID); `src/components/LiveIndicator.vue` (`https://robohash.org/<socketId>.png`)
- **What's wrong:** every visitor receives every other visitor's socket ID. Each avatar is loaded from robohash.org, so that site sees the IP address of every viewer together with every peer ID.
- **Fix:** with rooms (C1), send each client only the IDs of peers in its own room. Generate avatars locally, for example with a hash-coloured SVG or the existing icon set.

#### H3: The relay keeps its peer list in memory, which breaks with more than one server instance
- **Where:** `server/server.ts:12` (`let clients = []`)
- **What's wrong:** the peer list is a variable inside a single process. Deno Deploy runs many isolates (separate copies of the server) across regions.
- **Failure scenario (assumes multiple isolates):** two devices connect to different isolates. Each sees a different peer list and broadcasts don't reach the other device, so "send to my laptop" fails from time to time with no error.
- **Fix:** for v2 this mostly goes away with WebRTC, because the server only needs to forward connection-setup messages within a room. If any server state remains, put it on a single always-on host, or use a shared channel such as Deno KV or `BroadcastChannel` to share it between isolates.

#### H4: The relay doesn't check origins, authenticate clients or validate messages
- **Where:** `server/server.ts:5-8` (`cors: { origin: false }`), `server/server.ts:23` (the `new-paste` handler)
- **What's wrong:** WebSocket connections aren't covered by browser CORS rules, so any site or script can connect. The server re-broadcasts whatever `data` it receives without checking its shape.
- **Failure scenario:** a crafted message such as `{ paste_type: "code", text_content: <10 MB string> }`, or one missing fields, makes `PasteCard` throw. For example, `paste.file_name.includes` crashes when `file_name` is undefined, which breaks the receiver's paste grid.
- **Fix:** check the `Origin` header during the handshake, validate the message structure (types, lengths, allowed `paste_type` values) and limit how often each connection can send. Do the same validation in the client before rendering.

### Medium

#### M1: Files you remove from the selection are still sent
- **Where:** `src/components/uploaders/FileUploader.vue`: `removeFile` (≈line 215) splices only `selectedFiles`, but `emitFiles` sends `selectedFilesCopy`
- **Failure scenario:** a user selects `a.pdf` and `secret.pdf`, removes `secret.pdf` from the list, then presses Emit. `secret.pdf` is still sent to everyone (see C1).
- **Fix:** keep a single list of selected files and work out the skipped or over-limit files from it.

#### M2: Images have no size limit, and their previews get out of step with the files
- **Where:** `src/components/uploaders/ImageUploader.vue` (`showImagePreviews`, `removeImage`, `emitImages`)
- **What's wrong:**
  - There is no `MAXUPLOADSIZE` check, so an emit larger than the server's 100 MB limit makes the server drop the connection with no message to the user.
  - `selectedImages` is **replaced** on each new selection, while `imagePreviews` is **added to** at the front with `unshift`.
- **Failure scenario:** the user picks images A and B, then picks C. Previews show C, B, A, but `selectedImages` holds only C. Emit sends only C. `removeImage(1)` removes the wrong image.
- **Fix:** keep one array of `{ file, previewUrl }` objects and use one shared size check for images and files.

#### M3: Blob URLs are never freed and the paste list never shrinks
- **Where:** `src/App.vue` (`socket.on("new-paste")` → `URL.createObjectURL`); `ImageUploader.vue` previews
- **Failure scenario:** a session that receives a few large files keeps every one of them in memory for as long as the tab is open. On mobile this leads to the tab crashing.
- **Fix:** call `URL.revokeObjectURL` when a paste is removed or the component unmounts. Limit how many live pastes are kept, or let users clear them.

#### M4: Live pastes have no stable unique ID
- **Where:** `TextUploader.vue` and `CodeUploader.vue` (`id: Math.random() * 1000`); `FileUploader.vue` and `ImageUploader.vue` (no `id` at all); `App.vue` `:key="paste.id"`
- **Failure scenario:** all file and image pastes share the key `undefined`, so Vue mixes up component state (download links, preview state) between cards. Text IDs can collide.
- **Fix:** have the sender create an ID with `crypto.randomUUID()`. It is also needed to remove duplicates later, for example when the same paste arrives twice.

#### M5: Emitting gives no feedback and doesn't check for empty content
- **Where:** all `emit*` methods; `UploadContainer.vue` `emit()`
- **What's wrong:** an empty paste is emitted without complaint. `uploading` is switched on and off in the same tick, so it never shows. When the socket is disconnected, socket.io holds the message in a buffer without telling the user. Nothing confirms delivery.
- **Fix:** don't allow empty pastes, and use socket.io acknowledgements, or WebRTC channel state in v2, to show "sent", "failed" and progress.

#### M6: The socket.io client is loaded from a CDN at runtime and its version may not match the server
- **Where:** `src/App.vue` (`import { io } from "https://cdn.socket.io/4.4.1/socket.io.esm.min.js"`); `server/server.ts` (`deno.land/x/socket_io@0.2.0`, `std@0.150.0`)
- **What's wrong:**
  - The client code comes from a third-party CDN with no integrity check, and an ESM import can't use one.
  - The npm `socket.io` dependency in `package.json` is the *server* package and isn't used.
  - The Deno server's versions are old and pinned to deprecated `deno.land/x` URLs.
- **Fix:** install `socket.io-client` (or the WebRTC library) from npm and bundle it. Move the server to current `jsr:` packages.

### Low

| # | Where | Issue |
|---|---|---|
| L1 | `src/App.vue` scroll handler | `@scroll="debounce(wrapperScrolled($event), 10000)"` calls `wrapperScrolled` on every scroll event and creates a new debounce wrapper each time, so the debounce does nothing. This goes away when pagination is removed. |
| L2 | `server/server.ts` | The `client-disconneted` typo, and a stray no-op `io.on("disconnect")` at the top level. |
| L3 | `PasteCard.vue`, `PasteDeleter.vue`, `FileUploader.vue` | The `fileicon()` logic is copied three times and uses substring checks such as `name.includes("doc")`, which also matches `"docker-compose.yml"`. Move it into one utility that checks the file extension. |
| L4 | `utils/index.js`, `supabase/index.js`, `FileUploader.vue` | `formatBytes` is defined three times. |
| L5 | `PasteCard.vue` `viewPaste` / `openLink` | `isLink` accepts URLs without a scheme, such as `example.com`. `window.open("example.com")` treats it as a path on the app's own domain. Add `https://` when there's no scheme. |
| L6 | `src/components/LivePastes.vue` | Not used anywhere, and it calls methods that don't exist (`setPasteToView`, …). Delete it. |
| L7 | `package.json` | Unused dependencies: `link-preview-js`, `bottom-sheet-vue3`, `@vueuse/components`, `@vueuse/core`, `socket.io` (server), `unplugin-icons`, `@iconify/*`, `vite-plugin-pwa` (commented out). Both `pnpm-lock.yaml` and `yarn.lock` are committed. |
| L8 | Whole app | `console.log` of paste content is everywhere, in both the client and the server. Remove it, or put it behind a debug flag. |
| L9 | `.stackblitzrc`, git history | The Supabase anon key stays in the public git history. When you retire Supabase, **pause or delete the Supabase project** rather than just removing the code, because whatever data and policies it has stay reachable with that key. |
| L10 | `public/site.webmanifest` | `name` and `short_name` are empty. Fill them in if v2 should be installable as an app. |

---

## 3. Keep or redesign, by area

| Area | Verdict | Notes |
|---|---|---|
| **Transport** (Socket.IO broadcast relay) | **Redesign** | Use WebRTC data channels for content, plus a small server for connection setup and rooms only (C1, C2, H3, H4). Libraries: PeerJS (simplest, and offers a hosted server for connection setup), simple-peer, or Trystero (connection setup without your own server). |
| **Pairing / sessions** | **New** | Room code, QR code or shareable link. Consider remembering trusted devices on each device in `localStorage` so that "send to my laptop" works without pairing every time. |
| **Relay server** (`server/server.ts`) | **Rewrite** | About 50 lines. A room-based server for connection setup: validate messages, check the origin, limit sending rate, log no content. |
| **Uploaders** (text, code, image, file) | **Keep the UI, rewrite the logic** | Drop the `upload*` methods. Use one selection model (M1, M2), one size limit, chunked sending with progress, and real IDs (M4). |
| **PasteCard / PasteViewer** | **Keep** | Remove edit and delete, or make them local only. Share the `fileicon` logic (L3). Make link previews opt-in or remove them (H1). Handle missing fields safely (H4). |
| **App.vue state** | **Redesign lightly** | It currently holds pagination, Supabase realtime, socket setup and UI state all together. In v2, move the connection logic into a single composable or module (for example `usePeerSession()`), not `window.socket`. Plain Vue `reactive` is enough; there's no need for Pinia. |
| **Theming** (CSS variables + Tailwind tokens, dark mode, hue slider) | **Keep** | This is the best-structured part of the app. |
| **LiveIndicator** | **Keep the concept** | Show only peers in the room, and generate avatars locally (H2). |
| **Settings** | **Keep** | Remove "Logout". Possibly add device name and room controls. |
| **Supabase layer, AuthManager, SearchBox, Updater, Deleter, pagination** | **Delete** | See §5. |
| **Tooling** | **Upgrade** | Vite 2 → current Vite, `@vitejs/plugin-vue` to match, current Vue 3. Remove unused dependencies (L7) and keep only the pnpm lockfile. Add ESLint and at least one test for the transfer and chunking logic, which is the most fragile part of v2. |
| **Code style** | **Optional** | Moving to `<script setup>` / the Composition API makes extracting the connection logic easier. Since most files are being rewritten anyway, now is a cheap time to switch. |

---

## 4. Suggested v2 architecture

```
┌──────────┐   connection setup only (room join, connection info)   ┌──────────┐
│ Device A │ ◄──────────── small WS server for setup ─────────────► │ Device B │
│ (browser)│                                                         │ (browser)│
│          │ ◄════ WebRTC DataChannel (encrypted, direct) ═════════► │          │
└──────────┘        text / code / chunked files & images            └──────────┘
                    (TURN relay only when a direct path fails)
```

Message format over the data channel: `{ id, type: "text"|"code"|"file-meta"|"file-chunk"|"file-end", ... }`. Validate every incoming message before rendering it.

---

## 5. Removal list

These go away with the move to peer-to-peer only, so their bugs are not reviewed further:

- `src/supabase/index.js` (including the `nerror` bug that swallows insert errors, the hardcoded `nulsuzurtwplzkhfzxce` storage URLs and the duplicate `formatBytes`)
- `src/components/AuthManager.vue` and `reusables/Loader2.vue` (the password gate was never enforced; it only hid the UI)
- `src/components/SearchBox.vue`, `PasteUpdater.vue`, `PasteDeleter.vue`
- In `App.vue`: `listenOnPastes`, `fetchPages`/`getPastes`/`wrapperScrolled`, the page-number bar and the skeleton loaders that only show for page 0
- In `PasteCard.vue`: the Supabase download path and the hardcoded storage URL
- `src/realtime/index.js` (an unused stub), `src/components/LivePastes.vue` (unused)
- The `@supabase/supabase-js` dependency, `VITE_SUPABASE_*` environment variables and `.stackblitzrc`
- The **Upload** button in `UploadContainer.vue`
- Then update `README.md` and `CLAUDE.md` to describe the P2P architecture.

---

*Method: I read every source file in `src/` and `server/`. I checked each finding against the code before including it: for example, I confirmed that `removeFile` changes only `selectedFiles` while `emitFiles` reads `selectedFilesCopy`, and that the listed packages are not imported anywhere. H3 depends on how many isolates Deno Deploy runs and is marked as conditional. Nothing was run; there are no tests to run.*
