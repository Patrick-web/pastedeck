# Research 03: analogous apps

**Status:** Phase 0 research, December 2026. Feeds the guidelines (Phase 1) and prototypes (Phase 2).
**Question:** how do apps that do the same jobs as Paste Deck handle them, and what should we copy or avoid?
**Read with:** [00-framing.md](../00-framing.md) (workflows W1–W9, decisions in §9).

**Apps studied:** Apple AirDrop and NameDrop, Google Quick Share (Android and Windows), LocalSend (open source, read from its source), PairDrop/Snapdrop (open source web app, read from its source), KDE Connect, Telegram, WhatsApp, iMessage, Slido, Mentimeter, Kahoot, Wormhole and Firefox Send.

**Evidence levels.** Labels in quotes come from official docs or app source. Things marked *(observed)* are common knowledge about the shipped UI that I couldn't find in an official document; treat them as unverified. **No app publishes measured timings** for pairing or transfer feedback, so this doc has none.

**Paste Deck constraints that filter everything below:** web/PWA only (no Bluetooth, no NFC, no local-network scanning, no Wi-Fi Direct); no third-party requests; nothing stored for rooms (no inbox, both devices online); 8 devices per room; event content is the only stored content.

---

## 1. Discovering and pairing devices

| App | First time | Repeat | Code / QR | Notes |
|---|---|---|---|---|
| **AirDrop** | Nearby devices just appear in the share sheet. Unknown people: receiver sets "Everyone for 10 Minutes". iOS/macOS 26.2+: an unknown sender needs an **AirDrop code** that the receiver gets with "Get AirDrop Code" and **reads aloud** [1][2] | Contacts and same-account devices appear automatically; same-account transfers are **auto-accepted**. A code-verified person stays in "Other Known" for **30 days** [1][2] | Spoken code (26.2+) | iOS 17+: hold phones close to start a transfer [3] |
| **NameDrop** | Hold phones a few cm apart; choose what to share. **Cancel by moving apart or locking** [4] | n/a | none | Pure proximity gesture |
| **Quick Share** | Sender taps a nearby device; receiver may need to open **Receive** mode, which makes it visible "only while that screen is open". **"Use QR code"** connects a device that scans it [5] | "Your devices" (same account) are visible even with screen off and **auto-accepted** [5][6] | QR for one session; a **PIN** may show on both screens to compare [6] | Visibility "Everyone for 10 minutes" reverts by itself [5] |
| **LocalSend** | Same Wi-Fi: devices appear under "Nearby devices", with "Search devices" to rescan. Fallback "Manual sending" by IP or "Hashtag" (last octet) [7] | "Favorites"; "Quick Save for Favorites" auto-accepts them [7] | Short `#id` shown big on the Receive tab; "Verify" compares icons/text on both screens [7] | Random alias "Adjective Fruit" ("Cute Tomato") [7] |
| **PairDrop** | Same network: automatic. Otherwise "Temporary Public Room": "Input this room ID on another device", **5-letter code or QR** [8][9] | "Pair Devices Permanently" by **6-digit key or QR**; paired devices find each other on any network; "Edit Paired Devices" / "Unpair" [8][9] | Both. Clicking the QR copies the link [9] | "Pairing two web browser tabs is impossible"; "Rate limit reached. Wait 10 seconds and try again." [9] |
| **KDE Connect** | Both apps list each other on the LAN; one requests pairing, the other accepts a prompt [10] | Paired devices are remembered and reconnect | "Add devices by IP" fallback [10] | Pair once, then it's ambient |
| **Slido / Menti / Kahoot** | Type a short code at a fixed address, or scan the QR [11][12][13] | n/a (one event) | Menti: the numeric code renews after **48 h idle**, but the QR and link never change [12] | Kahoot optional "2-Step Join": copy a tile pattern from the host screen [13] |

**Takeaways.** Every app has a "visible to strangers for a short time" mode and an "always visible to my own things" mode. The web apps that can't scan the network (PairDrop public rooms) use exactly Paste Deck's model: a short code plus a QR. Apple and Quick Share now add a **code read aloud or compared** when strangers pair. That's the same job our four words do.

