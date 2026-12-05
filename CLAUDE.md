# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Paste Deck is a Vue 3 + Vite single-page app for sending text, code, images and files between devices. Nothing is stored. Devices join a **room** by a name of one to six words that people choose (`gdg-ke-2027-speaker1`) or random ones (`maple-river-tiger-cloud`), kept in the link's `#fragment`. A Cloudflare Worker routes `/ws/<room id>` (a hash of the name) to that room's `Room` Durable Object, which only introduces devices to each other and passes WebRTC connection details ("signals"). **Paste content never goes through the server:** each pair of devices has a direct WebRTC data channel, and files go over it in 64 KB chunks. Pastes have `live_paste: true`; file and image pastes carry an ArrayBuffer in `file_buffer`, and the receiver turns it into a blob URL.

**Version 2** (merged into `main`): peer-to-peer only (WebRTC data channels), signaling on Cloudflare (Worker + Durable Object, plain WebSockets), no server storage, and every incoming message validated. Do not add server-side storage back. The roadmap and its decisions are in `docs/code-review.md` §6.

**Event mode** (roadmap step 9, §7) is the one deliberate exception: one host, many attendees, and the server keeps only data **encrypted in the host's browser**, deleted on a timer. It is built but not deployed yet (§7.7 lists what's needed).

**Hosting:** the main address is https://pastedeck.pages.dev. The Cloudflare Pages project `pastedeck` builds `main` (`npm run build`, `dist/`) and serves the app; its Functions (`functions/ws`, `functions/api`, `scripts/pagesForward.ts`) pass `/ws/*` and `/api/*` unchanged to the Worker through the service binding `PASTEDECK` (set on the Pages project), so the Worker's origin and rate-limit checks work as for its own pages. The Worker `pastedeck` (rooms, events, API) is deployed with `bun run deploy`; pages asked for on https://pastedeck.justpatrick.workers.dev are redirected (301) to the main address (`CANONICAL_ORIGIN` in `wrangler.jsonc`, `worker/http.ts`), so there is one installable app, while `/ws` and `/api` still answer there for pages already open. A POST to `/share` that reaches Pages (no service worker yet) is sent to `/?share=failed` (`functions/share.ts`). Deploy the Worker before merging changes that both sides need, since merging rebuilds Pages. The Turnstile widget lists both hosts. The old Deno relay and Supabase project no longer exist.

## Commands

```bash
bun install
bun run dev         # Vite dev server on :5173 (host: true)
bun run build
bun run preview
bun run lint        # ESLint flat config (eslint.config.js), with typescript-eslint
bun run typecheck   # vue-tsc --build over tsconfig.app.json and tsconfig.node.json
bun run check       # lint + typecheck + test + build, in that order
bun run test        # Vitest; tests live next to the code as *.test.js
bun run worker:dev  # build, then run the Worker (rooms + dist/) on :8787
bun run cf-types    # regenerate worker/worker-configuration.d.ts after changing wrangler.jsonc
bun run deploy      # build, then wrangler deploy
```

To check a change, run `bun run check`, then test it by hand in `bun run dev`. There is no formatter config. The package is ESM (`"type": "module"`), so config files use `export default`.

For local development run both `bun run dev` and `bun run worker:dev`: Vite proxies `/ws` to the Worker on :8787. The Worker (`wrangler.jsonc`) serves `dist/` as static assets with single-page-app fallback and runs Worker code only for `/ws/*`. Pages the Worker serves itself may always open a room; `ALLOWED_ORIGINS` adds others (the Vite dev server).

## TypeScript migration

The codebase is moving from JS to TypeScript step by step:

