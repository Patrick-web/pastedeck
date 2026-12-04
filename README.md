# Paste Deck

Paste Deck is a small web app for sending text, code, images and files between your devices. When you **emit** a paste, it goes to every connected client through a Socket.IO relay. Nothing is stored: a paste is gone once the page is reloaded.

> **v2 in progress.** This branch is being rewritten to send pastes peer to peer over WebRTC, with signaling on Cloudflare. Supabase storage and the Upload feature have been removed. See [docs/code-review.md](docs/code-review.md) for the plan.

## Features

- **Four paste types:** text, code (with syntax highlighting from highlight.js), images and files. There is a 100 MB limit per batch of files.
- **Emit** sends the paste over Socket.IO to the peers that are connected right now. It is not saved.
- **Live indicator** that shows how many peers are connected to the relay server.
- **Copy and download** on each paste card.
- **Link previews** for text pastes that are URLs, fetched from `link-preview.deno.dev`.
- **Filter by type.**
- **Dark mode and a hue slider** to change the theme. The choice is saved in `localStorage`.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Vue 3 (Options API SFCs), Vite 8, Tailwind CSS 3, SCSS, animate.css |
| Hosting | Cloudflare Worker serving the Vite build as static assets (`wrangler.jsonc`) |
| Tooling | Bun, TypeScript 6 (migration in progress), ESLint (flat config with `eslint-plugin-vue` and `typescript-eslint`), Vitest |
| Live relay | Socket.IO server on Deno (`server/server.ts`), deployed at `wss://pastedeck.deno.dev` |

## Getting started

### Requirements

- **Bun** (the lockfile is `bun.lock`).
- Deno, but only if you want to run the relay server yourself.

### Install and run

```bash
bun install
bun run dev         # Vite dev server on http://localhost:5173 (listens on every network interface)
bun run build       # build for production into dist/
bun run preview     # serve the production build
bun run lint        # ESLint
bun run typecheck   # vue-tsc
bun run check       # lint, typecheck, test and build
bun run test        # Vitest (test:watch to keep it running)
bun run worker:dev  # build, then serve dist/ through the Worker on http://localhost:8787
bun run deploy      # build, then wrangler deploy (needs a Cloudflare login)
```

### Running the relay server locally

```bash
deno run --allow-net server/server.ts   # listens on port 4000
```

In development (`bun run dev`) the frontend connects to this local relay on port 4000. Production builds connect to `wss://pastedeck.deno.dev`, set in `src/App.vue`.

## Project structure

```
server/server.ts          Deno Socket.IO relay for live (emitted) pastes
src/main.js               App entry; registers global components and highlight.js
src/App.vue               Root component: socket setup and the list of received pastes
src/pastes/               Paste logic (TypeScript): types, selection, building, sending, checking incoming pastes, the received list
src/utils/                isLink, formatBytes, fileKind and fileIcon (TypeScript)
src/test/                 Shared test fakes
src/components/
  UploadContainer.vue     Sidebar with type tabs and the Emit button
  uploaders/              Text, Code, Image and File uploaders
  PasteCard.vue           A single paste (copy, download, link preview)
  PasteViewer.vue         Modal to view a paste
  Settings.vue            Dark mode and hue slider
  LiveIndicator.vue       Number of connected peers
  reusables/              BaseButton, BaseInput, Loaders, ProgressBar
```

## Known limitations

- Every emitted paste goes to **every** visitor connected to the relay. There are no rooms yet (v2 step 4).
- There is no PWA support yet. `public/site.webmanifest` exists, but no service worker is registered.
- Test coverage is minimal (only `src/utils`).