## 2. Showing who's present

| App | Representation | Device type | Connection state | Empty state |
|---|---|---|---|---|
| **AirDrop** | Circular avatars (contact photo or initials) in a row in the share sheet, with name and device under it *(observed)* | Under the name ("iPhone", "MacBook Pro") *(observed)* | Not shown; a failed device just doesn't appear | "No people found" style hint *(observed)* |
| **Quick Share** | List of nearby devices by name [5] | Icon per type *(observed)* | Not shown | Hint to put the other device in Receive [5] |
| **LocalSend** | List tiles: big device-type icon (46 px), alias, `#id`, info button that opens "Device Details" [7] | Phone/desktop/web/server icons [7] | Details page has per-channel "Works / Not tested / Failed / Not seen" [7] | "Please ensure that the desired target is also on the same Wi-Fi network." [7] |
| **PairDrop** | Round icon per peer in a centered cluster, display name ("colour animal", from `unique-names-generator`) plus device name ("Mac Chrome") [9] | Phone / tablet / desktop icon from user agent [9] | Coloured badge per how they're connected: same network, paired, public room; a `ws-peer` class when WebRTC is unavailable and traffic is relayed [9] | Concentric circles animate outward **only while nobody is there**; they stop when the first peer appears. "Open PairDrop on other devices to send files" [9] |
| **PairDrop footer** | "You are known as: [name]" (editable) and "You can be discovered: on this network / by paired devices / in room ABCDE" [9] | | "Traffic is routed through the server if WebRTC is not available." [9] | |
| **Kahoot** | Joined nicknames pop into the lobby on the projector *(observed; help page returned 403)* | none | none | Player count |

**Takeaways.** Self-identity ("You are known as") and how you're reachable are shown as plainly as other people. The radar/ripple motion signals *searching*, and stopping it signals *found*. Relay state is explained in one line, not hidden.

## 3. Choosing a recipient and sending

| App | Recipient model | Gesture |
|---|---|---|
| **AirDrop** | Pick **one** avatar per tap; tap more avatars to send to more people [1] | Share sheet → AirDrop → tap a person. Mac: drag onto a person in the Finder AirDrop window [2] |
| **Quick Share** | Tap one or more devices; on most models extra recipients are **queued**, not parallel [5] | Share → Quick Share → tap device. Windows: drag into the window, "Send with Quick Share" in the context menu [6] |
| **LocalSend** | "Send mode": "Single recipient" (selection clears after) / "Multiple recipients" (selection stays) / "Share via link" [7] | Content first (File, Folder, Media, Text, Paste), then tap a device [7] |
| **PairDrop** | One peer at a time | **Drop files onto a peer** ("Release to send to peer") or onto the background ("Release to select recipient"). "Click to send files or right click to send a message"; mobile "long tap to send a message". "Paste files/text and choose the recipient afterwards" [8][9] |
| **KDE Connect** | One paired device | Right-click → "Send to phone via KDEConnect"; "Open on phone" for links [10] |
| **Messaging apps** | The chat *is* the recipient (group = everyone) | Composer → send |

**Takeaways.** Two orders exist: *content first, then recipient* (share sheets, LocalSend, PairDrop paste) and *recipient first* (PairDrop click on peer). Content first is the norm on mobile. Drag onto a person is the desktop signature. Nobody makes "everyone" a single target except group chats.

## 4. Transfer progress and completion

