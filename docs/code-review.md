# Paste Deck: Code Review for the v2 Rewrite

**Scope:** the whole repo at `00a68cf` (branch `v2`): the Vue 3 frontend in `src/` and the Deno Socket.IO relay in `server/server.ts`.
**Goal:** decide what to keep, fix or redesign for v2.
**Context for v2:**
- The app will be **public**.
- The **upload feature and Supabase storage are being dropped**. v2 will only send pastes peer to peer, with no data stored on a server.
- Hosting is **moving from Deno Deploy to Cloudflare**.
- **Socket.IO is being replaced** by plain WebSockets, which are used only to connect peers. The paste content travels over WebRTC.

The fixes suggested in §2 describe the v2 design (Cloudflare and WebRTC). [§4](#4-v2-architecture-cloudflare) shows the target design, and [§6](#6-v2-roadmap) gives the order to build it in.

Because Supabase is going away, its bugs (the password gate, the `nerror` error bug, hardcoded storage URLs, pagination) are **not** reviewed in detail. They are listed in [§5 Removal list](#5-removal-list).

The review concentrates on the code that survives: the **emit** path (sending a paste live to other clients), the relay server and the frontend structure.

Severity levels: **Critical** = must be fixed before a public launch · **High** = real bug or serious risk · **Medium** = a correctness or robustness problem · **Low** = cleanup.

---

## 1. Top 5 things to fix first

1. **Every paste goes to every visitor** (C1). There are no rooms and no pairing. On a public site, anything you emit is delivered to strangers.
2. **The paste isn't actually sent peer to peer** (C2). All content passes through the relay server and is written to its logs. 100 MB messages multiplied by every client is a denial-of-service and cost risk.
3. **Remote content is trusted and auto-fetched** (H1, H2). A remote peer controls the URLs your browser fetches, and visitor IDs are sent to third parties.
4. **The relay's state breaks with more than one process** (H3). The client list is kept in memory, which doesn't hold up on Deno Deploy. Fixed by design with a Durable Object per room on Cloudflare.
5. **File handling bugs** (M1–M4): files you removed still get sent, images can be sent past the size limit, blob URLs are never freed, and live pastes have no unique IDs.

---

## 2. Findings

### Critical

#### C1: Every emitted paste is broadcast to every connected client
- **Where:** `server/server.ts:23-26` (`io.emit('new-paste', data)`); emit calls in `src/components/uploaders/*.vue`
- **What's wrong:** there are no rooms, sessions or pairing. Any paste emitted by any client is delivered to **every** socket connected to `wss://pastedeck.deno.dev`.
- **Failure scenario:** a public user emits a password, a private photo or a document to their own laptop, and every other visitor on the site receives it in their paste grid and can download it. The reverse also works: anyone can push content (spam, abuse, a malware file named `invoice.pdf`) into every visitor's screen. A script needs only a few lines to connect and broadcast.
- **Fix for v2:** make pairing the core of the design. Use a short room code or a QR code. Each room is a **Cloudflare Durable Object** (one instance per room). The signaling server forwards connection messages only within the room, and paste content goes directly between the room's peers over WebRTC. Rooms should be private and short-lived, and joining should need the code, which should be long enough to resist guessing.

#### C2: The "peer-to-peer" path goes through the server, which logs content and amplifies large messages
- **Where:** `server/server.ts:9` (`maxHttpBufferSize: 1e8`), `server/server.ts:24` (`console.log(data)`), and the file and image emit code (`FileUploader.vue` `emitFiles`, `ImageUploader.vue` `emitImages`), which send the whole `ArrayBuffer` in one message
- **What's wrong:**
  - Every paste, including whole files, passes through the relay. The relay logs the full payload, file buffers included. That contradicts "no server-side data storage", because the content ends up in the hosting provider's logs.
  - One client can send a 100 MB message, and the server re-sends it to N clients. That is N × 100 MB of outgoing traffic per message.
  - The file is sent as a single message, so there is no progress bar, no flow control and no resuming.
- **Failure scenario:** a malicious client sends 100 MB messages in a loop. Bandwidth and memory blow up on the relay and on every connected browser, because each copy is held in memory as a blob. Separately, any user's private paste is written in plaintext to the Deno Deploy logs.
- **Fix for v2:** use **WebRTC data channels**. Content then goes directly between browsers and is encrypted by WebRTC. The Cloudflare Worker and Durable Object only handle **signaling**: they pass along the few small messages two browsers need to find each other and connect. That traffic is a few KB of connection details per pairing and never includes paste content, so cap signaling messages at about 16 KB.
  - Send files in chunks of about 64 KB and watch the channel's `bufferedAmount` so you don't send faster than the connection can take.
  - Peers that can't connect directly fall back to **Cloudflare's TURN relay**, which forwards the traffic still encrypted end to end. The Worker issues short-lived TURN credentials for each session.
  - Log no content anywhere.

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
- **Fix for v2:** the Cloudflare design removes this problem. Every connection for a room code goes to the **same Durable Object**, wherever the device is, so the room's peer list and WebSocket connections live in one place. Use the WebSocket Hibernation API so idle rooms cost almost nothing.

#### H4: The relay doesn't check origins, authenticate clients or validate messages
- **Where:** `server/server.ts:5-8` (`cors: { origin: false }`), `server/server.ts:23` (the `new-paste` handler)
- **What's wrong:** WebSocket connections aren't covered by browser CORS rules, so any site or script can connect. The server re-broadcasts whatever `data` it receives without checking its shape.
- **Failure scenario:** a crafted message such as `{ paste_type: "code", text_content: <10 MB string> }`, or one missing fields, makes `PasteCard` throw. For example, `paste.file_name.includes` crashes when `file_name` is undefined, which breaks the receiver's paste grid.
- **Fix for v2:**
  - In the Worker's WebSocket upgrade handler, check the `Origin` header against your domain.
  - In the Durable Object, validate each signaling message: only known message types, a size cap, and the target peer must be in the same room.
  - Limit how often each connection can send. Cloudflare's rate-limiting rules can also protect the upgrade endpoint.
  - In the client, validate every message that arrives over the data channel before rendering it.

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
- **Fix for v2:** don't allow empty pastes. Show "sent", "failed" and progress using the data channel's `readyState` and `bufferedAmount`, plus an `ack` message from the receiver once a file is fully reassembled. Disable sending while no peer is connected.

#### M6: The socket.io client is loaded from a CDN at runtime and its version may not match the server
- **Where:** `src/App.vue` (`import { io } from "https://cdn.socket.io/4.4.1/socket.io.esm.min.js"`); `server/server.ts` (`deno.land/x/socket_io@0.2.0`, `std@0.150.0`)
- **What's wrong:**
  - The client code comes from a third-party CDN with no integrity check, and an ESM import can't use one.
  - The npm `socket.io` dependency in `package.json` is the *server* package and isn't used.
  - The Deno server's versions are old and pinned to deprecated `deno.land/x` URLs.
- **Fix for v2:** remove Socket.IO entirely, on both the client (the CDN import) and the server (the Deno module and the npm `socket.io` package). The client uses the browser's built-in `WebSocket` for signaling and `RTCPeerConnection` for data, so there's no third-party transport code to load. The Deno server is replaced by the Cloudflare Worker.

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
| **Transport** (Socket.IO broadcast relay) | **Replace** | Paste content goes over WebRTC data channels. Signaling uses plain WebSockets to a Cloudflare Durable Object. Use the browser's built-in `RTCPeerConnection` directly, or a thin wrapper such as simple-peer. PeerJS and Trystero would bring their own signaling, which you don't need with your own Durable Object. (C1, C2, H3, H4, M6) |
| **Pairing / sessions** | **New** | Room code, QR code or shareable link, with one Durable Object per room. Consider remembering trusted devices on each device in `localStorage` so that "send to my laptop" works without pairing every time. |
| **Relay server** (`server/server.ts`, Deno + Socket.IO) | **Replace** | A Cloudflare Worker and a `Room` Durable Object, roughly 100–150 lines. It checks the origin, validates and size-caps signaling messages, limits sending rate, logs no content and issues TURN credentials. Optionally use PartyServer to reduce boilerplate. |
| **Hosting** | **Move to Cloudflare** | Serve the Vite build as static assets from the same Worker, so there's one deploy and one domain and the WebSocket comes from the same origin. Configure it all in `wrangler.toml` (or `wrangler.jsonc`). |
| **Uploaders** (text, code, image, file) | **Keep the UI, rewrite the logic** | Drop the `upload*` methods. Use one selection model (M1, M2), one size limit, chunked sending with progress, and real IDs (M4). |
| **PasteCard / PasteViewer** | **Keep** | Remove edit and delete, or make them local only. Share the `fileicon` logic (L3). Make link previews opt-in or remove them (H1). Handle missing fields safely (H4). |
| **App.vue state** | **Redesign lightly** | It currently holds pagination, Supabase realtime, socket setup and UI state all together. In v2, move the connection logic into a single composable or module (for example `usePeerSession()`), not `window.socket`. Plain Vue `reactive` is enough; there's no need for Pinia. |
| **Theming** (CSS variables + Tailwind tokens, dark mode, hue slider) | **Keep** | This is the best-structured part of the app. |
| **LiveIndicator** | **Keep the concept** | Show only peers in the room, and generate avatars locally (H2). |
| **Settings** | **Keep** | Remove "Logout". Possibly add device name and room controls. |
| **Supabase layer, AuthManager, SearchBox, Updater, Deleter, pagination** | **Delete** | See §5. |
| **Tooling** | **Upgrade** | Vite 2 → current Vite, `@vitejs/plugin-vue` to match, current Vue 3. Remove unused dependencies (L7) and keep only the Bun lockfile (`bun.lock`). Add `wrangler` for local development and deployment of the Worker. Consider `@cloudflare/vite-plugin` so `bun run dev` runs the frontend and Worker together. Add ESLint and Vitest, with tests for the chunking and reassembly logic, which is the most fragile part of v2. Test the Durable Object with `@cloudflare/vitest-pool-workers`. |
| **Code style** | **Optional** | Moving to `<script setup>` / the Composition API makes extracting the connection logic easier. Since most files are being rewritten anyway, now is a cheap time to switch. |

---

## 4. v2 architecture (Cloudflare)

```
                    ┌──────────────── Cloudflare ────────────────┐
                    │  Worker                                     │
                    │   ├─ static assets (Vite build)             │
                    │   ├─ GET /ws/:room  → origin check → DO     │
                    │   └─ GET /turn      → short-lived TURN creds│
                    │  Durable Object "Room" (one per room code)  │
                    │   └─ WebSocket hub: join/leave, peer list,  │
                    │      forwards connection details (no content)│
                    └───────▲─────────────────────────▲──────────┘
             plain WebSocket│ (signaling only)        │plain WebSocket
                    ┌───────┴──┐                 ┌────┴─────┐
                    │ Device A │◄═══ WebRTC ════►│ Device B │
                    │ (browser)│  DataChannel    │ (browser)│
                    └──────────┘  encrypted,     └──────────┘
                                  direct; falls back to
                                  Cloudflare TURN (still encrypted)
```

**What runs where**

| Piece | Runs on | Sees paste content? |
|---|---|---|
| Frontend (Vue + Vite) | Worker static assets | Only in the users' browsers |
| Signaling | Worker + `Room` Durable Object over plain WebSocket | **No** |
| STUN | `stun.cloudflare.com` (free) | No |
| TURN fallback | Cloudflare Realtime TURN | Relays **encrypted** traffic only; can't read it |

**Signaling messages** (WebSocket, JSON, at most about 16 KB each), validated by the Durable Object:

```
client → DO:  { type: "join", name }                  // device name for display
DO → client:  { type: "peers", peers: [{ id, name }] }
DO → client:  { type: "peer-joined" | "peer-left", id, name? }
client → DO:  { type: "signal", to, data }            // data = offer / answer / ICE candidate
DO → client:  { type: "signal", from, data }          // forwarded only if `to` is in the same room
```

**Data channel messages** (peer to peer), validated by the receiver before rendering:

```
{ id, type: "text" | "code", content }
{ id, type: "file-meta", name, mime, size, chunks }
{ id, type: "file-chunk", seq, data }     // ArrayBuffer, about 64 KB
{ id, type: "file-end" }
```

**Pricing:** checked in December 2026. See [§7.5](#75-costs-checked-against-cloudflares-docs-december-2026) for figures. In short: R2 downloads are free, outgoing Durable Object WebSocket messages are free, hibernating rooms aren't billed for active time, and TURN costs $0.05/GB.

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
- **Socket.IO and Deno:**
  - `server/server.ts` (replaced by the Cloudflare Worker and Durable Object)
  - The socket.io CDN import and the `window.socket` setup in `App.vue`
  - The `socket.io` npm dependency
  - The Deno Deploy project at `pastedeck.deno.dev`
- Then update `README.md` and `CLAUDE.md` to describe the P2P and Cloudflare architecture.

---

## 6. v2 roadmap

Work on a short-lived branch per step, open a PR into `v2` for each, and review each one. `main` stays the live v1 until step 8.

> **Production is exposed now.** Until step 4 ships, every emitted paste on the live site goes to every visitor (C1). Consider a quick fix on `main` that hides **Emit** or shows a warning.

| # | Step | Findings fixed |
|---|---|---|
| 0 | **Update CLAUDE.md** with the v2 target: P2P only, no server storage, Cloudflare, plain WebSockets, validate every incoming message. Then every later session works toward v2. | – |
| 1 | **Remove Supabase and the Upload feature** (everything in §5 except the Socket.IO and Deno items). The app still works through Emit, on the old relay. | Removal list, L6, L9 |
| 2 | **Upgrade the tooling:** current Vite and Vue, remove unused dependencies, keep one lockfile, add ESLint, Vitest and `wrangler`. Set up a Worker that serves the frontend's static assets. | L7 |
| 3 | **Fix the uploaders:** one selection model, one size limit, `crypto.randomUUID()` IDs, `revokeObjectURL`, feedback when sending, safe rendering of incoming pastes. | M1–M5, L3, L4 |
| 4 | **Signaling on Cloudflare:** a `Room` Durable Object with plain WebSockets, the hibernation API, an origin check, message validation, rate limits, local avatars and room-code pairing in the UI. *Optional shortcut:* while WebRTC isn't ready, the Durable Object can temporarily forward small text pastes **within a room only**. Ship that to production to close C1, then remove the forwarding in step 5. | C1, H2, H3, H4 |
| 5 | **WebRTC transport:** `usePeerSession()` using `RTCPeerConnection`, the message format from §4, 64 KB chunks with `bufferedAmount` flow control, and progress display. Remove Socket.IO and `window.socket`. Write the chunking tests first. | C2, M6 |
| 6 | **TURN fallback:** short-lived Cloudflare TURN credentials. *Done differently from planned:* instead of a public `/turn` endpoint, the room includes the credentials in the `welcome` it sends to a device that has joined, because Cloudflare says to only issue credentials to authenticated users and joining a room is the closest thing this app has. Test on a mobile network or behind a strict firewall. | C2 (reliability) |
| 7 | **Polish:** link previews only on click with encoded URLs, add a scheme to bare URLs, remove `console.log` calls, fill in the web app manifest. *Done; link previews were removed instead, because `link-preview.deno.dev` no longer exists, so the app now contacts no third-party site at all.* | H1, L5, L8, L10 |
| 8 | **Switch over:** update the README and CLAUDE.md, merge `v2` into `main`, deploy with `wrangler deploy`, point the domain at Cloudflare, delete the Deno Deploy project, and **pause or delete the Supabase project**. *Done: there is no custom domain, so the Pages build of `main` redirects `pastedeck.pages.dev` to the Worker. The Deno relay (`pastedeck.deno.dev`) and the v1 Supabase project were already gone (neither name resolves).* | L9 |
| 9 | **Event mode** (can ship after the v2 launch): see [§7](#7-event-mode-broadcast-rooms). Build it in this order: host and attendee roles → posting text and links with history → encrypted file upload to R2 → expiry → limits read from the room's plan → abuse controls. *Built in seven PRs (#14–#20). Stage 7 made file storage optional: without R2, files are shared live only. Not deployed yet: the Turnstile widget, secrets and report address come first (§7.7).* | – |

**Decisions for step 4 (made December 2026):**
- **Room codes:** four words from the BIP-39 English list (2,048 words, so 44 bits), joined by dashes, like `maple-river-tiger-cloud`. Easy to read out and type on a phone.
- **Room lifetime:** rooms disappear when the last device leaves. Nothing is stored; there is no "my devices" room.
- **Durable Object API:** the raw API with WebSocket Hibernation, not PartyServer.

---

## 7. Event mode (broadcast rooms)

**Use case:** a speaker shares slides, links, code and files with hundreds of attendees, who join by scanning a QR code. Attendees who join late, or open the link after the talk, still get everything until the files expire.

**Decision:** files go to **Cloudflare R2**, encrypted in the browser, and are kept for a **limited time**. No torrent-style seeding, since R2 doesn't charge for downloads, which was seeding's main advantage. This is the one deliberate exception to "no server storage": the server only ever holds **encrypted data it can't read**, and deletes it when it expires. **How long files are kept is the main thing paid plans would offer.**

### 7.1 Design

| Part | Design |
|---|---|
| **Roles** | When the host creates the event they get a **host link** with a secret token (the Durable Object stores only a hash of it). Attendees get a **view link or QR code**. Only the host can post; attendees can only read and download. |
| **Encryption** | The host's browser generates an AES-GCM key (with WebCrypto). The key goes in the link **`#fragment`**, which browsers never send to the server. File names, MIME types, text and links are all encrypted. Files are encrypted **in chunks** (for example 1 MB with a nonce per chunk) so large files can be downloaded and decrypted as a stream without holding them in memory. |
| **Text and links** | Posted through the Durable Object over WebSocket and kept in the Durable Object's storage, still encrypted, until the event expires. Late joiners get the history when they connect. |
| **File upload** | The Worker checks the host token and the plan's limits, then the browser uploads the encrypted file directly to R2, as a multipart upload or with a short-lived presigned URL. Large files don't go through the Worker, whose request body limit is 100 MB on the Free and Pro plans. Once the upload finishes, the Worker checks the file's real size with a HEAD request and deletes it if it's over the limit. |
| **File download** | Attendees download the encrypted file from R2 (ideally through the Worker or a custom domain, so the expiry check runs first) and decrypt it as a stream in the browser. |
| **Storage layout** | `events/<roomId>/<fileId>`. The room ID is random and has nothing to do with the encryption key. |

### 7.2 Expiry: how long files stay available

Events go through these states: **live** (host is posting) → **ended** (the host ends it, or the event times out) → **expired** (everything deleted; the link shows "This event's resources have expired").

Expiry is enforced in **three layers**, so a single failure doesn't leave files reachable:

1. **On every access:** the Worker or Durable Object checks `expiresAt` before serving anything. This is exact to the second.
2. **Scheduled deletion:** a **Durable Object alarm** fires at `expiresAt`, deletes the files under `events/<roomId>/`, clears the Durable Object's storage and leaves a small record saying the event expired.
3. **Safety net:** an **R2 lifecycle rule** on the `events/` prefix deletes anything older than the *longest* plan allows. Lifecycle rules work in whole days and don't delete instantly, so this layer only catches failures; it isn't the main mechanism.

Count retention **from when the event ends**, not from upload, so "available for 24 hours after your talk" means what it says. Also set a hard cap from creation, so an event the host never ends can't keep files forever.

### 7.3 Building in the limits you could charge for

Don't build payments now. Do store a **`plan`** on each room, with every limit read from **one config**, so that monetizing later is a config and billing change rather than a refactor:

```ts
// worker/plans.ts (example values, not decided)
export const PLANS = {
  free: { retentionAfterEnd: "24h", maxEventLifetime: "7d",  maxFileSize: "100MB", maxEventStorage: "500MB", maxAttendees: 200  },
  pro:  { retentionAfterEnd: "30d", maxEventLifetime: "60d", maxFileSize: "2GB",   maxEventStorage: "20GB",  maxAttendees: 2000 },
} as const;
```

**Possible paid features**, roughly in order of how naturally they fit:

| Feature | Why it works as a paid feature |
|---|---|
| **How long files stay available after the event** | The main one. It is valuable to speakers and organizers, while the **R2 storage** behind it costs very little (§7.5), so almost all of the price is margin. |
| **Extending one event** (for example "keep 30 more days") | A one-off purchase, without a subscription. |
| Maximum file size and total storage per event | Also tied to storage cost. |
| Attendee limit | Tied to Durable Object load. |
| Custom link or room name, branding on the attendee page | Costs you nothing to provide. |
| Passcode on top of the QR code | Useful for paid workshops. |
| Download counts per file | Possible without breaking encryption, since the server can count requests without reading content. Don't track individual attendees. |

### 7.4 Abuse: encrypted file hosting with public links attracts misuse

Because the server can't see what's in a file, it can't scan for malware or pirated content. Free, encrypted, link-shared storage is attractive for distributing that kind of material. To limit it:

- **Short free retention** is itself the strongest deterrent, since it makes the service a poor file host.
- **Cloudflare Turnstile** (Cloudflare's CAPTCHA alternative) when creating an event, and rate limits on creating events and uploading per IP address.
- Size limits per file and per event (§7.3).
- A **report link** on every attendee page, a way to take an event down by room ID, and a published acceptable-use policy. You'll need a takedown process before going public, and that becomes a legal requirement once you charge money.

### 7.5 Costs (checked against Cloudflare's docs, December 2026)

**Prices used:**

| Service | Price | Free allowance |
|---|---|---|
| R2 Standard storage | $0.015 / GB-month | 10 GB-month / month |
| R2 writes (Class A: put, multipart) | $4.50 / million | 1 M / month |
| R2 reads (Class B: get, head) | $0.36 / million | 10 M / month |
| R2 downloads (egress) | **Free** for all storage classes | – |
| Durable Object requests | $0.15 / million on the Paid plan | Free plan: 100 k / day; Paid: 1 M / month |
| Durable Object active time | $12.50 / million GB-s | Free plan: 13 k GB-s / day; Paid: 400 k GB-s / month |
| Cloudflare TURN | $0.05 / GB (outgoing traffic only) | 1,000 GB / month (see note) |
| STUN (`stun.cloudflare.com`) | Free | Unlimited |

Notes on what matters for this design:
- **Durable Objects work on the Workers Free plan**, but only the SQLite-backed kind, which this design uses anyway. The Paid plan has a $5/month minimum.
- **Each WebSocket connection counts as one request.** Incoming messages are billed at 20:1, so 100 messages cost 5 requests. **Outgoing messages are free**, so broadcasting to attendees costs almost nothing.
- **Hibernation:** a hibernating Durable Object isn't billed for active time. Using `accept()` without the Hibernation API bills for the entire time each connection is open, so the Hibernation API is required.
- **Upload size:** the Worker's request body limit is **100 MB** on the Free and Pro plans. That confirms large files must upload **directly to R2** (multipart or presigned URL), as §7.1 says.
- **The Workers Free plan allows only 10 ms of CPU time per request.** That's enough here, because encryption happens in the browser.
- **Durable Object limits:** each Durable Object has a soft limit of 1,000 requests per second, which is plenty for one event room. Cloudflare's limits page gives no cap on WebSocket connections per object, so load-test a room with your largest expected audience.
- **R2 lifecycle rules** work in whole days, and expired objects are "typically removed within 24 hours". That confirms the lifecycle rule should only be the backstop (§7.2).
- **TURN credentials** expire after at most 48 hours, so the Worker must issue fresh ones per session. Cloudflare's docs disagree on whether the 1,000 GB free allowance applies when TURN is used without Cloudflare's SFU (the media server it's sold with). Assume $0.05/GB from the first GB until you confirm.

**Worst case for one event, using the example plans from §7.3:**

| | Free (500 MB, kept up to 8 days) | Pro (20 GB, kept up to about 37 days) |
|---|---|---|
| Storage | 0.5 GB × 8/30 months ≈ 0.13 GB-month ≈ **$0.002** | 20 GB × 37/30 months ≈ 24.7 GB-month ≈ **$0.37** |
| Uploads (Class A) | about 60 operations ≈ $0.0003 | about 2,000 operations ≈ $0.009 |
| Downloads by 200 attendees (Class B) | about 2,000 operations ≈ $0.0007 | about 20,000 operations ≈ $0.007 |
| Data downloaded | $0 | $0 |
| **Total** | **≈ $0.003** | **≈ $0.39** |

**What this means:**
- **Free events cost almost nothing.** 1,000 worst-case free events a month comes to about $3, and the R2 free allowance alone covers about 75 of them. Legitimate free use isn't the cost risk; **abuse is** (§7.4): automated event creation filling storage up to the limits.
- **Charging for retention works because it's valuable to users, not because storage is expensive.** Storage costs pennies, so price paid plans on what they're worth to speakers and organizers (files staying available after the event, larger files, branding). Almost all of the price is margin.
- Even a busy Durable Object room costs almost nothing with hibernation, since broadcasts are free outgoing messages and attendee joins are one request each.

### 7.6 Decisions (December 2026)

- **Free plan:** 24 hours after the end, 7 days at most from creation, 100 MB per file, 500 MB per event, 200 live attendees, 500 posts. All in `shared/plans.ts`.
- **Host controls:** End event (starts the 24-hour clock) and Delete now.
- **No accounts.** The host link carries a secret token; the server stores only its SHA-256.
- **The "expired" record** is kept 30 days, then deleted.
- **Bot check:** Turnstile when creating an event, plus at most 3 new events a minute per IP address. (The planned 5 per hour isn't possible with Cloudflare's rate-limiting binding, which only counts per 10 or 60 seconds.)
- **Without R2** (billing trouble, or before it's enabled), events still work: files are relayed live over the event WebSocket to who is connected, up to 25 MB each, and nothing is stored. Late joiners see the post marked "Shared live, not kept".
- **Reports** go by email to `REPORT_EMAIL`, naming the event by id only. An admin deletes an event with `POST /api/admin/events/<id>/delete` (`n/<id>` for a named event, as the report gives it) and the `ADMIN_TOKEN` secret. A taken-down event's id is never free again.

### 7.7 Before deploying event mode

1. *Optional, for stored files:* enable R2 in the Cloudflare dashboard, create the `pastedeck-events` bucket, add a lifecycle rule deleting objects under `events/` after 8 days (the backstop of §7.2), and uncomment `r2_buckets` in `wrangler.jsonc`. Without it, files are shared live only.
2. Create a Turnstile widget for the Worker's hostname; put its site key in `TURNSTILE_SITE_KEY` (`wrangler.jsonc`) and its secret with `wrangler secret put TURNSTILE_SECRET`. Without the secret, events can only be created on localhost.
3. `wrangler secret put ADMIN_TOKEN` (a long random string) for takedowns.
4. `wrangler secret put REPORT_EMAIL` (a secret rather than a var, so the address isn't in the repo).
5. `bun run deploy`, then repeat the by-hand checks on the live Worker.

---

*Method: I read every source file in `src/` and `server/`. I checked each finding against the code before including it: for example, I confirmed that `removeFile` changes only `selectedFiles` while `emitFiles` reads `selectedFilesCopy`, and that the listed packages are not imported anywhere. H3 depends on how many isolates Deno Deploy runs and is marked as conditional. Nothing was run; there are no tests to run.*
