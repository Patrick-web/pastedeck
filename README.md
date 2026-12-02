# Paste Deck

Paste Deck is a small web app for storing and sharing text, code, images and files across your devices. Everything you upload is saved in Supabase. Every open client gets new pastes, edits and deletes in real time. You can also **emit** a paste: it goes straight to every connected client through a Socket.IO relay and is never saved.

## Features

- **Four paste types:** text, code (with syntax highlighting from highlight.js), images and files. There is a 100 MB limit per batch of files.
- **Two ways to send a paste:**
  - **Upload** saves the paste to Supabase. It stays there, and every client sees it through Supabase realtime.
  - **Emit** sends the paste over Socket.IO to the peers that are connected right now. It is not saved, and it is gone once the page is reloaded.
- **Live indicator** that shows how many peers are connected to the relay server.
- **Full-text search** over the text of each paste, using Postgres `websearch` with the `english` config.
- **Edit, delete, copy and download** on each paste card.
- **Link previews** for text pastes that are URLs, fetched from `link-preview.deno.dev`.
- **Filter by type** and **infinite scroll** that loads 50 pastes per page.
- **Dark mode and a hue slider** to change the theme. The choice is saved in `localStorage`.
- **Password gate:** a share password is checked against the `share-passwords` table before any pastes are shown.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Vue 3 (Options API SFCs), Vite 2, Tailwind CSS 3, SCSS, animate.css |
| Data, storage and realtime | Supabase (`@supabase/supabase-js` v1) |
| Live relay | Socket.IO server on Deno (`server/server.ts`), deployed at `wss://pastedeck.deno.dev` |

## Getting started

### Requirements

- Node.js and **pnpm**. This repo has a `pnpm-lock.yaml` and an older `yarn.lock`.
- A Supabase project. See the [Supabase setup](#supabase-setup) section below.
- Deno, but only if you want to run the relay server yourself.

### Install and run

```bash
pnpm install
```

Create a `.env.local` file in the project root:

```bash
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_KEY=<your-anon-key>
```

Then:

```bash
pnpm dev       # start the Vite dev server (listens on every network interface)
pnpm build     # build for production into dist/
pnpm preview   # serve the production build
```

### Running the relay server locally

```bash
deno run --allow-net server/server.ts   # listens on port 4000
```

The frontend connects to `wss://pastedeck.deno.dev`, which is hardcoded in `src/App.vue`. To use your own server, change that URL.

## Supabase setup

The app expects these resources in Supabase:

- **Table `pastes`** with these columns: `id`, `created_at`, `paste_type` (`text` | `code` | `image` | `file`), `text_content`, `file_name`, `file_type`, `file_url`, `file_size`, `share_password`. Realtime must be turned on for this table (insert, update and delete). Full-text search must work on `text_content`.
- **Table `share-passwords`** with a `share_password` column.
- **Public storage bucket `paste-files-bucket`** with an `images/` folder and a `files/` folder.

> **Note:** The public storage URL for the original Supabase project (`nulsuzurtwplzkhfzxce`) is hardcoded in `src/supabase/index.js` and `src/components/PasteCard.vue`. If you use your own project, update those URLs.

## Project structure

```
server/server.ts          Deno Socket.IO relay for live (emitted) pastes
src/main.js               App entry; registers global components and highlight.js
src/App.vue               Root component: fetches pastes, pagination, realtime listeners, socket setup
src/supabase/index.js     All Supabase queries and uploads
src/realtime/index.js     Socket emit helper (still a stub)
src/utils/index.js        isLink, formatBytes, debounce, scroll helpers
src/components/
  AuthManager.vue         Password gate
  UploadContainer.vue     Sidebar with type tabs and the Upload/Emit buttons
  uploaders/              Text, Code, Image and File uploaders
  PasteCard.vue           A single paste (copy, download, link preview)
  PasteViewer/Updater/Deleter.vue   Modals to view, edit and delete
  SearchBox.vue           Full-text search
  Settings.vue            Dark mode, hue slider, logout
  LiveIndicator.vue       Number of connected peers
  reusables/              BaseButton, BaseInput, Loaders, ProgressBar
```

## Known limitations

- The password check only gates the UI. After a valid password, the app loads **all** pastes, not only the ones for that password.
- PWA support (`vite-plugin-pwa`) is commented out.
- There are no tests and no linter.