| App | Progress | Done | Accept / decline |
|---|---|---|---|
| **AirDrop** | Ring fills around the recipient's avatar; "Waiting…" under the name until accepted *(observed; Apple forums use the same labels [14])* | "Sent" under the name *(observed)* | Receiver taps "Accept"; same-account auto-accepts [1][2] |
| **Quick Share** | Notification with status and cancel; "To cancel, select the same device again" [5] | not documented | "Accept" / "Decline"; same account auto-accepts; optional PIN check [5][6] |
| **LocalSend** | "Waiting for response…", then a full progress page: "Total progress (time)", "Files: n / n", "Size: …", "Speed: …/s", remaining time, per-file rows [7] | "Finished", "Finished with error", "Saved in Photos" [7] | "Accept" / "Decline"; "Quick Save" (On / Favorites / Off) skips it, with a warning that "everyone on the local network can send you files" [7] |
| **PairDrop** | **Ring around the peer icon**, plus status text under the name: "Preparing…", "Waiting…", "Transferring…", "Processing…" [9] | Ring clears; "File transfer completed" / "Message transfer completed" [9] | "[name] would like to share" → "Accept" / "Decline"; optional per-device "auto-accept" [9] |
| **WhatsApp** | Circular progress over a blurred thumbnail with a cancel control *(observed)* | One grey tick = sent, two grey = delivered to a device, two blue = read; in groups, two ticks only once **everyone** has it; "Message info" lists per-person delivery [15] | none |
| **Telegram** | as WhatsApp *(observed)* | One check = reached the cloud, two = read [16] | none |
| **iMessage** | Thin bar under the title fills while sending *(observed)* | "Delivered" / "Read" under the last message *(observed)* | none |

**Takeaways.** Progress lives **on the recipient's avatar** in every peer-to-peer app (AirDrop, PairDrop). Status words under the name carry the phase. WhatsApp's "two ticks only when everyone has it" plus a details view is the cleanest model for "sent to everyone". Sounds: PairDrop plays a short "blop" when something arrives [9]; nobody documents a send sound or haptics.

## 5. Receiving

| App | Arrival notice | Where it lands | Per-type preview / primary action |
|---|---|---|---|
| **AirDrop** | System notification / sheet with preview and "Accept" [1] | "Saved in the app it was sent from" (Photos), else Files; Mac: Downloads [2][3] | Photos open in Photos; links open in Safari *(observed)* |
| **Quick Share** | Pop-up "who is sending and what" [5] | Downloads › Quick Share [5][6] | none documented |
| **LocalSend** | Full screen: sender icon (64 px), alias, "wants to send you N files" / "sent you a message:" / "sent you a link:" [7] | Chosen folder or gallery; "History" with "Open file", "Show in folder" [7] | **Text: "Copy". Link: "Open" and "Copy".** Files: "Do you want to open the received file?" [7] |
| **PairDrop** | Sound, tab title "File Received" / "3 Files Received", notification "Message received by [name] - Click to copy", "Link received by [name] - Click to open" [9] | **Auto-downloads**, many files as a ZIP [8] | Images previewed in the dialog; "Download" / "Share"; text: "Message Received" → "Copy" [9] |
| **KDE Connect** | Notification; "Ping!" [10] | Downloads [10] | Links open in the default browser [10] |
| **Telegram Saved Messages** | It's a chat with yourself, synced to all devices [16] | Stays in the chat (cloud) | Inline media, files as rows with icon and size *(observed)* |

**Takeaways.** The **sender's name sits in the arrival copy** ("[name] sent you a link"). **The primary action follows the type:** text → Copy, link → Open, file → Open/Save, image → view. Tab title and a short sound are cheap, web-native arrival signals. Telegram proves a *timeline* of things-to-myself is a familiar mental model, but it relies on storage we don't have.

## 6. Failure and edge states

| Case | Best copy found | Source |
|---|---|---|
| Declined | "The recipient has rejected the request." | LocalSend [7] |
| Recipient busy | "The recipient is busy with another request." | LocalSend [7] |
| Sender cancelled | "The sender has canceled the request." / "Canceled by sender" / "Canceled by receiver" | LocalSend [7] |
| Partial failure | "Finished with error" | LocalSend [7] |
| Peer left | "Selected peer left" | PairDrop [9] |
| Offline / back | "You are offline" / "You are back online" / "Connecting…" / "Connected" | PairDrop [9] |
| Size limit | "Sending files to iOS is only possible up to 200 MB at once" (names the reason) | PairDrop [9] |
| Leaving mid-transfer | "There are unfinished transfers. Are you sure you want to close PairDrop?" plus a wake lock | PairDrop [8][9] |
| Can't find devices | Troubleshoot page: symptom → solution → "Fix automatically" | LocalSend [7] |
| Moved out of range | Transfer silently continues over the internet | AirDrop [3] |
| Wrong code | "Invalid key", "Invalid room ID", rate-limit with a wait time | PairDrop [9] |
| Stuck | AirDrop's endless "Waiting…" is the most common complaint in Apple's forums | [14] |

