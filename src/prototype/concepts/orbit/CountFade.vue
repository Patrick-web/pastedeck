<template>
  <span class="count-fade" :class="{ readout: details.type }"><Transition name="cf"><span :key="shown" class="cf-n">{{ text }}</span></Transition></span>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { details } from "../../details";
import { pad } from "./board/readout";
import { SecondThrottle } from "./throttle";

/** A number that changes at most once a second, as a crossfade (M20). No rolling digits. */
export default defineComponent({
  props: {
    value: { type: Number, required: true },
    /** Digits to pad to when the readout detail (28) is on. */
    width: { type: Number, default: 0 },
  },
  setup: () => ({ details }),
  data() {
    return { shown: this.value, throttle: null as SecondThrottle | null };
  },
  computed: {
    text(): string {
      return details.type && this.width ? pad(this.shown, this.width) : String(this.shown);
    },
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
.readout {
  font-family: var(--pd-font-display);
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
