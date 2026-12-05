<template>
  <section class="pairing" :class="{ small }" data-test="pairing" aria-labelledby="pair-title">
    <PQr class="qr-slot" data-test="pair-qr" :value="link" :label="`QR code to join ${words.join(' ')}`" />
    <div class="text">
      <h2 id="pair-title">Add a device</h2>
      <p class="hint">Scan, or type:</p>
      <p class="words" data-test="pair-words" :aria-label="words.join(' ')">
        <span v-for="(w, i) in words" :key="i">{{ w }}</span>
      </p>
      <p class="waiting" role="status" data-test="pair-status"><span class="dot" aria-hidden="true"></span>{{ others ? `${others + 1} devices here` : "Waiting…" }}</p>
      <div class="actions">
        <button type="button" class="btn primary" data-test="share-link" @click="share">{{ shareLabel }}</button>
        <button type="button" class="btn" data-test="copy-words" @click="copyWords">{{ copyLabel }}</button>
      </div>
    </div>
  </section>
</template>

<script lang="ts">
/**
 * How another device joins: a QR code drawn locally, the room's name as words, and
 * Share link (the system share sheet, else copy) / Copy words (joined by spaces).
 * Props: `code` (the normalized name, gdg-ke-2027-speaker1), `small` (inside a dialog or the drawing),
 * `others` (how many other devices are already here: "Waiting…" while none).
 */
import { defineComponent } from "vue";
import { phraseLink, phraseWords } from "../../shared/phrase";
import PQr from "./PQr.vue";

type Done = "" | "copied" | "failed";

export default defineComponent({
  components: { PQr },
  props: {
    code: { type: String, required: true },
    small: { type: Boolean, default: false },
    others: { type: Number, default: 0 },
  },
  data: () => ({ linkDone: "" as Done, wordsDone: "" as Done }),
  computed: {
    words(): string[] {
      return phraseWords(this.code);
    },
    link(): string {
      return phraseLink(location.origin, this.code);
    },
    shareLabel(): string {
      return this.linkDone === "copied" ? "Link copied" : this.linkDone === "failed" ? "Couldn't copy" : "Share link";
    },
    copyLabel(): string {
      return this.wordsDone === "copied" ? "Copied" : this.wordsDone === "failed" ? "Couldn't copy" : "Copy words";
    },
  },
  methods: {
    async share() {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: "Paste Deck room", url: this.link });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      this.linkDone = await this.copy(this.link);
      setTimeout(() => (this.linkDone = ""), 2000);
    },
    async copyWords() {
      this.wordsDone = await this.copy(this.words.join(" "));
      setTimeout(() => (this.wordsDone = ""), 2000);
    },
    async copy(text: string): Promise<Done> {
      try {
        await navigator.clipboard.writeText(text);
        return "copied";
      } catch {
        return "failed";
      }
    },
  },
});
</script>

<style scoped>
.pairing {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
  padding: 20px var(--pd-size-margin, 16px);
  margin: auto;
  max-width: 520px;
}
/* The chip holds its pins and label inside this slot; the white well is 84% of it. */
.qr-slot {
  width: min(240px, 66vw);
  flex: none;
}
.small .qr-slot {
  width: min(200px, 56vw);
}
h2 {
  margin: 0 0 2px;
  font-size: var(--pd-type-title-size, 22px);
  line-height: var(--pd-type-title-line, 28px);
  font-weight: 700;
}
.hint {
  margin: 0;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size, 13px);
}
/* The name's words as something to read and type, not to press: typed text in sunken boxes,
   so they never look like the filled Share link button below. */
.words {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin: 12px 0;
  font-family: var(--pd-font-mono);
  font-size: calc(var(--pd-type-title-size, 22px) * 0.8);
  font-weight: 600;
  letter-spacing: 0.02em;
}
.words span {
  padding: 3px 8px;
  background: var(--pd-color-surface-sunken);
  border: 1px dashed var(--pd-color-border-strong);
  color: var(--pd-color-text);
}
.waiting {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.dot {
  width: 8px;
  height: 8px;
  background: var(--pd-color-text);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.btn {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-weight: 600;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
@container room (min-width: 700px) {
  .pairing:not(.small) {
    flex-direction: row;
    text-align: left;
    max-width: 720px;
    gap: 40px;
  }
  .pairing:not(.small) .words,
  .pairing:not(.small) .actions {
    justify-content: flex-start;
  }
}
.words span {
  text-transform: capitalize;
}
</style>
