<template>
  <div class="ev-manage">
    <section class="part" aria-labelledby="mg-usage">
      <h3 id="mg-usage">Usage</h3>
      <PList size="dense">
        <PListItem v-for="row in rows" :key="row.label" mode="inline" :title="row.label" :class="{ warn: row.warn }" data-test="usage-row">
          <template #trailing><span class="pd-readout">{{ ofMax(row.used, row.max) }}</span></template>
          <template #below>
            <BoardMeter :used="row.used" :max="row.max" :label="row.label" :text="row.text" :tone="row.warn ? 'warn' : 'default'" />
            <p v-if="row.warn" class="warn-text"><PIcon name="alert" :size="14" />{{ row.warning }}</p>
          </template>
        </PListItem>
      </PList>
      <p class="fine" data-test="storage-note">{{ storageNote }}</p>
      <p v-if="expiry" class="fine" data-test="manage-expires">{{ expiry }}</p>
      <p v-if="liveFiles" class="fine" data-test="live-files"><b>Files are live only.</b> People who join later miss them.</p>
    </section>

    <section class="part" aria-labelledby="mg-host-link">
      <h3 id="mg-host-link">Host link</h3>
      <p class="warn-text" data-test="host-warning"><PIcon name="alert" :size="14" />Anyone with it can post as you.</p>
      <div class="btns">
        <button type="button" class="btn" data-test="copy-host-link" @click="copyHost">
          <PIcon :name="copied ? 'check' : 'copy'" :size="16" />{{ copied ? "Copied" : "Copy" }}
        </button>
        <button v-if="!ended" type="button" class="btn" data-test="phone" @click="$emit('phone')"><PIcon name="phone" :size="16" />Post from your phone</button>
      </div>
    </section>

    <section class="part" aria-label="Event controls">
      <PList size="dense">
        <PListItem v-if="!ended" as="button" title="End event…" :class="{ off: !canManage }" :aria-disabled="!canManage" data-test="end-event"
          @select="canManage && $emit('end')"><template #leading><PIcon name="x" :size="16" /></template></PListItem>
        <PListItem as="button" title="Delete…" danger :class="{ off: !canManage }" :aria-disabled="!canManage" data-test="delete-event"
          @select="canManage && $emit('delete')"><template #leading><PIcon name="alert" :size="16" /></template></PListItem>
        <PListItem as="button" title="Leave" data-test="leave-event" @select="$emit('leave')"><template #leading><PIcon name="open" :size="16" /></template></PListItem>
      </PList>
    </section>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../ui/PIcon.vue";
import PList from "../../ui/PList.vue";
import PListItem from "../../ui/PListItem.vue";
import BoardMeter from "../../ui/board/BoardMeter.vue";
import { ofMax } from "../../ui/board/readout";
import type { UsageRow } from "./wording";

/**
 * What the host needs now and then, kept out of sight until asked for: usage, when it's
 * deleted, the host link, end/delete/leave. Copy results go to the status line: emits `notify(text)`.
 */
export default defineComponent({
  components: { BoardMeter, PIcon, PList, PListItem },
  props: {
    /** Copied on request only; never drawn on screen here. */
    hostLink: { type: String, required: true },
    liveFiles: { type: Boolean, default: false },
    ended: { type: Boolean, default: false },
    /** Connected as host: End and Delete work. Otherwise (reconnecting) they show, disabled. */
    canManage: { type: Boolean, default: true },
    rows: { type: Array as PropType<UsageRow[]>, required: true },
    /** What we can say about file storage (the event doesn't report how much is used). */
    storageNote: { type: String, default: "" },
    /** When everything is deleted ("Deleted 24 hours after it ends"), or "". */
    expiry: { type: String, default: "" },
  },
  emits: ["phone", "end", "delete", "leave", "notify"],
  data: () => ({
    copied: false,
    timer: 0 as ReturnType<typeof setTimeout> | 0,
  }),
  beforeUnmount() {
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    ofMax,
    async copyHost() {
      try {
        await navigator.clipboard.writeText(this.hostLink);
        this.copied = true;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => (this.copied = false), 2000);
        this.$emit("notify", "Host link copied");
      } catch {
        this.copied = false;
        this.$emit("notify", "Couldn’t copy");
      }
    },
  },
});
</script>

<style scoped>
.ev-manage {
  display: flex;
  flex-direction: column;
}
.part {
  padding: 14px 0;
}
.part + .part {
  border-top: 1px solid var(--pd-color-border-subtle);
}
h3 {
  margin: 0 0 6px;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  font-weight: 650;
  color: var(--pd-color-text-secondary);
}
.fine {
  margin: 6px 0 0;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.fine b {
  color: var(--pd-color-text);
}
.btns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--pd-size-target, 44px);
  padding: 0 12px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
  font-weight: 600;
  font-size: var(--pd-type-footnote-size);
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
.off {
  opacity: 0.45;
}
.off :deep(.p-row) {
  cursor: not-allowed;
}
.warn-text {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 5px 0 0;
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  color: var(--pd-color-text);
}
.warn-text :deep(svg) {
  color: var(--pd-color-warning);
  flex: none;
}
</style>
