<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    :stroke-width="stroke" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="path" />
  </svg>
</template>

<script lang="ts">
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
    stroke(): string {
      return "var(--pd-icon-stroke, 1.75)";
    },
  },
});
</script>
