# Local mode: seeing nearby devices without typing words

Research note, 2026-12-05. Question: can Paste Deck work like LocalSend or Snapdrop/PairDrop, where devices on the same network find each other on their own?

## Summary and recommendation

**What a browser cannot do.** A web page cannot see the local network. It has no UDP, no multicast and no mDNS, so it can't announce itself the way LocalSend does. Chrome's Direct Sockets API can do multicast, but only in Isolated Web Apps, which are installed apps and in practice only on ChromeOS ([Chrome docs][ds]). Web Bluetooth only works in the "Central" role: a page can connect to a gadget but can't advertise itself, so two phones can't find each other this way ([spec][wb]). Working with no internet at all isn't realistic either, because a browser can't run a server for other devices.

**What a browser can do, and what every web "AirDrop" does.** The signaling server groups devices by the **public IP address** their connection comes from. Devices behind the same home router share one IPv4 address, so they land in the same group and see each other. Snapdrop, PairDrop and LocalSend's own web client all work this way ([Snapdrop][sd-server], [PairDrop][pd-peer], [LocalSend server][ls-ip]). After that, WebRTC usually connects the two devices directly over the LAN.

**Recommendation.** Build it in three parts, in this order:

1. **"My devices" (pair once, remember).** Scan a QR code once. Both devices then store a private random room name and rejoin it on their own, on any network. This reuses the room code we already have, works where IP grouping fails (phone on mobile data, IPv6 mismatch), and has no privacy cost. It is the most reliable win.
2. **"Nearby", opt-in.** A new "neighbourhood" Durable Object, keyed by a salted hash of the public IP (or the IPv6 /64). It uses random friendly names, connects only when someone sends, asks before receiving, and never uses TURN.
3. **"On your network" badge.** Read the connection path from `getStats()` and show whether a link is local, direct over the internet, or relayed.

Expect IP grouping to fail some of the time: carrier NAT puts strangers together, IPv4/IPv6 splits keep your own devices apart, and VPNs hide them. Present Nearby as a convenience, with rooms and "My devices" as the fallback.

## How the others do it

