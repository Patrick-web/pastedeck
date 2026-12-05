# Nearby: test-first plan

Goal: open Paste Deck on devices on the same network, tap **Nearby**, and they appear on each other's
screens with no words or codes (like Snapdrop). Research and trade-offs: `docs/local-mode.md`.
Every step below starts with a failing test, then the code to pass it.

## Decisions for version 1

- **Grouping by network.** The Worker groups devices by the public address their connection comes
  from (`CF-Connecting-IP`): IPv4 whole, IPv6 by its /64. It never stores or forwards the address,
  only an HMAC of it with a secret salt (`NEAR_SALT`), so the id can't be turned back into an IP.
- **Reuse the room.** A neighbourhood is a `Room` Durable Object named `near:<hmac>`, reached at
  `/ws/near`. Same signaling, same mesh, same feed and composer as a room, same cap (8 others).
  Neighbourhoods get **no TURN credentials** (strangers on a café IP can't spend them; devices on one
  network connect directly).
- **Opt-in.** Nothing is visible to anyone until you open Nearby (`#nearby`, a button on the start
  screen, and a home-screen shortcut). Leaving Nearby disconnects.
- **Random names.** In Nearby you appear as a random "Adjective Animal" (kept per tab), never your
  device name. Your device type icon still shows.
- **Ask before showing.** Pastes from a nearby device stay hidden behind "Amber Fox wants to send you
  2 things · Allow · Block" until you allow that device. Block hides them and everything it sends
  later. (The bytes still arrive before you choose; a protocol-level offer/accept is a later step.)
- **Name clash.** `#nearby` is reserved: a room called just "nearby" can no longer be opened by link.

## Steps

1. **Network id (Worker).** `worker/near.ts`
   - Tests: IPv4 kept whole; `::ffff:1.2.3.4` is IPv4; IPv6 cut to /64 with `::` expanded and case
     folded (two addresses in one /64 match, different /64s don't); junk is rejected; the id is
     16 bytes base64url, the same for the same network and salt, different for another salt or
     network, and never contains the address.
2. **Route `/ws/near` (Worker).** `worker/http.ts`
   - Tests: same address → same Durable Object `near:<id>`; another network → another; two IPv6
     addresses in one /64 → same; wrong origin refused (4003); not a WebSocket → 426; the room rate
     limit applies; no salt off localhost → refused (4003, "Nearby isn't set up here"); on
     localhost a development salt is used; the forwarded request is marked as a neighbourhood
     (`X-PD-Near: 1`) and a mark sent by a browser to an ordinary room is removed.
3. **No TURN in neighbourhoods (Durable Object).** `worker/index.ts`
   - e2e test (real workerd): two sockets from one address on `/ws/near` see each other, and their
     `welcome` has no `iceServers`; a socket from another address doesn't see them.
4. **App: names and links.** `src/room/nearby.ts`, `src/room/location.ts`, `src/pwa/launch.ts`
   - Tests: `#nearby` (any case) is Nearby, other hashes aren't; Nearby's socket URL is `/ws/near`
     on the page's host; random names are "Adjective Animal", kept for the tab; the `?do=nearby`
     shortcut opens Nearby.
5. **App: open and leave Nearby.** `src/App.vue`
   - Tests: `#nearby` opens a session on `/ws/near` with the random name (not the device name);
     it isn't saved as the last room; leaving closes it.
6. **Start screen.** `src/screens/start/RoomPicker.vue`
   - Tests: a Nearby button that opens Nearby.
7. **Nearby screen.** `src/screens/RoomScreen.vue` (+ a small `NearbyRequest` card)
   - Tests: the title says Nearby and "You appear as …"; no room words or room QR; Add device
     explains "open Paste Deck on the same Wi-Fi and tap Nearby" with a QR of `/#nearby`; pastes
     from a device you haven't allowed are hidden behind a request card naming the device and how
     many things; Allow shows them and later ones; Block hides them and later ones; your own pastes
     always show; ordinary rooms are unchanged.
8. **Manifest shortcut.** `public/site.webmanifest` + `src/manifest.test.ts`: a "Nearby" shortcut.
9. **Check by hand.** `bun run check`, then the dev Worker + Vite: three tabs on this machine
   (one phone-sized) open Nearby and appear on each other's boards without codes; a paste waits
   behind Allow; Block works; a tab in an ordinary room doesn't see them.
10. **Ship.** PR with this plan. The Worker needs `NEAR_SALT` (`wrangler secret put NEAR_SALT`) and
    `bun run deploy` before the Pages app offers Nearby; both need the owner's go-ahead.
