<template>
  <!-- Nearby has no words to type: another device just opens Paste Deck on the same Wi-Fi and taps Nearby. -->
  <section class="nearby-help" :class="{ small }" data-test="nearby-help" aria-labelledby="nearby-help-title">
    <PQr class="qr-slot" data-test="pair-qr" :value="link" label="QR code to open Nearby" />
    <div class="text">
      <h2 id="nearby-help-title">Add a device</h2>
      <p class="hint">On the same Wi-Fi, open Paste Deck and tap <b>Nearby</b>, or scan this.</p>
      <p class="you">You appear as <b data-test="nearby-help-name">{{ name }}</b></p>
      <p class="waiting" role="status" data-test="pair-status"><span class="dot" aria-hidden="true"></span>{{ others ? `${others + 1} devices here` : "Looking for devices…" }}</p>
      <p class="fine">Anyone on this network who opens Nearby can see this device. Nothing they send shows until you allow it.</p>
    </div>
  </section>
</template>

<script lang="ts">
/** How to add a device to Nearby: the same Wi-Fi, or a QR code of the Nearby link. Props: `name` (this tab's Nearby name), `others`, `small`. */
import { defineComponent } from "vue";
import PQr from "../../ui/PQr.vue";
import { NEARBY_HASH } from "../../room/nearby";

export default defineComponent({
  components: { PQr },
  props: {
    name: { type: String, required: true },
    others: { type: Number, default: 0 },
    small: { type: Boolean, default: false },
  },
  computed: {
    link(): string {
      return `${location.origin}/${NEARBY_HASH}`;
    },
  },
});
</script>

<style scoped>
.nearby-help {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 16px;
  padding: 20px var(--pd-size-margin, 16px);
  max-width: 420px;
  margin: 0 auto;
}
.qr-slot {
  width: min(220px, 60vw);
  flex: none;
}
.small .qr-slot {
  width: min(180px, 50vw);
}
h2 {
  margin: 0 0 4px;
  font-size: var(--pd-type-title-size, 22px);
  line-height: var(--pd-type-title-line, 28px);
  font-weight: 700;
}
p {
  margin: 0 0 8px;
}
.hint {
  color: var(--pd-color-text-secondary);
}
.hint b,
.you b {
  color: var(--pd-color-text);
}
.you {
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.waiting {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.dot {
  width: 8px;
  height: 8px;
  background: var(--pd-color-text);
}
.fine {
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
</style>
