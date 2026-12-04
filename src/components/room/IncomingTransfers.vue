<template>
  <ul v-if="transfers.length" class="w-full flex flex-col gap-2 px-5 pt-3" aria-label="Files arriving">
    <li v-for="t in transfers" :key="t.id" data-test="incoming"
      class="bg-base-color rounded-2xl px-4 py-2 flex items-center gap-3 text-sm shadow">
      <span class="truncate font-medium flex-1 min-w-0">{{ t.name }}</span>
      <template v-if="t.failed">
        <span class="text-red-700">{{ t.reason === "disconnected" ? "Stopped: the sending device disconnected" : "Didn't arrive" }}</span>
      </template>
      <template v-else>
        <progress :value="t.received" :max="t.size || 1" class="w-24 sm:w-40 accent-[var(--btn-color)]" />
        <span class="tabular-nums w-10 text-right">{{ percent(t) }}</span>
      </template>
    </li>
  </ul>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { Progress } from "../../transfer/receive";

/** Files that are on their way from another device. */
export default defineComponent({
  props: {
    transfers: { type: Array as PropType<Progress[]>, required: true },
  },
  methods: {
    percent(t: Progress): string {
      return `${t.size ? Math.floor((t.received / t.size) * 100) : 100}%`;
    },
  },
});
</script>
