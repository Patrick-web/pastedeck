<template>
  <!-- One quiet line, after the first paste: the moment Paste Deck has just been useful. -->
  <div class="nudge" role="region" aria-label="Install Paste Deck" data-test="install-nudge">
    <PIcon name="save" :size="16" class="mark" />
    <p class="text">{{ steps ? "Add Paste Deck to your " + (method === "mac" ? "Dock" : "Home Screen") + " to open it in one tap." : "Install Paste Deck to open it like an app, in one step." }}</p>
    <button type="button" class="go" :aria-disabled="busy ? 'true' : undefined" data-test="nudge-install" @click="!busy && $emit('install')">
      {{ steps ? "Show me" : busy ? "Installing…" : "Install" }}
    </button>
    <button type="button" class="later" data-test="nudge-dismiss" @click="$emit('dismiss')">Not now</button>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../ui/PIcon.vue";
import type { InstallMethod } from "./install";

export default defineComponent({
  components: { PIcon },
  props: {
    method: { type: String as PropType<InstallMethod>, required: true },
    /** The browser's install dialog is open. */
    busy: { type: Boolean, default: false },
  },
  emits: { install: () => true, dismiss: () => true },
  computed: {
    steps(): boolean {
      return this.method === "ios" || this.method === "mac";
    },
  },
});
</script>

<style scoped>
.nudge {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--pd-color-border);
  border-left: 3px solid var(--pd-color-info, var(--pd-color-border-strong));
  background: var(--pd-color-bg);
  font-size: 13px;
  line-height: 18px;
}
.mark {
  flex: none;
  color: var(--pd-color-info, var(--pd-color-text));
}
.text {
  margin: 0;
  flex: 1;
  min-width: 0;
  color: var(--pd-color-text);
}
.go,
.later {
  flex: none;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-border-strong);
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  cursor: pointer;
}
.go {
  background: var(--pd-color-surface-inverse);
  border-color: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.go[aria-disabled="true"] {
  opacity: 0.7;
  cursor: default;
}
.later {
  border-color: transparent;
  color: var(--pd-color-text-secondary);
}
.go:focus-visible,
.later:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
@media (max-width: 420px) {
  .mark {
    display: none;
  }
}
</style>
