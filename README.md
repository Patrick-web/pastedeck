# Paste Deck

Paste Deck is a small web app for sending text, code, images and files between your devices. Put your devices in the same **room**, using a four-word code like `maple-river-tiger-cloud` or a link to it, and pastes you **emit** appear on the others. Nothing is stored: rooms disappear when the last device leaves, and a paste is gone once the page is reloaded.

**Events** are for sharing with an audience: one host posts, attendees join by QR code and get everything posted so far. Event posts and files are encrypted in the host's browser and kept only for a limited time (see below).

**Live at https://pastedeck.pages.dev**, installable as an app on phones and computers (the `workers.dev` address redirects there).

Version 2 rewrote the app to send pastes peer to peer over WebRTC, with signaling on Cloudflare, and removed the old Supabase storage and Deno relay. [docs/code-review.md](docs/code-review.md) has the review behind it and the roadmap.

## Features

- **Rooms:** create one, or join with its four words or a link. Each device in the room gets an avatar drawn in the browser.
- **Four paste types:** text, code (with syntax highlighting from highlight.js), images and files, up to 100 MB per file.
- **Peer to peer:** pastes go straight from device to device over WebRTC. The server only introduces the devices; it never sees what you send. Incoming files show their progress. When two devices can't reach each other directly (strict firewalls, some mobile networks), the connection goes through Cloudflare's TURN relay, still end-to-end encrypted.
- **Emit** sends the paste to the other devices in your room. It is not saved.
- **Copy and download** on each paste card.
- **Links** open in a new tab; a link pasted without `https://` gets it added.
- **Filter by type.**
- **Events:** host an event and show its QR code; attendees see every post, even if they join late, and download files.
  - Encrypted in the host's browser with a key that is only in the link, so the server stores data it can't read.
  - Deleted 24 hours after the host ends the event, after 7 days at most, or straight away with Delete now.
  - Limits per event: 100 MB per file, 500 MB in all, 200 attendees, 500 posts.
  - Without file storage (R2), files are shared **live**: they go to the attendees connected at that moment (up to 25 MB each) and aren't kept. Text and links keep their history either way.
  - Creating an event goes through a Turnstile bot check. Attendees can report an event by email. See the [acceptable-use rules](public/acceptable-use.html).
- **Dark mode and a hue slider** to change the theme. The choice is saved in `localStorage`.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Vue 3 (Options API SFCs), Vite 8, Tailwind CSS 3, SCSS, animate.css |
| Hosting and rooms | Cloudflare Worker serving the Vite build, and a `Room` Durable Object per room code over plain WebSockets (`wrangler.jsonc`, `worker/`) |
| Tooling | Bun, TypeScript 6 (migration in progress), ESLint (flat config with `eslint-plugin-vue` and `typescript-eslint`), Vitest |

## Getting started

### Requirements

- **Bun** (the lockfile is `bun.lock`).

### Install and run

```bash
bun install
bun run dev         # Vite dev server on http://localhost:5173 (listens on every network interface)
bun run build       # build for production into dist/
bun run preview     # serve the production build
bun run lint        # ESLint
bun run typecheck   # vue-tsc
bun run check       # lint, typecheck, build and test
bun run test        # Vitest (test:watch to keep it running)
bun run worker:dev  # build, then run the Worker (rooms + dist/) on http://localhost:8787
bun run cf-types    # regenerate Worker types after changing wrangler.jsonc
bun run deploy      # build, then wrangler deploy (needs a Cloudflare login)
```

### Deploying

`bun run deploy` builds and deploys the Worker with Wrangler. It also needs the Worker secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (set once with `bunx wrangler secret put`). Event mode also needs the secrets `TURNSTILE_SECRET`, `ADMIN_TOKEN` and `REPORT_EMAIL`, and the var `TURNSTILE_SITE_KEY`. Stored event files also need R2 (the bucket `pastedeck-events` and the `r2_buckets` binding in `wrangler.jsonc`); without it, files are shared live only. The checklist is in [docs/code-review.md §7.7](docs/code-review.md). The main address is `pastedeck.pages.dev`: the Cloudflare Pages project `pastedeck` builds `main` and serves the app, and its Functions (`functions/`) pass `/ws/*` and `/api/*` to the Worker through the service binding `PASTEDECK` set on the Pages project. Pages on the Worker's `workers.dev` address redirect to `pastedeck.pages.dev`, so everyone installs the same app.

### Rooms in development

To test TURN locally, put a Cloudflare Realtime TURN key in `.dev.vars` (git-ignored): `TURN_KEY_ID=…` and `TURN_KEY_API_TOKEN=…`. Without it, rooms use STUN only.

Run `bun run worker:dev` next to `bun run dev`. The Vite dev server forwards `/ws` and `/api` to the Worker on port 8787, so open http://localhost:5173, create a room, and open the same link in a second tab. Events work locally too: without a Turnstile secret there's no bot check on localhost. `wrangler.jsonc` has no R2 binding, so files are shared live; uncomment `r2_buckets` to try stored files (Miniflare provides R2 locally).

To take down an event: `curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" https://pastedeck.justpatrick.workers.dev/api/admin/events/<event id>/delete`.

## Project structure

```
scripts/                  Build helpers (the redirect from the old Pages site)
worker/                   Cloudflare Worker: routing, origin check, the Room and EventRoom Durable Objects (TypeScript)
shared/                   Room codes, signaling and event messages, event ids, file chunk sizes and plans, used by both the Worker and the app
src/main.js               App entry; registers global components and highlight.js
src/App.vue               Root component: the room from the link and the list of received pastes
src/room/                 Room connection, avatars, device name and room links
src/events/               Event links, creation, connection, encryption, file upload/download, Turnstile
src/pastes/               Paste logic (TypeScript): types, selection, building, sending, checking incoming pastes, the received list
src/utils/                isLink, formatBytes, fileKind and fileIcon (TypeScript)
src/test/                 Shared test fakes
src/components/
  UploadContainer.vue     Sidebar with type tabs and the Emit button
  uploaders/              Text, Code, Image and File uploaders
  PasteCard.vue           A single paste (copy, download, open link)
  PasteViewer.vue         Modal to view a paste
  Settings.vue            Dark mode and hue slider
  room/                   RoomPicker (create/join/host) and RoomBar (code, devices, copy link, leave)
  event/                  EventBar (status, QR code, end/delete, report) and EventFiles (downloads)
  reusables/              BaseButton, BaseInput, Loaders, ProgressBar
```

## Known limitations

- Installable (PWA): opens offline, asks to install after the first paste, and takes shares from other apps on Android and desktop Chromium. iOS has no share target, so there you open the app and pick.
