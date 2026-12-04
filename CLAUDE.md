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
bun run lint        # ESLint flat config (eslint.config.js), with typescript-eslint
bun run typecheck   # vue-tsc --build over tsconfig.app.json and tsconfig.node.json
bun run check       # lint + typecheck + test + build, in that order
bun run test        # Vitest; tests live next to the code as *.test.js
bun run worker:dev  # build, then serve dist/ through the Worker on :8787
bun run deploy      # build, then wrangler deploy
deno run --allow-net server/server.ts   # local relay server
```

To check a change, run `bun run check`, then test it by hand in `bun run dev`. There is no formatter config. The package is ESM (`"type": "module"`), so config files use `export default`.

The Worker (`wrangler.jsonc`) currently only serves `dist/` as static assets with single-page-app fallback. Step 4 adds the signaling Worker code and the `Room` Durable Object.

## TypeScript migration

The codebase is moving from JS to TypeScript step by step:

- **New code is TypeScript**, strict (`strict`, `noUncheckedIndexedAccess`). That includes the Worker and Durable Object in step 4 (they get their own `tsconfig.worker.json`).
- **Done:** `src/pastes/` and `src/utils/`, with their tests. Shared paste types are in `src/pastes/types.ts` (`Paste` is a union of `TextPaste` and `FilePaste`, told apart by `paste_type`). Typed test fakes are in `src/test/fakes.ts`.
- **Components:** still plain `<script>`. When you change one, switch it to `<script lang="ts">` with `defineComponent()`; keep the Options API. Components rewritten in step 5 move to `<script setup lang="ts">` then.
- `allowJs` is on and `checkJs` is off, so unconverted `.js` and `.vue` files still build but aren't type-checked.
- Import local modules without an extension (`from "../pastes/send"`).
- No `any` and no `// @ts-ignore` to silence errors; fix the type or narrow from `unknown`.
- **TypeScript is pinned to 6.0** because `typescript-eslint` doesn't support 6.1+ or the native TypeScript 7 yet. Upgrade once it does.

## Architecture notes

- **Vue style:** Options API (`data`, `methods`, `emits`), not `<script setup>`. Follow the style of the file you are editing.
- **Global components** registered in `main.js`: `BaseInput`, `BaseButton`, `Loader`.
- **Path alias:** `@` → `src/`, set in both `vite.config.js` and `tsconfig.app.json`.
- **State:** there is no store. All state lives in `App.vue`, which passes it down with props and receives events back. The socket is kept on `window.socket`, which the uploaders use to emit.
- **Paste logic lives in `src/pastes/`**, as plain modules with tests next to them. Keep components thin and put behaviour here:
  - `selection.js`: the one list of picked files/images, with size-limit skipping and preview URLs that are freed on remove/clear.
  - `build.js`: builds outgoing pastes (rejects empty text, `crypto.randomUUID()` ids, real MIME type, `file_size` in bytes).
  - `send.js`: `sendPaste` / `sendFiles`, which return `"sent"`, `"empty"` or `"not-connected"` instead of letting Socket.IO buffer silently.
  - `incoming.js`: `readIncomingPaste` validates every received paste and copies only known fields. Never render a received paste without it, and never trust a sender's `file_url`.
  - `list.js`: received pastes, newest first, de-duplicated by id, capped at `MAX_KEPT_PASTES`, with blob URLs freed when a paste leaves.
  - `limits.js`: `MAX_SEND_BYTES` (one limit for images and files) and `MAX_KEPT_PASTES`.
- **Uploaders** (`src/components/uploaders/*`) each expose an async `emit*()` method that returns one of those results. `UploadContainer.vue` calls it through `$refs`, based on the active tab (`text` | `code` | `images` | `files`), and shows the result.
- **Tests:** Vitest with `@vue/test-utils` (jsdom). Component tests find elements by `data-test` attributes; keep them when changing templates. Work test-first.
- **Relay URL:** in development the app connects to `http://localhost:4000` (run `deno run -A server/server.ts`); production builds use `wss://pastedeck.deno.dev`.
- **Theming:** CSS variables in `App.vue` (`--base-hue`, `--base-color`, …) are exposed as Tailwind colors in `tailwind.config.js` (`bg-app-bg`, `bg-btn-color`, and so on). Dark mode toggles the `.darkOn` class on `.app`. Use these theme tokens, not hardcoded colors.

## Gotchas

- The socket.io client is imported from a CDN URL in `App.vue`, not from npm. The `socket.io` npm dependency is the server package and the frontend does not use it.
- Use `formatBytes` from `src/utils/index.js` and `fileIcon` from `src/utils/fileIcon.js` (by extension, via `fileKind.js`). Don't copy them into components.
- The server event name `client-disconneted` is misspelled. The client listens for the same misspelling, so rename both or neither.
- `vite-plugin-pwa` has been removed. Do not import `virtual:pwa-register`.
- Do not commit `.env*` files or new keys.
