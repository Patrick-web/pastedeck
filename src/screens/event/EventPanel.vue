<template>
  <div class="ev-panel">
    <button v-if="!ended" type="button" class="present pd-caps" data-test="present" @click="$emit('present')">
      <PIcon name="desktop" :size="20" /> Present <kbd aria-hidden="true">P</kbd>
    </button>

    <section class="part pd-via-end" aria-labelledby="ev-att-link">
      <h2 id="ev-att-link">Attendee link</h2>
      <div class="link-row">
        <div class="qr-small" data-test="qr"><PQr :value="attendeeLink" label="QR code for the attendee link" /></div>
        <div class="keys">
          <button type="button" class="icon-btn" aria-label="Copy attendee link" title="Copy attendee link" data-test="copy-attendee-link"
            @click="copy('attendee', attendeeLink)">
            <PIcon :name="copied === 'attendee' ? 'check' : 'copy'" :size="18" />
          </button>
          <button v-if="canShare" type="button" class="icon-btn" aria-label="Share attendee link" title="Share attendee link" data-test="share-attendee-link"
            @click="share(attendeeLink, 'Join my event')">
            <PIcon name="open" :size="18" />
          </button>
        </div>
      </div>
      <p v-if="liveFiles" class="live-note" data-test="live-files">
        <PIcon name="alert" :size="16" />
        <span><b>Files are live only.</b> Late joiners miss them.</span>
      </p>
    </section>

    <section class="part pd-via-end" aria-labelledby="ev-usage">
      <h2 id="ev-usage">Usage</h2>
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
    </section>

    <section class="part pd-via-end" aria-labelledby="ev-host-link">
      <h2 id="ev-host-link">Host link</h2>
      <p class="warn-text" data-test="host-warning"><PIcon name="alert" :size="14" />Anyone with it can post as you.</p>
      <div class="btns">
        <button type="button" class="icon-btn" aria-label="Copy host link" title="Copy host link" data-test="copy-host-link" @click="copy('host', hostLink)">
          <PIcon :name="copied === 'host' ? 'check' : 'copy'" :size="18" />
        </button>
        <button v-if="!ended" type="button" class="btn" data-test="phone" @click="$emit('phone')"><PIcon name="phone" :size="16" />Post from your phone</button>
      </div>
    </section>

    <section class="part pd-via-end controls" aria-label="Event controls">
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
import PQr from "../../ui/PQr.vue";
import BoardMeter from "../../ui/board/BoardMeter.vue";
import { ofMax } from "../../ui/board/readout";
import type { UsageRow } from "./wording";

/**
 * The host's event panel: present, attendee link, usage, host link, end/delete/leave. Never shown on the projector.
 * Copy results go to the host's status line: emits `notify(text)`.
 */
export default defineComponent({
  components: { BoardMeter, PIcon, PList, PListItem, PQr },
  props: {
    attendeeLink: { type: String, required: true },
    /** Copied on request only; never drawn on screen here. */
    hostLink: { type: String, required: true },
    liveFiles: { type: Boolean, default: false },
    ended: { type: Boolean, default: false },
    /** Connected as host: End and Delete work. Otherwise (reconnecting) they show, disabled. */
    canManage: { type: Boolean, default: true },
    rows: { type: Array as PropType<UsageRow[]>, required: true },
    /** What we can say about file storage (the event doesn't report how much is used). */
    storageNote: { type: String, default: "" },
  },
  emits: ["present", "phone", "end", "delete", "leave", "notify"],
  data: () => ({
    copied: null as "attendee" | "host" | null,
    canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
    timer: 0 as ReturnType<typeof setTimeout> | 0,
  }),
  beforeUnmount() {
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    ofMax,
    async copy(which: "attendee" | "host", text: string) {
      try {
        await navigator.clipboard.writeText(text);
        this.copied = which;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => (this.copied = null), 2000);
        this.$emit("notify", which === "attendee" ? "Attendee link copied" : "Host link copied");
      } catch {
        this.copied = null;
        this.$emit("notify", "Couldn’t copy");
      }
    },
    share(url: string, title: string) {
      void navigator.share({ url, title }).catch(() => {});
    },
  },
});
</script>

<style scoped>
.ev-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* (11) Section titles are silkscreen legends cut into the section's rule; (13) the rule ends in a via. */
h2 {
  position: relative;
  width: fit-content;
  margin: -24px 0 8px 10px;
  padding: 0 6px;
  line-height: 16px;
  background: var(--legend-bg, var(--pd-color-bg));
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.part {
  position: relative;
  padding: 16px 0 14px;
  border-top: 1px solid var(--pd-color-border-strong);
}
.part:first-of-type {
  margin-top: 8px;
}
.present {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: var(--pd-size-target, 44px);
  border: 1px solid var(--pd-color-surface-inverse);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-weight: 650;
  cursor: pointer;
}
kbd {
  font-size: 11px;
  line-height: 1;
  padding: 3px 5px;
  border: 1px solid currentColor;
}
.fine {
  margin: 6px 0 0;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.link-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.qr-small {
  width: 156px; /* the well is 84% of this (131px): the attendee code (65 modules with its margin) gets whole 2px modules */
  flex: none;
}
.keys {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.icon-btn {
  width: var(--pd-size-target, 44px);
  height: var(--pd-size-target, 44px);
  display: grid;
  place-items: center;
  padding: 0;
  cursor: pointer;
}
.btns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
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
.btn:hover {
  background: var(--pd-color-surface-sunken);
}
.live-note {
  display: flex;
  gap: 8px;
  margin: 12px 0 0;
  padding: 10px 12px;
  border: 1px solid var(--pd-color-warning);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
.live-note :deep(svg) {
  flex: none;
  margin-top: 2px;
  color: var(--pd-color-warning);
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
