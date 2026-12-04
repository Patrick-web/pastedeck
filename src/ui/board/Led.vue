<template>
  <span class="led" :data-state="state"><i aria-hidden="true"></i>{{ label || WORDS[state] }}</span>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";

export type LedState = "live" | "connecting" | "relay" | "offline" | "ended";
const WORDS: Record<LedState, string> = { live: "Live", connecting: "Connecting", relay: "Relay", offline: "Offline", ended: "Ended" };

/** Circuit board detail 23: a status LED in a header. Green ■ live, blue □ connecting, blue ▣ relay, red ■ offline. Never blinks. */
export default defineComponent({
  props: {
    state: { type: String as PropType<LedState>, required: true },
    label: { type: String, default: "" },
  },
  setup: () => ({ WORDS }),
});
</script>

<style scoped>
.led {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 4px;
  font-family: var(--pd-font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text);
  white-space: nowrap;
}
i {
  width: 9px;
  height: 9px;
  flex: none;
  box-sizing: border-box;
  background: var(--pd-color-success);
}
[data-state="connecting"] i,
[data-state="ended"] i {
  background: none;
  border: 1.5px solid var(--pd-color-info);
}
[data-state="ended"] {
  color: var(--pd-color-text-secondary);
}
[data-state="ended"] i {
  border-color: var(--pd-color-text-muted);
}
[data-state="relay"] i {
  border: 1.5px solid var(--pd-color-info);
  box-shadow: inset 0 0 0 1.5px var(--pd-color-bg);
}
[data-state="offline"] {
  color: var(--pd-color-danger);
}
[data-state="offline"] i {
  background: var(--pd-color-danger);
}
</style>
