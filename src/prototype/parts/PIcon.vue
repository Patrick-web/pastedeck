<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    :stroke-width="stroke" :stroke-linecap="board ? 'square' : 'round'" :stroke-linejoin="board ? 'miter' : 'round'" aria-hidden="true">
    <path :d="path" />
  </svg>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { ICONS, ICONS_BOARD, type IconName } from "./icons";
import { details } from "../details";

export default defineComponent({
  props: {
    name: { type: String as PropType<IconName>, required: true },
    size: { type: Number, default: 20 },
  },
  computed: {
    /** Details: icons (27): the straight-stroke set. */
    board(): boolean {
      return details.icons;
    },
    path(): string {
      return this.board ? ICONS_BOARD[this.name] : ICONS[this.name];
    },
    stroke(): string {
      return this.board ? "1.5" : "var(--pd-icon-stroke, 1.75)";
    },
  },
});
</script>
