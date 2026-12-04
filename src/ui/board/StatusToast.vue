<template>
  <div class="toast-host" role="status">
    <Transition name="st">
      <p v-if="text" :key="text" v-bind="$attrs" class="toast">{{ text }}</p>
    </Transition>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";

/**
 * Circuit board detail 25: the one place transient messages show, as a status line: an inverse
 * bar along the bottom of its positioned parent, "> SENT TO 3 DEVICES". No bounce, no icon.
 * The live region stays mounted so each new text is announced; attrs (data-test) go on the bar.
 */
export default defineComponent({
  inheritAttrs: false,
  props: { text: { type: String, default: "" } },
});
</script>

<style scoped>
.toast-host {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 25;
  pointer-events: none;
}
.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  margin: 0;
  padding: 8px var(--pd-size-margin, 16px);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-top: 1px solid var(--pd-color-border-strong);
  font-family: var(--pd-font-display);
  font-size: 12px;
  line-height: 16px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
.toast::before {
  content: ">" / "";
}
.st-enter-active,
.st-leave-active {
  transition: opacity var(--pd-motion-short, 150ms) var(--pd-motion-ease-standard, ease);
}
.st-enter-from,
.st-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .st-enter-active,
  .st-leave-active {
    transition: none;
  }
}
</style>