- **New code is TypeScript**, strict (`strict`, `noUncheckedIndexedAccess`). The Worker and Durable Object (`worker/`) and code shared with the app (`shared/`) use `tsconfig.worker.json`, with runtime types from `wrangler types`.
- **Done:** `src/pastes/` and `src/utils/`, with their tests. Shared paste types are in `src/pastes/types.ts` (`Paste` is a union of `TextPaste` and `FilePaste`, told apart by `paste_type`). Typed test fakes are in `src/test/fakes.ts`.
- **Components:** all use `<script lang="ts">` with `defineComponent()` and the Options API. A small `setup()` that only calls `inject` is fine.
- `allowJs` is on and `checkJs` is off, so unconverted `.js` and `.vue` files still build but aren't type-checked.
- Import local modules without an extension (`from "../pastes/send"`).
- No `any` and no `// @ts-ignore` to silence errors; fix the type or narrow from `unknown`.
- **TypeScript is pinned to 6.0** because `typescript-eslint` doesn't support 6.1+ or the native TypeScript 7 yet. Upgrade once it does.

## Architecture notes

- **Vue style:** Options API (`data`, `methods`, `emits`), not `<script setup>`. Follow the style of the file you are editing.
- **Where the UI lives:** `src/screens/` (start, room, event and settings screens, with their models and wording next to them) and `src/ui/` (shared parts: `PasteCard`, `Composer`, `WordInput`, `PQr`, icons, and the circuit-board pieces in `ui/board/`). There are no global components.
- **Code highlighting:** the `v-highlightjs` directive (`src/code/highlight.ts`, registered in `main.js`) loads highlight.js core with 21 languages (`src/code/languages.ts`) with a dynamic `import()` the first time code is shown, so it stays out of the first download. Don't import `highlight.js` statically (a test checks). Token colours are `--pd-code-<role>` per theme (`src/design/codeColors.ts`, each tested for 4.5:1 contrast).
- **Path alias:** `@` → `src/`, set in both `vite.config.js` and `tsconfig.app.json`.
- **State:** there is no store. All state lives in `App.vue`, which passes it down with props and receives events back. App owns the room session and `provide`s a getter for it under `PASTE_CHANNEL` (`src/room/channel.ts`); components that send `inject` it in a small `setup()`. Don't put it on `window`.
- **Paste logic lives in `src/pastes/`**, as plain modules with tests next to them. Keep components thin and put behaviour here:
  - `selection.ts`: the one list of picked files/images, skipping any single file over the limit and preview URLs that are freed on remove/clear.
  - `build.ts`: builds outgoing pastes (rejects empty text, `crypto.randomUUID()` ids, real MIME type, `file_size` in bytes).
  - `types.ts`: `SendResult` is what a send returns (`"sent"`, `"empty"`, `"not-connected"`, `"no-peers"`, `"too-big"`, `"full"`, `"failed"`, and for events `"ended"`, `"rate-limited"`, `"not-allowed"`); `Composer` (`src/ui/Composer.vue`) shows a few words for each and keeps the draft when nothing was sent.
  - `incoming.ts`: `readIncomingPaste` validates every received paste and copies only known fields. Never render a received paste without it, and never trust a sender's `file_url`.
  - `list.ts` (used by `src/timeline/timeline.ts`, which also keeps this device's own pastes): received pastes, newest first, de-duplicated by id, capped at `MAX_KEPT_PASTES`, with blob URLs freed when a paste leaves. Blobs get `safeBlobType` (`blobType.ts`), never the sender's MIME type: only display-only image/audio/video/PDF types are kept, everything else (HTML, SVG, …) is `application/octet-stream`, because a blob URL runs with the app's origin.
  - `fileKind.ts`: a file's kind (video, audio, pdf, code, sheet, archive, font, …) from its extension, then MIME type, and its icon. Display only.
  - Previews (`src/ui/preview/FilePreview.vue`): video/audio players (waveform), the start of code/text files, CSV/TSV tables, zip listings, font samples, SVG only inside `<img>` (a separate image/svg+xml copy), and a PDF's first page with pdf.js (`preview/pdf.ts`, only loaded with `import()`). Text is read capped (1 MB); nothing is opened as a page. SVG/HEIC images arrive as files, since their blobs can't be shown safely.
  - `limits.ts`: `MAX_SEND_BYTES` (100 MB per image or file, not per batch) and `MAX_KEPT_PASTES` (rooms). An event's list keeps its plan's `maxPosts` instead (`timeline.setMax`), and each room or event starts with an empty list.
- **Tests:** Vitest with `@vue/test-utils` (jsdom). Component tests find elements by `data-test` attributes; keep them when changing templates. Work test-first.
- **Rooms** (`src/room/`, `shared/`, `worker/`):
  - `shared/phrase.ts`: names for rooms and events: 1 to 6 words, any characters but `# / ? % \`, case-insensitive and NFKC-folded. `normalizePhrase` gives the form links carry (`#gdg-ke-2027-speaker1`, old four-word links still work); `phraseId("room", name)` is the 16-byte base64url hash the room WebSocket uses (`/ws/<id>`), so the server never sees a name. `shared/roomCode.ts`: `newRoomCode()` for random names (four BIP-39 words).
  - Names are typed in `src/ui/WordInput.vue` (one box per word; space, dash or Enter ends a word; Enter on an empty box submits; pasting a name or link fills it).
  - `shared/signaling.ts`: message types plus `parseClientMessage` (in the room) and `parseServerMessage` (in the app). Both sides validate everything they receive.
  - `worker/roomLogic.ts`: the room rules (join/leave, signals only to a peer in the same room, 8 peers, rate limit), tested without Cloudflare. `worker/index.ts` adapts them to the Hibernation API. `worker/room.e2e.test.ts` runs the real Worker in workerd and needs `dist/` (so `check` builds first).
  - `src/room/connection.ts`: the room WebSocket: joins, tracks peers, passes signals, reconnects with backoff (counting `attempt`; `retryNow()` skips the wait). A browser can't read the HTTP status of a refused WebSocket, so the Worker refuses by accepting and closing at once with `CLOSE_NOT_ALLOWED` (4003, origin) or `CLOSE_TOO_MANY` (4029, `ROOM_LIMITER`) from `shared/closeCodes.ts`; both connections then show status `refused` and stop retrying until Try now. (EventRoom's own 4403/4404/4410/4429 come after an error message and are separate.)
  - Device identity (`shared/deviceId.ts`, `src/room/deviceKey.ts`): each browser tab keeps a secret 32-byte key in `sessionStorage` and sends it in `join`; the Room uses `deviceIdFor(key, room)` (SHA-256 of both, 22 characters; the room is the Durable Object id) as the device's id, so a device keeps its id (and avatar colour) across reconnects and reloads, nobody can claim another's id without its key, and the same tab has unrelated ids in different rooms. The key never goes to other devices. A second join with the same id replaces the old connection, which is closed with `CLOSE_REPLACED` (4009) without a `peer-left`; that tab (a duplicated tab) renews its key and rejoins as a new device. A `peer-joined` for a device already listed makes the app drop and rebuild its direct link to it. Joins without a key keep a random id.
  - `src/room/mesh.ts`: one `RTCPeerConnection` and data channel per other device. The device with the lower id makes the offer; every signal is checked with `parseSignal`; the offerer retries after a failure. It uses the STUN/TURN servers from the room's `welcome` (Cloudflare's public STUN if there are none).
  - `src/room/session.ts`: joins the connection and the mesh into the `PasteChannel` that App provides.