**Takeaways.** Good copy names **who** did it (sender vs receiver) and **why** (iOS limit). LocalSend's symptom → solution layout is a ready template for W9. AirDrop's "Waiting…" with no timeout and no reason is the anti-pattern.

## 7. Join-by-QR for audiences

| App | Projector | Join screen | Late joiners |
|---|---|---|---|
| **Slido** | Event code and QR both stay visible in Present mode "so participants can join at any point" [11] | slido.com → code | See current polls and questions |
| **Mentimeter** | Join bar with menti.com and code; press **"i"** to bring up instructions and QR at any time [12] | menti.com → code | Join the current slide |
| **Kahoot** | Big PIN + QR in the lobby; names appear as they join *(observed)* | kahoot.it → PIN → nickname (optional generator, up to 3 tries) [13] | Usually allowed mid-game *(observed)* |

**Takeaways.** Two channels at once (short code at a short URL **and** QR), shown **all the time** or one keypress away, not just at the start. A permanent link/QR and a temporary short code are separate things (Menti). A host-side live count or name list gives the speaker confidence that it works.

## 8. Visual and motion signatures

**Worth learning from**
- **Ring around the avatar** for per-recipient progress (AirDrop, PairDrop). One shape for "who" and "how far".
- **Ripples only while searching** (PairDrop stops the canvas the moment a peer appears [9]). Motion tells you something; stillness means done.
- **Proximity glow** (NameDrop [4]). We can't use proximity, but the "two screens light up together" moment can be borrowed for the instant a QR-scanned device joins: both screens react at once.
- **Random friendly names** ("Cute Tomato", colour + animal) make strangers' devices tellable apart and are easy to say aloud [7][9].
- **Status word under the name** ("Waiting…", "Transferring…", "Sent").

**To avoid**
- Ripple/radar animations that **run forever**; they burn battery and suggest searching when nothing is happening.
- Indeterminate "Waiting…" with no timeout or reason (AirDrop [14]).
- Auto-downloading everything and zipping multiple files (PairDrop [8]): fine for files, wrong for text and links, which want Copy/Open.
- A full-screen modal for every arrival (LocalSend receive page): too heavy for a stream of small pastes.
- Hiding relay state entirely (AirDrop, Quick Share); W6 asks us to show it.

---

## Patterns to adopt

