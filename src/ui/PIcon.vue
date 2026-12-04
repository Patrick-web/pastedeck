<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
    <path :d="path" />
  </svg>
</template>

<script lang="ts">
/** One icon from the straight-stroke set (icons.ts): 1.5 stroke, square ends, sharp corners. */
import { defineComponent, type PropType } from "vue";
import { ICONS, type IconName } from "./icons";

export default defineComponent({
  props: {
    name: { type: String as PropType<IconName>, required: true },
    size: { type: Number, default: 20 },
  },
  computed: {
    path(): string {
      return ICONS[this.name];
    },
  },
});
</script>
