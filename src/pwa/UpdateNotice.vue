<template>
  <!-- A new version is ready. It waits for the person: switching mid-transfer would cut it off. -->
  <div class="update" role="status" data-test="update-notice">
    <span>Update ready</span>
    <button type="button" data-test="update-reload" @click="$emit('reload')">Reload</button>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  emits: { reload: () => true },
});
</script>

<style scoped>
.update {
  position: fixed;
  z-index: 60;
  top: calc(8px + env(safe-area-inset-top));
  left: 50%;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 4px 4px 12px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-raised, var(--pd-color-bg));
  color: var(--pd-color-text);
  font-family: var(--pd-font-mono);
  font-size: 12px;
}
button {
  min-height: 28px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-surface-inverse);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font: inherit;
  cursor: pointer;
}
button:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
</style>
