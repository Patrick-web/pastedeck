<template>
  <VariantA />
  <ProtoSwitcher :keys="['A']" :names="{ A: 'Rack plugin (FL Studio)' }" current="A" @toggle-connection="toggleConnection" />
</template>

<script lang="ts">
// PROTOTYPE: the hardware-look host screen. B (player skin) and C (handheld) were dropped; A is being refined.
import { defineComponent } from "vue";
import ProtoSwitcher from "./ProtoSwitcher.vue";
import VariantA from "./VariantA.vue";
import { toggleConnection } from "./store";

export default defineComponent({
  components: { ProtoSwitcher, VariantA },
  methods: { toggleConnection },
});
</script>

<style>
html,
body,
#app {
  margin: 0;
  height: 100%;
}
* {
  box-sizing: border-box;
}
</style>
