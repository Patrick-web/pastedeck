<template>
  <div class="qr" v-html="svg" role="img" :aria-label="label"></div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import QRCode from "qrcode";

/** A QR code drawn locally: no third party sees the link. Dark on pure white in every scheme. */
export default defineComponent({
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
    /** "L" for projected codes (bigger modules), "M" elsewhere. */
    level: { type: String as PropType<"L" | "M">, default: "M" },
  },
  data: () => ({ svg: "" }),
  watch: {
    value: { handler: "draw", immediate: true },
  },
  methods: {
    async draw() {
      this.svg = await QRCode.toString(this.value, { type: "svg", margin: 4, errorCorrectionLevel: this.level, color: { dark: "#000000", light: "#ffffff" } });
    },
  },
});
</script>

<style scoped>
.qr {
  aspect-ratio: 1;
  background: #fff;
  border-radius: 8px;
}
.qr :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
