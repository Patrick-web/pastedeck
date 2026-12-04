<template>
  <component :is="stage" v-bind="$attrs" />
</template>

<script lang="ts">
/** PROTOTYPE: shows the room picture for the chosen Orbit look (looks.ts). */
import { defineComponent, type Component } from "vue";
import { lookState, ROOM_STAGES } from "./looks";

export default defineComponent({
  inheritAttrs: false,
  computed: {
    stage(): Component {
      return ROOM_STAGES[lookState.look];
    },
  },
});
</script>
