<template>
  <component :is="stage" v-bind="$attrs" />
</template>

<script lang="ts">
/** PROTOTYPE: shows the event picture for the chosen Orbit look (looks.ts). */
import { defineComponent, type Component } from "vue";
import { EVENT_STAGES, lookState } from "./looks";

export default defineComponent({
  inheritAttrs: false,
  computed: {
    stage(): Component {
      return EVENT_STAGES[lookState.look];
    },
  },
});
</script>
