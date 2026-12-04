<template>
  <span class="count-fade"><Transition name="cf"><span :key="shown" class="cf-n">{{ shown }}</span></Transition></span>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { SecondThrottle } from "./eventGeometry";

/** A number that changes at most once a second, as a crossfade (M20). No rolling digits. */
export default defineComponent({
  props: { value: { type: Number, required: true } },
  data() {
    return { shown: this.value, throttle: null as SecondThrottle | null };
  },
  watch: {
    value(n: number) {
      this.throttle?.push(n);
    },
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.shown = n));
  },
  beforeUnmount() {
    this.throttle?.stop();
  },
});
</script>

<style scoped>
.count-fade {
  display: inline-grid;
  font-variant-numeric: tabular-nums;
}
.cf-n {
  grid-area: 1 / 1;
}
.cf-enter-active,
.cf-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.cf-enter-from,
.cf-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .cf-enter-active,
  .cf-leave-active {
    transition: none;
  }
}
</style>
