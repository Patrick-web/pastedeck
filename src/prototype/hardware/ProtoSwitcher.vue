<template>
  <!-- PROTOTYPE switcher: not part of any design. -->
  <div v-if="dev" class="proto-switcher" role="toolbar" aria-label="Prototype variants">
    <button type="button" aria-label="Previous variant" @click="step(-1)">←</button>
    <span><b>{{ current }}</b> — {{ names[current] }}</span>
    <button type="button" aria-label="Next variant" @click="step(1)">→</button>
    <button type="button" class="sim" title="Simulate a dropped connection" @click="$emit('toggle-connection')">Toggle offline</button>
    <slot />
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";

export default defineComponent({
  props: {
    keys: { type: Array as PropType<string[]>, required: true },
    names: { type: Object as PropType<Record<string, string>>, required: true },
    current: { type: String, required: true },
  },
  emits: ["change", "toggle-connection"],
  data: () => ({ dev: import.meta.env.DEV }),
  mounted() {
    addEventListener("keydown", this.onKey);
  },
  beforeUnmount() {
    removeEventListener("keydown", this.onKey);
  },
  methods: {
    step(d: number) {
      const i = this.keys.indexOf(this.current);
      this.$emit("change", this.keys[(i + d + this.keys.length) % this.keys.length]);
    },
    onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key === "ArrowLeft") this.step(-1);
      if (e.key === "ArrowRight") this.step(1);
    },
  },
});
</script>

<style scoped>
.proto-switcher {
  position: fixed;
  left: 50%;
  top: 8px;
  transform: translateX(-50%);
  z-index: 1000;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 999px;
  background: #ff2d75;
  color: #fff;
  font: 600 13px/1 system-ui, sans-serif;
  box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
}
button {
  border: 0;
  border-radius: 999px;
  padding: 6px 10px;
  background: rgb(255 255 255 / 0.2);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.sim {
  font-weight: 500;
}
</style>
