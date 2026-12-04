# Design fixtures: difficult real-world content

**Purpose:** design and test every preview, card, composer and transfer state against content people actually paste, not "Lorem ipsum" and a single nice photo. Part of Phase 0 of the UI rework ([framing](../00-framing.md)).

| What | Where | How |
|---|---|---|
| Text pastes (27) | `src/design/fixtures.ts` (`TEXT_FIXTURES`) | Import it in prototypes and component tests. `src/design/fixtures.test.ts` checks every one passes `readIncomingPaste` unchanged. |
| Files and images (about 30) | `design-fixtures/`, git-ignored | `bun scripts/designFixtures.ts`. Takes about 10 s and writes about 235 MB, mostly the two size-limit files. HEIC needs macOS `sips` and video needs `ffmpeg`; both are skipped with a note if missing. |

Each fixture says **why** it exists. If a design can't handle one, the design changes, not the fixture.

## Text

| Kind | Fixtures | What they test |
|---|---|---|
| Plain | one line, one-time code, paragraphs, postal address, only whitespace | Card sizing for very short and long content; preserved line breaks; a visible placeholder for "looks empty" |
| Links | 400-character tracking URL, bare domain, prose with several links, email and phone | Truncating in the middle and showing the domain; each link tappable on its own; `linkUrl` allows only http(s) today, so `mailto:`/`tel:` is a decision |
| Code | TypeScript, Python mixing tabs and spaces, stack trace, pretty JSON, shell with quotes, diff, 30 KB minified one-liner | Exact whitespace; no smart quotes anywhere; language detection; long lines; highlighting must not freeze the page |
| Markdown | formatted notes, table plus code fence | The allowed formatting subset (framing §9, Q7) and how it looks on a narrow phone |
| International | emoji with joiners, Arabic and Hebrew mixed with English, Chinese/Japanese/Korean, stacked combining marks | Grapheme-safe truncation; `dir="auto"` per paste; fonts without downloads; clipping |
| Large | 1.5 MB minified JSON, 20,000-line log | Send progress for text; a lazy or virtualised viewer; a "too long to highlight" fallback; search |
| Hostile | HTML/script/markdown injection, hidden bidirectional controls (Trojan Source), very long unbroken string | Nothing executes or loads; hidden characters are revealed in code; layout never widens |

## Files and images

| Group | Files | What they test |
|---|---|---|
| Images | landscape photo 1600×1067, tall screenshot 390×8000, panorama 8000×500, 16×16 icon, transparent PNG, HEIC photo, **SVG containing a script and a remote image** | Aspect-ratio handling in cards and the viewer; transparency on light and dark themes; HEIC isn't viewable in Chrome/Firefox, so it needs a fallback; **SVG must only be shown through `<img>`, never inline**, so the script and remote image never run or load |
| Video and audio | 720p MP4 with sound (12 s), portrait 1080×1920 MOV (5 s), WAV tone (3 s) | Poster frame, duration, inline player controls per platform, portrait framing |
| Documents and data | one-page PDF, ZIP (with a UTF-8 name inside), 5,000-row CSV, Markdown file, Vue file | Which types get a real preview (PDF page, CSV table, code highlighted by extension) and which get an icon and "Save" |
| Names | no extension, empty file, `invoice.pdf.exe`, Arabic name, emoji name, 250-character name | Icon fallback; 0-byte handling; **show the real last extension** (a double extension is a common trick); right-to-left names; truncation keeps the extension visible |
| Size | 25 MB, exactly `MAX_SEND_BYTES` (100,000,000 bytes), one byte over | Progress over seconds rather than milliseconds; the limit is exact; `too-big` is caught **before** sending, with a clear message |
| Many | `many/`: 40 small text files | Selecting many at once; the receiver handles at most 4 at the same time (`src/transfer/receive.ts`), so queued files need a state; combined progress |

## Findings while building these

1. **Text size limits differ by path.** Rooms cap text at 200 KB on both ends (`MAX_CONTROL_BYTES` in `src/transfer/protocol.ts`, checked by `fitsInMessage` when sending and `parseControl` when receiving), so the 1.5 MB JSON fixture is refused with `too-big`. Only `readIncomingPaste` has no text limit. The composer should offer "Send as file" above 200 KB (see `guidelines/components/composer.md`). *(Corrected: an earlier version said text had no limit at all.)*
2. **`linkUrl` allows only http(s).** Email addresses and phone numbers in pastes aren't tappable today. Adding `mailto:` and `tel:` is a small decision for Phase 1.
3. **SVG files are images** by MIME type (`image/svg+xml`). Any preview that inlines SVG markup would run peer-supplied script. The guidelines must say: render images only through `<img>` with a blob URL.
4. **HEIC** is what iPhones send by default when sharing a file (Photos often converts to JPEG, but not always). Chrome and Firefox can't display it, so the receiver needs a "can't preview, save to open" state.