- **Events** (`src/events/`, `worker/event.ts`, `worker/eventLogic.ts`, `worker/eventFiles.ts`, `shared/event*.ts`, `shared/plans.ts`):
  - Links: `#event=<eventId>.<key>[.<hostToken>]`. The key and host token never leave the `#fragment`; the `EventRoom` stores only `hashToken(hostToken)`.
  - **Named events** (the host picks 1-6 words, `shared/phrase.ts`): id = `phraseId("event", name)`, key = PBKDF2 of the name in the browser (`src/events/nameKey.ts`), host token still random. Attendee link `#e=<name>`; host link `#event=<id>.<key>.<hostToken>&n=<name>` (`src/events/links.ts`; `resolveEventLink` reads both, async). Server paths put `n/` before a named event's id (`/ws/event/n/<id>`, `/api/events/n/<id>/files/…`, admin delete), and its Durable Object is `named:<id>`, so a chosen id never reaches a random event. `POST /api/events {eventId}` answers 409 ("Name in use") while the name's event exists; the name is free again once that event has expired, unless an admin took it down (`takenDown` is kept for good).
  - Posts are AES-256-GCM JSON (`src/events/crypto.ts`). Files are sealed in 1 MiB chunks bound to file, index and "last" (`src/events/fileCrypto.ts`), uploaded through the Worker to R2 multipart in 8-chunk parts. Decrypted posts and files still go through `readIncomingPaste`.
  - Every limit comes from `shared/plans.ts` via the event's `plan`; don't hardcode limits elsewhere.
  - Expiry: a Durable Object alarm at `expiresAt` deletes posts, file records and `events/<id>/` in R2 (marking the event expired *first*), and every request also checks `expiresAt`.
  - Abuse: Turnstile on `POST /api/events` (refused off localhost without `TURNSTILE_SECRET`), `EVENT_LIMITER`, the report `mailto:` (`REPORT_EMAIL`, a secret so the address stays out of the repo; event id only), and `POST /api/admin/events/[n/]<id>/delete` with `ADMIN_TOKEN` (the report names the event that way). `/api/config` gives the app only public values.
  - The Worker forwards only exact file routes to `EventRoom`; it accepts WebSockets only on `/ws/event/<id>`.
  - **File storage is optional.** Without the `EVENT_FILES` R2 binding (left out of `wrangler.jsonc` until R2 is enabled), the welcome says `files: "live"`: the host sends the sealed file in 64 KB binary frames over the event WebSocket (`shared/liveFrames.ts`), the `EventRoom` relays them to who is connected (`onEventFrame`: host only, live only, own rate limit, byte cap) and stores nothing. Late joiners see "Shared live, not kept". The e2e tests add a local R2 binding for the stored-file tests and run a second Worker without it.
