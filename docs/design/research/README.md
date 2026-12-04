> **Note (2026-12-04):** the platform-native direction researched here (native skins per platform) was dropped; Paste Deck now has one circuit-board look everywhere. See [the guidelines](../guidelines/README.md). This research stays as history.

# Phase 0 research

The raw material for the UI rework. Read [the framing](../00-framing.md) first.

| Doc | What it is |
|---|---|
| [01 State inventory](01-state-inventory.md) | Every state, limit, failure and message in the code today (cited `file:line` at `0c1964d`), statecharts, and what the framing needs that doesn't exist yet. |
| [02 Platform reference](02-platform-reference.md) | Numbers from Apple's HIG, Material 3 Expressive, macOS and Fluent: type, layout, motion, colour, feedback; PWA capabilities per platform; detection; the uncanny valley. |
| [03 Analogues](03-analogues.md) | How AirDrop, Quick Share, LocalSend, PairDrop, messaging apps and audience tools handle pairing, presence, sending, progress, receiving, failure and join-by-QR. |
| [04 Fixtures](04-fixtures.md) | Difficult real-world content to design and test against, in `src/design/fixtures.ts` and `bun scripts/designFixtures.ts`. |

Marks used: **[F]** fact from code, **[A]** assumption, **(U)** unverified, *(observed)* from observation, not documentation.
