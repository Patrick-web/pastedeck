# Paste Deck

Paste Deck is a small web app for sending text, code, images and files between your devices. Put your devices in the same **room**, using a four-word code like `maple-river-tiger-cloud` or a link to it, and pastes you **emit** appear on the others. Nothing is stored: rooms disappear when the last device leaves, and a paste is gone once the page is reloaded.

**Live at https://pastedeck.justpatrick.workers.dev** (the old address, `pastedeck.pages.dev`, redirects there).

Version 2 rewrote the app to send pastes peer to peer over WebRTC, with signaling on Cloudflare, and removed the old Supabase storage and Deno relay. [docs/code-review.md](docs/code-review.md) has the review behind it and the roadmap.

## Features

- **Rooms:** create one, or join with its four words or a link. Each device in the room gets an avatar drawn in the browser.
- **Four paste types:** text, code (with syntax highlighting from highlight.js), images and files, up to 100 MB per file.
- **Peer to peer:** pastes go straight from device to device over WebRTC. The server only introduces the devices; it never sees what you send. Incoming files show their progress. When two devices can't reach each other directly (strict firewalls, some mobile networks), the connection goes through Cloudflare's TURN relay, still end-to-end encrypted.
- **Emit** sends the paste to the other devices in your room. It is not saved.
- **Copy and download** on each paste card.
- **Links** open in a new tab; a link pasted without `https://` gets it added.
- **Filter by type.**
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

`bun run deploy` builds and deploys the Worker with Wrangler. It also needs the Worker secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (set once with `bunx wrangler secret put`). The Cloudflare Pages project `pastedeck` still builds `main`, but only to redirect `pastedeck.pages.dev` to the Worker (`scripts/pagesRedirect.ts`, active when `CF_PAGES` is set).

### Rooms in development

To test TURN locally, put a Cloudflare Realtime TURN key in `.dev.vars` (git-ignored): `TURN_KEY_ID=…` and `TURN_KEY_API_TOKEN=…`. Without it, rooms use STUN only.

Run `bun run worker:dev` next to `bun run dev`. The Vite dev server forwards `/ws` to the Worker on port 8787, so open http://localhost:5173, create a room, and open the same link in a second tab.

## Project structure

```
scripts/                  Build helpers (the redirect from the old Pages site)
worker/                   Cloudflare Worker: routing, origin check and the Room Durable Object (TypeScript)
shared/                   Room codes and signaling messages, used by both the Worker and the app
src/main.js               App entry; registers global components and highlight.js
src/App.vue               Root component: the room from the link and the list of received pastes
src/room/                 Room connection, avatars, device name and room links
src/pastes/               Paste logic (TypeScript): types, selection, building, sending, checking incoming pastes, the received list
src/utils/                isLink, formatBytes, fileKind and fileIcon (TypeScript)
src/test/                 Shared test fakes
src/components/
  UploadContainer.vue     Sidebar with type tabs and the Emit button
  uploaders/              Text, Code, Image and File uploaders
  PasteCard.vue           A single paste (copy, download, open link)
  PasteViewer.vue         Modal to view a paste
  Settings.vue            Dark mode and hue slider
  room/                   RoomPicker (create/join) and RoomBar (code, devices, copy link, leave)
  reusables/              BaseButton, BaseInput, Loaders, ProgressBar
```

## Known limitations

- There is no PWA support yet. `public/site.webmanifest` exists, but no service worker is registered.