**Snapdrop.** Each IP address is its own room, read from the first `X-Forwarded-For` entry. Only loopback is normalised, and IPv6 addresses are used whole. Every device gets a random "colour + animal" name, seeded from its id, plus a device label from the user agent ([server/index.js][sd-server]). Because a full IPv6 address is unique per device, two IPv6 devices on the same Wi-Fi don't see each other. The project's own PR notes that grouping by IP breaks under CGNAT and IPv6 ([snapdrop#558][sd-558]).

**PairDrop** (a Snapdrop fork). It has three kinds of room ([ws-server.js][pd-ws]):
- **IP rooms.** The address is read from `cf-connecting-ip`, then `x-forwarded-for`, then the socket. Private and loopback addresses are folded into one room. An option, `IPV6_LOCALIZE`, cuts IPv6 to its first N groups; 4 means the /64 ([peer.js][pd-peer], [host-your-own][pd-host]).
- **Paired devices.** A 6-digit code or QR code joins both devices to a room named by a 256-character secret. Each device remembers it, so they find each other again on any network.
- **Public rooms.** A 5-letter code, like our rooms.

PairDrop's own FAQ and issues show the problems:
- TURN is needed across networks ([FAQ][pd-faq]); VPNs often block WebRTC ([host-your-own][pd-host]).
- Firefox's hiding of local addresses (mDNS) stopped some devices seeing each other until a user switched it off ([PairDrop#352][pd-352]).
- The maintainer says outright that users must trust the server ([PairDrop#461][pd-461]).

**LocalSend.** Native apps announce themselves by UDP multicast to `224.0.0.167:53317` and reply over HTTP(S) on port 53317. If multicast fails, they fall back to an HTTP scan of the subnet. Sending is a REST exchange (`prepare-upload`, then accept or decline, then `upload`), with an optional PIN ([protocol][ls-proto]). None of this works from a web page. The LocalSend **web** client ([localsend/web][ls-web]) uses WebRTC plus a signaling server ([server/][ls-server]). That server groups by IP too: a whole IPv4 address, or the IPv6 /64. It allows 10 connections per group and 1,000 requests per group per hour by default ([ip.rs][ls-ip], `ws_controller.rs`).

**Why the web can't reach LAN devices directly.** Chrome's Local Network Access prompt (Chrome 142) gates a public page's `fetch`, WebSocket and WebTransport calls to private addresses ([Chrome blog][lna], [guide][lna-guide]). The blog said WebRTC would be gated "soon"; I could not confirm whether it is now (**unverified**). Even with the prompt, there is no way to *discover* devices: you can only reach an address you already know.

## Does the WebRTC link actually stay on the LAN?

Usually, yes. ICE ranks candidate pairs by priority, so host↔host beats server-reflexive, which beats relay. Offering TURN doesn't change that unless `iceTransportPolicy: "relay"` is set, and our mesh leaves it at the default.

Browsers hide local IPs behind random `<uuid>.local` names. The other browser has to resolve them with mDNS on the LAN. If that fails (guest Wi-Fi, client isolation, corporate networks that block multicast), ICE falls back to peer-reflexive candidates found during the checks, NAT hairpinning, or TURN ([mDNS ICE draft][mdns]). So "same network" can still end up relayed.

To show the user which path a link uses: in `getStats()`, take the `transport` report's `selectedCandidatePairId`, then look up that pair's `localCandidateId`/`remoteCandidateId` and read their `candidateType` ([MDN][mdn-pair]):
- host or prflx on both ends → **on your network**
- srflx → **direct over the internet**
- relay → **relayed**

`src/room/mesh.ts` already calls `getStats()` in `checkRelay`/`isRelayed`. This would extend that from "relayed or not" to three states.

## Proposed design for Paste Deck

### Server

- New route `GET /ws/near` in `worker/http.ts`, behind the same origin check and `ROOM_LIMITER`.
- Read `CF-Connecting-IP`; Cloudflare sets it at the edge, so it can't be spoofed the way Snapdrop's `X-Forwarded-For` can ([CF headers][cf-headers]). Normalise it:
  - strip `::ffff:` from IPv4-mapped addresses;
  - keep IPv4 whole;
  - cut IPv6 to its /64 (what LocalSend does).
- Neighbourhood id = `HMAC-SHA256(NEAR_SALT, "v4:" + addr | "v6:" + prefix)`, cut to 16 bytes of base64url. **Use a secret salt, not a plain hash.** There are only about 4 billion IPv4 addresses, so an unsalted hash, including `idFromName(ip)`, can be reversed by brute force. With the salt, nothing that maps back to an IP is stored anywhere.
- New Durable Object class `Neighbourhood` (migration v3, Durable Object name `near:<id>`). It reuses `roomLogic.ts`, with a higher cap and no `iceServers` in `welcome`, so neighbours never get TURN credentials. Strangers then can't burn TURN, and a link to a "neighbour" that can't connect directly simply fails. Hibernating WebSockets keep idle presence free of duration charges.
- **Cost.** One request per connection, plus incoming messages billed at 20:1. Paid plan: 1M requests a month included, then $0.15 per million ([DO pricing][do-price]). Presence traffic is tiny.
- **Cap.** About 16–20 devices per neighbourhood. Above that, the app says "Busy network: use a room" instead of listing everyone. This is our answer to the café and campus case.

**IPv4/IPv6 split (dual stack).** A laptop may reach Cloudflare over IPv6 while a phone on the same Wi-Fi uses IPv4. They then hash to different neighbourhoods. A possible fix:
- the app asks for a signed "neighbourhood ticket" from an IPv4-only and an IPv6-only hostname;
- it joins up to two neighbourhoods.

This needs a custom domain. I could not verify that Cloudflare lets one proxied hostname answer only A or only AAAA (the IPv6 compatibility setting looks zone-wide), so treat this as **unverified**. Cloudflare's Pseudo IPv4 doesn't help: it hashes each IPv6 address on its own ([Pseudo IPv4][cf-pseudo]). For version 1, accept the split, and point people to "My devices" when they can't see a device.

### Client

- `src/room/connection.ts` takes a `/ws/near` URL; the protocol is otherwise unchanged.
- `mesh.ts` gets a **lazy mode**: no peer connection until one side wants to send. This avoids a full mesh with strangers, and nobody learns your connection details unless you send to them. Strangers behind the same public IP already share your public IP, and local IPs are hidden by mDNS.
- A **"may I send?" step** in the transfer protocol (`src/transfer/protocol.ts`): send `offer {kind, name, size}`, then wait for `accept` or `decline`, then send chunks. Rooms keep receiving automatically; Nearby always asks. Everything received still goes through `readIncomingPaste`.
- **"Remember this device".** After an accepted transfer, or from a QR code (we have `PQr`), both devices store one random room name in `localStorage` as "My devices" and auto-join it on start. Today the app is in one room at a time, so staying in "My devices", Nearby and a typed room together means holding several sessions. That is the biggest client change.

### UI (copied from the others)

- A **"Visible to nearby devices"** switch, off by default. It is only on while the app is open, and turns itself off after about 30 minutes idle.
- **Random friendly names**, adjective + animal, from the device key (Snapdrop/PairDrop). Show the device kind icon. Never show the user-agent model ("Sam's iPhone").
- **Drop on a device to send**, the Snapdrop gesture. Nearby devices appear as chips on the board rail, next to "My devices".
- An **accept sheet** for incoming offers ("Amber Fox wants to send a photo, 2.1 MB"), and a **path badge** on each link.
- Honest empty states: "Nobody nearby. On mobile data, or a different Wi-Fi band? Pair with a QR code."

### Privacy and abuse

- Anyone behind the same public IP who has the switch on can see your random name and kind. That means a whole café, campus, hotel or carrier NAT, and carriers can put hundreds of users behind one address ([Cloudflare on CGNAT][cf-cgn]). Opt-in, random names and the size cap keep this small.
- Ask-before-receive stops someone pushing files onto you. Add a per-sender rate limit on offers, and "Block" for the session.
- No TURN for neighbours, no storage, and the IP is only ever held as an HMAC.
- The trust model is the same as PairDrop's: the signaling server could lie about who is who. Pairing by QR is the strong path.

### Rough effort (test-first, in steps)

1. Show the connection path in `mesh.ts`, with a badge. **~0.5 day.**
2. Add the offer/accept step to the transfer protocol, behind an option. **~1 day.**
3. "My devices": pair by QR, store the room, auto-join, and hold more than one session in `App.vue`/session. **~2–3 days.**
4. Server: IP normalising, HMAC, `/ws/near`, the `Neighbourhood` Durable Object, migration, the `NEAR_SALT` secret, and an e2e test. **~1.5 days.**
5. Client: the Nearby switch, friendly names, lazy mesh, accept sheet, and the "busy network" state. **~2–3 days.**
6. Dual-stack tickets on a custom domain (optional, after checking DNS). **~1–2 days.**

## Risks and open questions

- How often IP grouping fails for real users (IPv6 split, VPN, mobile data) can't be known up front. Log only counts (devices per neighbourhood, path types), never IPs.
- Whether Chrome's Local Network Access ends up prompting for WebRTC host candidates. If it does, LAN links may need a prompt (**unverified**).
- Safari's and Firefox's mDNS behaviour on iOS and on corporate networks (**unverified**; PairDrop#352 suggests Firefox has trouble).
- Whether the neighbourhood cap should be lower.
- **Offline local mode.** With the app already cached, two devices on a network with no internet could swap the WebRTC offer and answer by scanning QR codes back and forth: no server, with mDNS resolving local names on the LAN. It's clumsy and the codes are large (**unverified**, and it depends on a service worker caching the app). It's an experiment, not a feature.

## Sources

- Snapdrop server: https://github.com/RobinLinus/snapdrop/blob/master/server/index.js ; PR #558: https://github.com/RobinLinus/snapdrop/pull/558
- PairDrop ws-server.js: https://github.com/schlagmichdoch/PairDrop/blob/master/server/ws-server.js ; peer.js: https://github.com/schlagmichdoch/PairDrop/blob/master/server/peer.js
- PairDrop host-your-own (IPV6_LOCALIZE, WS fallback): https://github.com/schlagmichdoch/PairDrop/blob/master/docs/host-your-own.md ; FAQ: https://github.com/schlagmichdoch/PairDrop/blob/master/docs/faq.md
- PairDrop issues #352, #424, #461: https://github.com/schlagmichdoch/PairDrop/issues/352 , /424 , /461
- LocalSend protocol: https://github.com/localsend/protocol ; web client: https://github.com/localsend/web ; signaling server: https://github.com/localsend/localsend/tree/main/server
- Chrome Local Network Access: https://developer.chrome.com/blog/local-network-access ; https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access
- Direct Sockets (IWA only): https://developer.chrome.com/docs/iwa/direct-sockets
- Web Bluetooth spec (Central role only): https://webbluetoothcg.github.io/web-bluetooth/
- mDNS ICE candidates draft: https://datatracker.ietf.org/doc/html/draft-ietf-mmusic-mdns-ice-candidates
- MDN RTCIceCandidatePairStats: https://developer.mozilla.org/en-US/docs/Web/API/RTCIceCandidatePairStats
- Cloudflare HTTP headers: https://developers.cloudflare.com/fundamentals/reference/http-headers/ ; Pseudo IPv4: https://developers.cloudflare.com/network/pseudo-ipv4/
- Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Cloudflare on CGNAT: https://blog.cloudflare.com/detecting-cgn-to-reduce-collateral-damage/

[ds]: https://developer.chrome.com/docs/iwa/direct-sockets
[wb]: https://webbluetoothcg.github.io/web-bluetooth/
[sd-server]: https://github.com/RobinLinus/snapdrop/blob/master/server/index.js
[sd-558]: https://github.com/RobinLinus/snapdrop/pull/558
[pd-ws]: https://github.com/schlagmichdoch/PairDrop/blob/master/server/ws-server.js
[pd-peer]: https://github.com/schlagmichdoch/PairDrop/blob/master/server/peer.js
[pd-host]: https://github.com/schlagmichdoch/PairDrop/blob/master/docs/host-your-own.md
[pd-faq]: https://github.com/schlagmichdoch/PairDrop/blob/master/docs/faq.md
[pd-352]: https://github.com/schlagmichdoch/PairDrop/issues/352
[pd-461]: https://github.com/schlagmichdoch/PairDrop/issues/461
[ls-proto]: https://github.com/localsend/protocol
[ls-web]: https://github.com/localsend/web
[ls-server]: https://github.com/localsend/localsend/tree/main/server
[ls-ip]: https://github.com/localsend/localsend/blob/main/server/src/util/ip.rs
[lna]: https://developer.chrome.com/blog/local-network-access
[lna-guide]: https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access
[mdns]: https://datatracker.ietf.org/doc/html/draft-ietf-mmusic-mdns-ice-candidates
[mdn-pair]: https://developer.mozilla.org/en-US/docs/Web/API/RTCIceCandidatePairStats
[cf-headers]: https://developers.cloudflare.com/fundamentals/reference/http-headers/
[cf-pseudo]: https://developers.cloudflare.com/network/pseudo-ipv4/
[do-price]: https://developers.cloudflare.com/durable-objects/platform/pricing/
[cf-cgn]: https://blog.cloudflare.com/detecting-cgn-to-reduce-collateral-damage/