- **Nearby** (`worker/near.ts`, `src/room/nearby.ts`, plan in `docs/nearby-plan.md`): devices on one network meet without a room name, like Snapdrop. Opened with `#nearby` (reserved: a room called just "nearby" can't be opened by link), the start screen's Nearby button or `?do=nearby`.
  - Worker: `/ws/near` groups by `CF-Connecting-IP` (IPv4 whole, IPv6 by /64) into the `Room` Durable Object `near:<HMAC(network, NEAR_SALT)>`; the address is never stored. Needs the secret `NEAR_SALT` (localhost uses a development salt; elsewhere without it the socket is refused with 4003). The router marks the request `X-PD-Near: 1` (and strips that header from room requests); a marked connection never gets TURN credentials.
  - App: each tab appears as a random "Adjective Animal" (`pd-near-name` in sessionStorage), never the device name, and renaming isn't sent. Nearby isn't saved as the last room. `RoomScreen`'s `nearby` mode hides pastes (and board activity) from a device until you Allow it (Block hides it for good); the bytes still arrive before you choose. The Auto-allow switch (`pd-near-auto` in localStorage, off by default, cleared by Settings' forget) shows every device without asking; blocked devices stay hidden. Names can be copied, so each request and "You appear as" show `nearbyCode` (the first 4 characters of the device id, which only that tab's key can claim).
- **TURN** (`worker/turn.ts`): when a device joins, the room adds `iceServers` to its `welcome`: Cloudflare STUN plus TURN with 24-hour credentials from Cloudflare Realtime, cached in the room's storage (deleted when the room empties). Only devices that have joined a room get credentials; there is no public `/turn` endpoint. Needs the Worker secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (`wrangler secret put`; locally in `.dev.vars`, which is git-ignored and must never be committed). Without them rooms hand out STUN only. Room connections are also limited to 30 a minute per IP address by the `ROOM_LIMITER` rate-limiting binding (`wrangler.jsonc`), because each one can receive credentials; WAF rate-limiting rules don't work on `workers.dev`.
- **Transfer** (`src/transfer/`): the data-channel protocol (§4 of the review doc). `protocol.ts`: JSON control messages and binary chunk frames (16-byte id, 4-byte sequence, up to 64 KB). `send.ts`: chunks with `bufferedAmount` flow control. `receive.ts`: chunks must arrive in order and add up to the announced size, at most 4 files at once per device; the result still goes through `readIncomingPaste`. Test fakes: `src/test/dataChannel.ts`, `src/test/webrtc.ts` (a fake `RTCPeerConnection` that really connects two meshes).
- **Look and theming:** one circuit-board / terminal look on every platform, feed first (the board is a side rail or a thin strip). `src/design/theme.ts` turns the settings (themes `mono`, `phosphor`, `amber`, `paper`, `hue`; light/dark) into `--pd-*` CSS variables, applied by `applyTheme.ts`. Shared CSS: `base.css` (reset, `.sr-only`), `board.css`, `controls.css` (keycaps, DIP switches), `cuts.css` (`pd-cut`: modals with the top-left and bottom-right corners cut off; give them `background-color`, not `background`). Square corners, no shadows, no idle motion; use the `--pd-*` variables, not hardcoded colours. Fonts are bundled (`@fontsource-variable`); there is no Tailwind.

## Gotchas

- Open pasted links with `linkUrl` from `src/utils/index.ts` (adds `https://`, allows only http(s)); never pass paste text to `window.open` or `href` directly. There are no link previews and the app contacts no third-party site; keep it that way. The one exception is Cloudflare's Turnstile script, loaded only when someone clicks "Host an event".
- Use `formatBytes` from `src/utils/index.ts`; don't copy it into components. Icons come from `src/ui/icons.ts` through `PIcon`.
- Installable app (PWA), hand-written, no plugin (don't add `vite-plugin-pwa` or import `virtual:pwa-register`):
  - `public/site.webmanifest`: fixed `id: "/"` (never change it: a new id is a new app), icons (`any`, `maskable`, `monochrome`; drawn from `design-src/icon*.svg` with `rsvg-convert`), `screenshots` for Chrome's richer install sheet, shortcuts (`?do=new-room`, `?do=host-event`), `share_target`, `file_handlers`, `launch_handler`. `src/manifest.test.ts` checks Chrome's rules.
  - `src/pwa/sw.ts` is the service worker, built into `dist/sw.js` by `scripts/serviceWorker.ts` (its own `tsconfig.sw.json`). It keeps only the app's own files (`swRoutes.ts`: never `/ws`, `/api`, Turnstile or other sites), serves pages network first with navigation preload, and waits for the person: `updates.ts` shows "Update ready · Reload" (`UpdateNotice.vue`). Only registered in the built app.
  - Installing: `install.ts` picks `navigator.install()`, then `beforeinstallprompt`, then Safari's steps (`InstallSteps.vue`: iPhone/iPad Add to Home Screen, Mac Add to Dock). `installer.ts` (`appInstaller()`, created in `main.js` before mount). The room suggests it after the first paste (`InstallNudge.vue`; after "Not now" it rests 30 days, after two it stops); Settings › App always has the row.
  - Sharing in: the worker takes the POST to `/share` (`share.ts`: checked and capped), keeps it in the `pd-share` cache and opens `/?share=<id>`; App takes it (deleting it), rejoins the last room and puts it in the composer (`Composer`'s `prefill`). Files opened with Paste Deck come through `launchQueue`.
  - `public/_headers`: `no-cache` for `sw.js`, the page and the manifest; `index.html` paints the saved theme colour (`pd-paint`) before the app loads.
- Do not commit `.env*` files or new keys.