| # | Pattern | From | Workflow |
|---|---|---|---|
| A1 | **QR on the device that has the room**, plus the four words big enough to read aloud, plus a copy-link. The QR is the default, the words are the fallback | PairDrop public room, Quick Share "Use QR code", AirDrop codes | W2 |
| A2 | **Both screens react at once when someone joins** (new avatar springs in, ripple stops) | PairDrop canvas, NameDrop glow | W2, W1 |
| A3 | **"You are known as [name]"** with an editable device name, and a generated friendly default ("Amber Otter") | PairDrop footer, LocalSend alias | W2, W6 |
| A4 | **Rejoin last room** as a one-tap button, like "Your devices" or paired devices, but with only the code kept locally | Quick Share "Your devices", PairDrop paired devices, KDE Connect | W1 |
| A5 | **Avatar row = recipient picker.** Default target "Everyone"; tap one avatar to narrow. On desktop, **drop onto an avatar** sends to that device, drop elsewhere sends to everyone | AirDrop, PairDrop drop targets | W3, W6 |
| A6 | **Paste or drop first, then pick a recipient** | PairDrop "Paste files/text and choose the recipient afterwards", LocalSend | W1, W3, W4 |
| A7 | **Progress ring on each recipient's avatar** plus one status word under the name ("Connecting…", "Sending…", "Sent") | AirDrop, PairDrop | W3, W6 |
| A8 | **Delivery like WhatsApp ticks:** a paste to everyone shows "Arrived" only when all devices have it, and a details view lists each device | WhatsApp [15] | W3, W6 |
| A9 | **Arrival names the sender and type** ("Pixel 8 sent a link"), a short sound, and the tab title ("2 new · Paste Deck") while hidden | LocalSend, PairDrop | W5 |
| A10 | **One primary action per type**: text and code → Copy; link → Open (through `linkUrl`); image → View; file → Save | LocalSend receive page, PairDrop notifications | W5, W4 |
| A11 | **No accept/decline** in rooms: joining by code already proves consent, like same-account auto-accept. Keep a "leave room" exit instead | AirDrop/Quick Share same-account, PairDrop auto-accept | W1, W5 |
| A12 | **Failure copy that says who and why**, from the LocalSend/PairDrop list in §6; a **troubleshoot sheet** laid out as symptom → solution for "can't connect" | LocalSend troubleshoot | W9 |
| A13 | **Warn before closing mid-transfer** (`beforeunload`) and hold a **wake lock** during transfers | PairDrop | W3, W9 |
| A14 | **Projector shows the short link + code + QR the whole time**, or one key away ("i" like Menti); a live attendee count for the host | Slido, Mentimeter, Kahoot | W7 |
| A15 | **Show relay state in one plain line** ("Through a relay; slower, still encrypted") | PairDrop footer | W6, W9 |

## Patterns to avoid

| # | Pattern | Why | Workflow |
|---|---|---|---|
| X1 | Bluetooth/NFC/LAN discovery, "bring devices together" gestures | Not possible on the web; a fake "nearby" list would lie | W2 |
| X2 | Endless radar/ripple animation | Battery, and it misreports state; run it only while waiting for the first peer | W2 |
| X3 | Silent "Waiting…" with no timeout | AirDrop's top complaint; always time out with a reason and a next step | W9 |
| X4 | Auto-download every file / ZIP several files | Fills Downloads and breaks Copy/Open for text and links; let the user Save | W5 |
| X5 | Modal for each arrival | Interrupts a stream of pastes; use a timeline row plus a toast | W5 |
| X6 | Sequential queue for multiple recipients (Quick Share) | We already have parallel data channels; show per-avatar progress at once | W6 |
| X7 | A permanent "public room" list or searchable codes | Kahoot deliberately has no public PIN list [13]; rooms are private by code | W2, W7 |
| X8 | Treating "Sent" as "Arrived" | Only the receiver's completed reassembly counts as delivered | W3 |

## Open ideas

| # | Idea | Workflow | Question to settle |
|---|---|---|---|
| O1 | **Verify like AirDrop codes / LocalSend "Verify":** when a stranger joins, show the same two-word or emoji fingerprint on both screens (from the DTLS fingerprints) | W2 | Worth the screen space for U2, or only in device details? |
| O2 | **Join pulse:** both screens play a short shared animation and the joiner's avatar lands in the row; `navigator.vibrate` on Android only | W2 | Does it feel native in the default (non-Signature) skin? |
| O3 | **Tick model on each timeline item** (one tick: sent, two: arrived everywhere) versus words ("Arrived on 3 of 3") | W3, W6 | Ticks are familiar from chat but ambiguous without the details view |
| O4 | **Speak-the-code mode:** a large-type view of the four words for reading across a table, like "Get AirDrop Code" | W2 | Separate view or just a bigger QR screen? |
| O5 | **Late-joiner banner in rooms:** "You joined after 3 pastes were sent; ask them to resend" (rooms keep nothing) | W2, W5 | Can we even know? Peers could announce counts without content |
| O6 | **Presenter "i" key** to toggle a full-screen QR on the projector during a talk | W7 | Fits the host's minimal presenter layout |
| O7 | **Kahoot-style join list on the host screen** ("17 joined", newest names fading in), without showing names on the projector | W7 | Attendees are anonymous today; counts only? |
| O8 | **Single vs multiple send mode** like LocalSend: keep the selection after sending so the same file can go to another device | W6 | Probably unnecessary with "everyone" as the default |

