<template>
  <div class="link-block" :class="{ 'with-qr': qr }">
    <PQr v-if="qr" class="qr" :value="link" :label="qrLabel" />
    <div class="link-side">
      <span class="link-text" :title="link">{{ short }}</span>
      <div class="buttons">
        <button type="button" class="btn" @click="copy"><PIcon :name="copied ? 'check' : 'copy'" :size="15" />{{ copied ? "Copied" : "Copy" }}</button>
        <button v-if="share" type="button" class="btn" @click="doShare"><PIcon name="send" :size="15" />Share</button>
        <slot></slot>
      </div>
      <p v-if="failed" class="failed" role="alert">
        Couldn't copy. Select the link and copy it by hand:
        <input ref="field" class="field" readonly :value="link" @focus="selectAll" />
      </p>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import { copyText, middleTruncate } from "./eventModel";

export default defineComponent({
  components: { PIcon, PQr },
  props: {
    link: { type: String, required: true },
    qr: { type: Boolean, default: false },
    qrLabel: { type: String, default: "QR code for the attendee link" },
    share: { type: Boolean, default: true },
  },
  emits: ["copied"],
  data: () => ({ copied: false, failed: false }),
  computed: {
    short(): string {
      return middleTruncate(this.link, this.qr ? 26 : 34);
    },
  },
  methods: {
    async copy() {
      const ok = await copyText(this.link);
      this.failed = !ok;
      if (!ok) {
        void this.$nextTick(() => (this.$refs.field as HTMLInputElement | undefined)?.focus());
        return;
      }
      this.copied = true;
      this.$emit("copied");
      setTimeout(() => (this.copied = false), 2000);
    },
    async doShare() {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ url: this.link });
          this.$emit("copied");
          return;
        } catch {
          // Cancelled: nothing to do.
          return;
        }
      }
      await this.copy();
    },
    selectAll(e: FocusEvent) {
      (e.target as HTMLInputElement).select();
    },
  },
});
</script>

<style scoped>
button {
  font: inherit;
  color: inherit;
}
.link-block {
  display: flex;
  gap: 12px;
  align-items: center;
}
.qr {
  flex: none;
  width: 96px;
}
.link-side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.link-text {
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--pd-color-accent) 14%, var(--pd-color-surface));
  color: var(--pd-color-accent-text);
  font-size: var(--pd-type-footnote-size);
  font-weight: 700;
  cursor: pointer;
}
.failed {
  margin: 0;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-danger);
}
.field {
  display: block;
  width: 100%;
  margin-top: 4px;
  padding: 6px 8px;
  border: 1px solid var(--pd-color-border);
  border-radius: 6px;
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font: var(--pd-type-caption-size) var(--pd-font-mono);
}
</style>
