<template>
  <ul v-if="files.length" class="files" aria-label="Files posted to the event" data-test="event-files">
    <li v-for="f in files" :key="f.id" class="file" :class="{ missed: f.status === 'missed' }" data-test="event-file">
      <PIcon :name="f.kind === 'image' ? 'image' : fileIcon(f.name, '')" :size="20" class="icon" />
      <span class="body">
        <span class="name" dir="auto">{{ f.name }}</span>
        <span class="meta">
          <span class="pd-num">{{ formatBytes(f.size) }}</span>
          <template v-if="f.status === 'missed'"> · Shared live, not kept</template>
          <template v-else-if="f.live && f.status === 'failed'"> · Didn't arrive</template>
          <template v-else-if="f.status === 'failed' && f.error === 'gone'"> · No longer available</template>
          <template v-else-if="f.status === 'failed' && f.error === 'damaged'"> · Damaged or changed, can't be opened</template>
          <template v-else-if="f.status === 'failed'"> · Couldn't save</template>
          <template v-else-if="f.status === 'downloading'"> · {{ f.live ? "Receiving" : "Saving" }} {{ percent(f) }}</template>
        </span>
        <span v-if="f.status === 'downloading'" class="meter" role="progressbar" :aria-label="`Saving ${f.name}`"
          aria-valuemin="0" :aria-valuemax="f.size" :aria-valuenow="f.received" :aria-valuetext="`${formatBytes(f.received)} of ${formatBytes(f.size)}`">
          <span v-for="n in CELLS" :key="n" :class="{ on: n <= lit(f) }"></span>
        </span>
      </span>
      <button v-if="canDownload(f)" type="button" class="btn" data-test="download-file" @click="$emit('download', f.id)">
        <PIcon name="save" :size="16" />{{ f.status === "failed" ? "Try again" : "Save" }}<span class="sr-only"> {{ f.name }}, {{ formatBytes(f.size) }}</span>
      </button>
    </li>
  </ul>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { RemoteFile } from "../../events/session";
import { fileIcon } from "../../pastes/fileKind";
import PIcon from "../../ui/PIcon.vue";
import { formatBytes } from "../../utils/index";
import { meterCells, METER_CELLS } from "./wording";

/** Files posted to an event that this device hasn't saved yet. Save, progress in counted steps, or why not. */
export default defineComponent({
  components: { PIcon },
  props: {
    files: { type: Array as PropType<RemoteFile[]>, required: true },
  },
  emits: { download: (id: string) => typeof id === "string" },
  data: () => ({ CELLS: METER_CELLS }),
  methods: {
    fileIcon,
    formatBytes,
    lit(f: RemoteFile) {
      return meterCells(f.received, f.size || 1);
    },
    percent(f: RemoteFile) {
      return `${Math.floor((f.received / (f.size || 1)) * 100)}%`;
    },
    /** Live files can't be fetched again: they were only ever sent to who was connected. */
    canDownload(f: RemoteFile) {
      if (f.status === "failed" && (f.live || f.error === "gone" || f.error === "damaged")) return false;
      return f.status !== "downloading" && f.status !== "missed";
    },
  },
});
</script>

<style scoped>
.files {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface);
}
.file {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 8px 12px;
}
.file + .file {
  border-top: 1px solid var(--pd-color-border-subtle);
}
.icon {
  flex: none;
}
.body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.missed .name {
  color: var(--pd-color-text-secondary);
}
.meter {
  display: grid;
  grid-template-columns: repeat(20, 1fr);
  gap: 2px;
  height: 6px;
}
.meter span {
  border: 1px solid var(--pd-color-border);
}
.meter span.on {
  background: var(--pd-color-text);
  border-color: var(--pd-color-text);
}
.btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--pd-size-target, 44px);
  padding: 0 12px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  font-weight: 600;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.btn:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .btn:hover {
    background: var(--pd-color-surface-sunken);
  }
}
</style>
