<template>
  <VariantA />
  <ProtoSwitcher :keys="['A']" :names="{ A: 'Rack plugin (FL Studio)' }" current="A" @toggle-connection="toggleConnection">
    <button type="button" class="finish-btn" title="Switch the metal's colour" @click="nextFinish">Finish: {{ FINISHES[finish] }}</button>
  </ProtoSwitcher>
</template>

<script lang="ts">
// PROTOTYPE: the hardware-look host screen. B (player skin) and C (handheld) were dropped; A is being refined.
import { defineComponent } from "vue";
import ProtoSwitcher from "./ProtoSwitcher.vue";
import VariantA from "./VariantA.vue";
import { FINISHES, finish, nextFinish, toggleConnection } from "./store";

export default defineComponent({
  components: { ProtoSwitcher, VariantA },
  data: () => ({ FINISHES }),
  computed: { finish: () => finish.value },
  methods: { nextFinish, toggleConnection },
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
/* The finish switch is slotted into the prototype bar: match its buttons. */
.finish-btn {
  border: 0;
  border-radius: 999px;
  padding: 6px 10px;
  background: rgb(255 255 255 / 0.2);
  color: #fff;
  font: 500 13px/1 system-ui, sans-serif;
  cursor: pointer;
}
</style>
