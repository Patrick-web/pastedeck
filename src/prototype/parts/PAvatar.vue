<template>
  <span class="avatar" :class="[`is-${ring}`, { selected }]" :style="style">
    <svg v-if="ring !== 'none'" class="ring" viewBox="0 0 40 40" aria-hidden="true">
      <circle class="track" cx="20" cy="20" r="18.5" />
      <circle class="fill" cx="20" cy="20" r="18.5" :stroke-dasharray="dash" />
    </svg>
    <span class="face">{{ initial }}</span>
    <span v-if="badge" class="badge"><PIcon :name="badge" :size="Math.round(size * 0.3)" /></span>
  </span>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "./PIcon.vue";
import type { Device } from "../mock";
import type { IconName } from "./icons";

export type Ring = "none" | "connecting" | "relayed" | "progress" | "arrived" | "failed";

export default defineComponent({
  components: { PIcon },
  props: {
    device: { type: Object as PropType<Device>, required: true },
    size: { type: Number, default: 40 },
    ring: { type: String as PropType<Ring>, default: "none" },
    progress: { type: Number, default: 0 },
    selected: { type: Boolean, default: false },
    showKind: { type: Boolean, default: false },
  },
  computed: {
    initial(): string {
      return [...new Intl.Segmenter().segment(this.device.name)][0]?.segment.toUpperCase() ?? "?";
    },
    style(): Record<string, string> {
      return { "--size": `${this.size}px`, "--hue": String(this.device.hue) };
    },
    dash(): string {
      const c = 2 * Math.PI * 18.5;
      const p = this.ring === "progress" ? this.progress : this.ring === "connecting" ? 0.25 : 1;
      return `${c * p} ${c}`;
    },
    badge(): IconName | null {
      if (this.ring === "arrived") return "check";
      if (this.ring === "failed") return "alert";
      if (this.ring === "relayed") return "relay";
      return this.showKind ? this.device.kind : null;
    },
  },
});
</script>

<style scoped>
.avatar {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: var(--size);
  height: var(--size);
  flex: none;
}
.face {
  width: calc(var(--size) - 8px);
  height: calc(var(--size) - 8px);
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 650;
  font-size: calc(var(--size) * 0.38);
  background: oklch(0.86 0.08 var(--hue));
  color: oklch(0.3 0.08 var(--hue));
}
[data-scheme="dark"] .face {
  background: oklch(0.42 0.09 var(--hue));
  color: oklch(0.95 0.03 var(--hue));
}
.ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
.ring circle {
  fill: none;
  stroke-width: 2.5;
}
.track {
  stroke: var(--pd-color-border);
}
.fill {
  stroke: var(--pd-color-accent);
  stroke-linecap: round;
  transition: stroke-dasharray var(--pd-motion-short) linear;
}
.is-arrived .fill {
  stroke: var(--pd-color-success);
}
.is-failed .fill {
  stroke: var(--pd-color-danger);
}
.is-relayed .fill {
  stroke: var(--pd-color-text-secondary);
  stroke-dasharray: 3 4 !important;
}
.is-connecting .ring {
  animation: spin 1.2s linear 4;
}
@keyframes spin {
  to {
    transform: rotate(270deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-connecting .ring {
    animation: none;
  }
}
.selected .face {
  outline: 2.5px solid var(--pd-color-accent);
  outline-offset: 2px;
}
.badge {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: calc(var(--size) * 0.42);
  height: calc(var(--size) * 0.42);
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text-secondary);
  box-shadow: 0 0 0 2px var(--pd-color-bg);
}
.is-arrived .badge {
  background: var(--pd-color-success);
  color: var(--pd-color-bg);
}
.is-failed .badge {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
</style>
