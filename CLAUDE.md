# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Paste Deck is a Vue 3 + Vite single-page app for sending text, code, images and files between devices. Nothing is stored. Pastes go through Socket.IO: the relay in `server/server.ts` (Deno, port 4000, deployed at `wss://pastedeck.deno.dev`) rebroadcasts `new-paste` events to every client. Emitted pastes have `live_paste: true`. File and image pastes carry an ArrayBuffer in `file_buffer`, and the receiver turns it into a blob URL.

**v2 is in progress on the `v2` branch:** peer-to-peer only (WebRTC data channels), signaling on Cloudflare (Worker + Durable Object, plain WebSockets), no server storage, and every incoming message validated. Follow the roadmap in `docs/code-review.md` §6. Supabase and the Upload feature are already removed (step 1); do not add server-side storage back.

## Commands

```bash
bun install
bun run dev         # Vite dev server on :5173 (host: true)
bun run build
bun run preview
bun run lint        # ESLint flat config (eslint.config.js)
bun run test        # Vitest; tests live next to the code as *.test.js
bun run worker:dev  # build, then serve dist/ through the Worker on :8787
bun run deploy      # build, then wrangler deploy
deno run --allow-net server/server.ts   # local relay server
```

To check a change, run `bun run lint`, `bun run test` and `bun run build`, then test it by hand in `bun run dev`. There is no formatter config. The package is ESM (`"type": "module"`), so config files use `export default`.

The Worker (`wrangler.jsonc`) currently only serves `dist/` as static assets with single-page-app fallback. Step 4 adds the signaling Worker code and the `Room` Durable Object.

## Architecture notes

- **Vue style:** Options API (`data`, `methods`, `emits`), not `<script setup>`. Follow the style of the file you are editing.
- **Global components** registered in `main.js`: `BaseInput`, `BaseButton`, `Loader`.
- **Path alias:** `@` → `src/`, set in both `vite.config.js` and `jsconfig.json`.
- **State:** there is no store. All state lives in `App.vue`, which passes it down with props and receives events back. The socket is kept on `window.socket`, which the uploaders use to emit.
- **Uploaders** (`src/components/uploaders/*`) each expose an `emit*()` method that sends over the socket. `UploadContainer.vue` calls it through `$refs`, based on the active tab (`text` | `code` | `images` | `files`).
- **Theming:** CSS variables in `App.vue` (`--base-hue`, `--base-color`, …) are exposed as Tailwind colors in `tailwind.config.js` (`bg-app-bg`, `bg-btn-color`, and so on). Dark mode toggles the `.darkOn` class on `.app`. Use these theme tokens, not hardcoded colors.

## Gotchas

- The socket.io client is imported from a CDN URL in `App.vue`, not from npm. The `socket.io` npm dependency is the server package and the frontend does not use it.
- `formatBytes` exists in `src/utils/index.js` and in `FileUploader.vue`. Use the one from utils.
- The server event name `client-disconneted` is misspelled. The client listens for the same misspelling, so rename both or neither.
- `vite-plugin-pwa` has been removed. Do not import `virtual:pwa-register`.
- Do not commit `.env*` files or new keys.
