<template>
  <VariantA v-if="variant === 'A'" />
  <VariantB v-else-if="variant === 'B'" />
  <VariantC v-else />
  <ProtoSwitcher :keys="KEYS" :names="NAMES" :current="variant" @change="go" @toggle-connection="toggleConnection" />
</template>

<script lang="ts">
// PROTOTYPE: three hardware-look host screens, gated by ?variant=.
import { defineComponent } from "vue";
import ProtoSwitcher from "./ProtoSwitcher.vue";
import VariantA from "./VariantA.vue";
import VariantB from "./VariantB.vue";
import VariantC from "./VariantC.vue";
import { toggleConnection } from "./store";

const KEYS = ["A", "B", "C"];
const NAMES: Record<string, string> = { A: "Rack plugin (FL Studio)", B: "Player skin (Winamp)", C: "Handheld gadget" };

export default defineComponent({
  components: { ProtoSwitcher, VariantA, VariantB, VariantC },
  data: () => ({ KEYS, NAMES, variant: new URLSearchParams(location.search).get("variant") ?? "A" }),
  methods: {
    toggleConnection,
    go(v: string) {
      this.variant = v;
      const url = new URL(location.href);
      url.searchParams.set("variant", v);
      history.replaceState(null, "", url);
    },
  },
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
