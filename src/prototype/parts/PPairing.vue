<template>
  <section class="pairing" :class="{ small }" aria-labelledby="pair-title">
    <div class="qr" v-html="qrSvg" role="img" :aria-label="`QR code to join ${words.join(' ')}`"></div>
    <div class="text">
      <h2 id="pair-title">Add another device</h2>
      <p class="hint">Scan this with its camera, or open Paste Deck on it and type:</p>
      <p class="words" :aria-label="words.join(' ')">
        <span v-for="w in words" :key="w">{{ w }}</span>
      </p>
      <p class="waiting" role="status"><span class="dot"></span> Waiting for another device to join…</p>
      <div class="actions">
        <button type="button" class="btn">Share link</button>
        <button type="button" class="btn quiet">Copy words</button>
      </div>
    </div>
  </section>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import QRCode from "qrcode";

export default defineComponent({
  props: {
    code: { type: String, required: true },
    small: { type: Boolean, default: false },
  },
  data: () => ({ qrSvg: "" }),
  computed: {
    words(): string[] {
      return this.code.split("-");
    },
  },
  async mounted() {
    // Generated locally from our own link: no third party sees the room code.
    this.qrSvg = await QRCode.toString(`${location.origin}/#${this.code}`, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  },
});
</script>

<style scoped>
.pairing {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 20px;
  padding: 24px var(--pd-size-margin);
  margin: auto;
  max-width: 520px;
}
.qr {
  width: min(220px, 60vw);
  aspect-ratio: 1;
  padding: 10px;
  background: #fff;
  border-radius: var(--pd-radius-card);
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.qr :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}
h2 {
  margin: 0 0 4px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: var(--pd-type-title-weight);
}
.hint {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.words {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 16px 0;
  font-family: var(--pd-font-display);
  font-size: calc(var(--pd-type-title-size) * 1.15);
  font-weight: 650;
}
.words span {
  padding: 6px 12px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
}
.waiting {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 16px;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--pd-color-accent);
  animation: pulse 1.6s var(--pd-motion-ease-standard) 2;
}
@keyframes pulse {
  50% {
    transform: scale(1.8);
    opacity: 0.4;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dot {
    animation: none;
  }
}
.actions {
  display: flex;
  gap: 8px;
  justify-content: center;
}
.btn {
  min-height: var(--pd-size-control);
  padding: 0 18px;
  border-radius: var(--pd-radius-control);
  border: 0;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.btn.quiet {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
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
</style>
