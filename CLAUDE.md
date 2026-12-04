# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

Paste Deck is a Vue 3 + Vite single-page app for sharing text, code, images and files between devices. It has two data paths:

1. **Persistent:** Supabase. The `pastes` table holds pastes and the `paste-files-bucket` storage bucket holds images and files. `App.vue` subscribes to realtime INSERT, UPDATE and DELETE on `pastes`.
2. **Ephemeral:** Socket.IO. The relay in `server/server.ts` (Deno, port 4000, deployed at `wss://pastedeck.deno.dev`) rebroadcasts `new-paste` events to every client. Emitted pastes have `live_paste: true` and are never stored. File and image pastes carry an ArrayBuffer in `file_buffer`, and the receiver turns it into a blob URL.

## Commands

```bash
bun install
bun run dev     # Vite dev server (host: true)
bun run build
bun run preview
deno run --allow-net server/server.ts   # local relay server
```

There are no tests, no linter and no formatter config. To check a change, run `bun run build` and test it by hand in `bun run dev`.

## Environment

The app needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`, read in `src/supabase/index.js`. Put them in `.env.local`, which git ignores. `.stackblitzrc` has the anon key for StackBlitz.

## Architecture notes

- **Vue style:** Options API (`data`, `methods`, `emits`), not `<script setup>`. Follow the style of the file you are editing.
- **Global components** registered in `main.js`: `BaseInput`, `BaseButton`, `Loader`.
- **Path alias:** `@` → `src/`, set in both `vite.config.js` and `jsconfig.json`.
- **State:** there is no store. All state lives in `App.vue`, which passes it down with props and receives events back. The socket is kept on `window.socket`, which the uploaders use to emit.
- **Supabase access** goes through `src/supabase/index.js`. Add new queries there instead of calling `supabase` inline. The one exception today is `PasteCard.vue`, which downloads files directly.
- **Supabase JS is v1** (`.from(...).on('INSERT', ...).subscribe()`, `data.Key` on storage upload). Do not write v2 API calls (`channel()`, `postgres_changes`) unless you are upgrading the whole client.
- **Uploaders** (`src/components/uploaders/*`) each expose an `upload*()` method (Supabase) and an `emit*()` method (socket). `UploadContainer.vue` calls them through `$refs`, based on the active tab (`text` | `code` | `images` | `files`).
- **Pagination:** `getPages()` splits the count into ranges of 50. `App.vue` adds the next page when the user scrolls within 400px of the bottom of the list.
- **Theming:** CSS variables in `App.vue` (`--base-hue`, `--base-color`, …) are exposed as Tailwind colors in `tailwind.config.js` (`bg-app-bg`, `bg-btn-color`, and so on). Dark mode toggles the `.darkOn` class on `.app`. Use these theme tokens, not hardcoded colors.

## Gotchas

- The Supabase project ref `nulsuzurtwplzkhfzxce` is hardcoded in the public file URLs in `src/supabase/index.js` and `PasteCard.vue`. Changing projects means updating both files.
- The socket.io client is imported from a CDN URL in `App.vue`, not from npm. The `socket.io` npm dependency is the server package and the frontend does not use it.
- Supabase errors come back as `{ data, error }`. Note that the image and file insert code destructures `nerror`, which is always `undefined`. That is an existing bug.
- `formatBytes` exists in `src/utils/index.js`, in `src/supabase/index.js` and in `FileUploader.vue`. Use the one from utils.
- The server event name `client-disconneted` is misspelled. The client listens for the same misspelling, so rename both or neither.
- The PWA plugin is commented out in `main.js`. Do not import `virtual:pwa-register`.
- Do not commit `.env*` files or new keys.