---

## Sources

1. Apple, "How to use AirDrop on iPhone and iPad": https://support.apple.com/en-us/119857
2. Apple, "Use AirDrop on Mac": https://support.apple.com/guide/mac-help/mh35868/mac
3. Apple, iPhone User Guide, "Use AirDrop to send items to nearby Apple devices": https://support.apple.com/guide/iphone/use-airdrop-to-send-items-iphcd8b9f0af/ios
4. Apple, Personal Safety Guide, "Secure NameDrop": https://support.apple.com/guide/personal-safety/ips97e16d3b1/web
5. Google, "Use Quick Share on your Android device": https://support.google.com/android/answer/9286773
6. Google, "Share files between Android & Windows with Quick Share": https://support.google.com/android/answer/13801258
7. LocalSend source: UI strings https://github.com/localsend/localsend/blob/main/app/assets/i18n/en.json, `app/lib/pages/receive_page.dart`, `app/lib/pages/tabs/receive_tab.dart`, `app/lib/widget/list_tile/device_list_tile.dart`; README https://github.com/localsend/localsend
8. PairDrop README: https://github.com/schlagmichdoch/PairDrop
9. PairDrop source: strings https://github.com/schlagmichdoch/PairDrop/blob/master/public/lang/en.json, `public/scripts/ui.js` (peer ring, status, blop sound), `public/scripts/ui-main.js` (`BackgroundCanvas`), `server/peer.js` (names)
10. KDE UserBase, "KDE Connect": https://userbase.kde.org/KDEConnect
11. Slido, "Use Slido with a QR code": https://community.slido.com/setting-up-a-slido-82/use-slido-with-a-qr-code-529 and "Introduce Slido to your audience": https://community.slido.com/presenting-with-slido-33/introduce-slido-to-your-audience-443
12. Mentimeter, "For how long is my voting code valid": https://help.mentimeter.com/en/articles/2780681-for-how-long-is-my-voting-code-valid ; "Share QR code": https://help.mentimeter.com/en/articles/422271-share-qr-code ; University of York guide: https://vle-support.york.ac.uk/other-tools/mentimeter/present/
13. Kahoot, "How to join a Kahoot! game": https://support.kahoot.com/hc/articles/360039890713 ; "2-step Join": https://support.kahoot.com/hc/en-us/articles/35342050693789 (both summarised from search results; direct fetch returned 403)
14. Apple Community, "Airdrop hangs on 'Waiting', never sends": https://discussions.apple.com/thread/251804772
15. WhatsApp Help, check marks: https://faq.whatsapp.com/665923838265756
16. Telegram FAQ: https://telegram.org/faq
17. Wormhole FAQ: https://wormhole.app/faq ; Firefox Send (decommissioned 2020), Mozilla blog: https://blog.mozilla.org/firefox/introducing-firefox-send/ and The Register: https://www.theregister.com/2019/03/13/mozilla_send_/

### Note on link-sharing apps (Wormhole, Firefox Send)

They matter mostly for event mode (W7, W8), which also stores encrypted content for a while. Both encrypt in the browser and put the key in the URL fragment so the server never sees it (Firefox Send [17]; same as our room code and event key). Wormhole keeps files "24 hours" and, above 5 GB, switches to peer-to-peer and says "you'll need to keep the page open until the recipient downloads the files" [17]: a plain statement of the same "both online" rule our rooms have, worth echoing in `no-peers` copy. Firefox Send let the sender pick **expiry by downloads or time** (default one download or one day) and showed it on the link page [17]; for W8, the expiry should be shown as plainly as Send did. I couldn't confirm from official pages whether Wormhole lets the recipient start downloading before the upload finishes.
