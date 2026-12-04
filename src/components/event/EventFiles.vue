<template>
  <ul v-if="files.length" class="w-full flex flex-col gap-2 px-5 pt-3" aria-label="Files posted to the event">
    <li v-for="f in files" :key="f.id" data-test="event-file"
      class="bg-base-color rounded-2xl px-4 py-2 flex items-center gap-3 text-sm shadow">
      <img :src="fileIcon(f.name, f.mime)" alt="" class="h-6 shrink-0" />
      <span class="truncate font-medium flex-1 min-w-0">{{ f.name }}</span>
      <span class="opacity-70 shrink-0">{{ formatBytes(f.size) }}</span>
      <template v-if="f.status === 'downloading'">
        <progress :value="f.received" :max="f.size || 1" class="w-24 sm:w-40 accent-[var(--btn-color)]" />
        <span class="tabular-nums w-10 text-right">{{ percent(f) }}</span>
      </template>
      <span v-else-if="f.status === 'missed'" class="opacity-70 shrink-0">Shared live, not kept</span>
      <span v-else-if="f.live && f.status === 'failed'" class="text-red-700 shrink-0">Didn't arrive</span>
      <span v-else-if="f.status === 'failed' && f.error === 'gone'" class="text-red-700 shrink-0">No longer available</span>
      <span v-else-if="f.status === 'failed' && f.error === 'damaged'" class="text-red-700 shrink-0">Damaged or changed; can't be opened</span>
      <template v-else>
        <span v-if="f.status === 'failed'" class="text-red-700 shrink-0">Couldn't download</span>
        <button data-test="download-file" type="button" class="bg-btn-color rounded-full px-3 py-1 shrink-0"
          @click="$emit('download', f.id)">
          {{ f.status === "failed" ? "Try again" : "Download" }}
        </button>
      </template>
    </li>
  </ul>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { RemoteFile } from "../../events/session";
import { formatBytes } from "../../utils/index";
import { fileIcon } from "../../utils/fileIcon";

/** Files posted to an event that this device hasn't downloaded yet. */
export default defineComponent({
  props: {
    files: { type: Array as PropType<RemoteFile[]>, required: true },
  },
  emits: { download: (id: string) => typeof id === "string" },
  methods: {
    formatBytes,
    fileIcon,
    percent(f: RemoteFile) {
      return `${Math.floor((f.received / (f.size || 1)) * 100)}%`;
    },
  },
});
</script>
