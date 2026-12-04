<template>
  <div class="bg-[rgba(0,0,0,0.15)] rounded-full h-[40px] w-full p-1">
    <div class="flex items-center gap-1 h-full">
      <div
        class="bg-[#ffc2da] h-full w-[30px] px-1 rounded-full flex justify-center items-center"
      >
        <p class="text-[1rem] font-bold opacity-50">{{ current }}</p>
      </div>

      <div
        class="relative grow bg-primary-light h-[10px] rounded-full flex items-center"
      >
        <hr
          :width="progress"
          id="pg_bar"
          class="absolute rounded-full py-3 min-w-[15px] bg-standout-bg drop-shadow"
        />
      </div>

      <div
        class="bg-standout-bg bg-primary-light h-full w-[30px] px-1 rounded-full flex justify-center items-center"
      >
        <p class="text-[1rem] opacity-50 font-bold">{{ total }}</p>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: {
    current: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    /** How far along, 0 to 1. Defaults to current / total. */
    fraction: { type: Number, default: undefined },
  },
  computed: {
    progress(): string {
      const fraction = this.fraction ?? (this.total ? this.current / this.total : 0);
      return `${Math.trunc(Math.min(Math.max(fraction, 0), 1) * 100)}%`;
    },
  },
});
</script>

<style>
#pg_bar {
  background: linear-gradient(
    271deg,
    var(--standout-bg),
    var(--primary-color),
    var(--standout-bg)
  );
  border: none;
  background-size: 200% 200%;
  animation: gradient 0.5s ease-in-out infinite;
  animation-direction: alternate;
}
@keyframes gradient {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0% 50%;
  }
}
</style>
