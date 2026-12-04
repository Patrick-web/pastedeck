<template>
  <div class="ev-panel">
    <button v-if="!ended" type="button" class="present" data-test="present" @click="$emit('present')">
      <PIcon name="desktop" :size="20" /> Present <kbd aria-hidden="true">P</kbd>
    </button>

    <section class="part" aria-labelledby="ev-att-link">
      <h2 id="ev-att-link">Attendee link</h2>
      <div class="link-row">
        <div class="qr-small" data-test="qr"><PQr :value="attendeeLink" label="QR code for the attendee link" /></div>
        <div class="link-text">
          <code class="link" :title="attendeeLink" data-test="attendee-link">{{ middle(attendeeLink) }}</code>
          <div class="btns">
            <button type="button" class="btn" data-test="copy-attendee-link" @click="copy('attendee', attendeeLink)">
              <PIcon :name="copied === 'attendee' ? 'check' : 'copy'" :size="16" />{{ copied === "attendee" ? "Copied" : "Copy" }}
            </button>
            <button v-if="canShare" type="button" class="btn" data-test="share-attendee-link" @click="share(attendeeLink, 'Join my event')">
              <PIcon name="open" :size="16" />Share
            </button>
          </div>
          <p v-if="copyFailed === 'attendee'" class="warn-text" role="alert" data-test="copy-failed">Couldn’t copy</p>
        </div>
      </div>
      <p v-if="liveFiles" class="live-note" data-test="live-files">
        <PIcon name="alert" :size="16" />
        <span><b>Files are live only.</b> Late joiners miss them.</span>
      </p>
    </section>

    <section class="part" aria-labelledby="ev-usage">
      <h2 id="ev-usage">Usage</h2>
      <PList size="dense">
        <PListItem v-for="row in rows" :key="row.label" mode="inline" :title="row.label" :value="row.text" :class="{ warn: row.warn }" data-test="usage-row">
          <template #below>
            <div class="meter" role="meter" :aria-label="row.label" :aria-valuenow="row.used" aria-valuemin="0" :aria-valuemax="row.max" :aria-valuetext="row.text">
              <span v-for="n in CELLS" :key="n" :class="{ on: n <= row.cells }"></span>
            </div>
            <p v-if="row.warn" class="warn-text"><PIcon name="alert" :size="14" />{{ row.warning }}</p>
          </template>
        </PListItem>
      </PList>
      <p class="fine" data-test="storage-note">{{ storageNote }}</p>
    </section>

    <section class="part" aria-labelledby="ev-host-link">
      <h2 id="ev-host-link">Host link</h2>
      <p class="warn-text" data-test="host-warning"><PIcon name="alert" :size="14" />Anyone with it can post as you.</p>
      <div class="btns">
        <button type="button" class="btn" data-test="copy-host-link" @click="copy('host', hostLink)">
          <PIcon :name="copied === 'host' ? 'check' : 'copy'" :size="16" />{{ copied === "host" ? "Copied" : "Copy" }}
        </button>
        <button v-if="!ended" type="button" class="btn" data-test="phone" @click="$emit('phone')"><PIcon name="phone" :size="16" />Post from your phone</button>
      </div>
      <p v-if="copyFailed === 'host'" class="warn-text" role="alert">Couldn’t copy</p>
    </section>

    <section class="part controls" aria-label="Event controls">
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
import { METER_CELLS, type UsageRow } from "./wording";

/** The host's event panel: present, attendee link, usage, host link, end/delete/leave. Never shown on the projector. */
export default defineComponent({
  components: { PIcon, PList, PListItem, PQr },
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
  emits: ["present", "phone", "end", "delete", "leave"],
  data: () => ({
    CELLS: METER_CELLS,
    copied: null as "attendee" | "host" | null,
    copyFailed: null as "attendee" | "host" | null,
    canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
    timer: 0 as ReturnType<typeof setTimeout> | 0,
  }),
  beforeUnmount() {
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    middle(link: string): string {
      const bare = link.replace(/^https?:\/\//, "");
      return bare.length > 34 ? `${bare.slice(0, 22)}…${bare.slice(-8)}` : bare;
    },
    async copy(which: "attendee" | "host", text: string) {
      this.copyFailed = null;
      try {
        await navigator.clipboard.writeText(text);
        this.copied = which;
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => (this.copied = null), 2000);
      } catch {
        this.copyFailed = which;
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
h2 {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.part {
  padding: 16px 0 14px;
  border-top: 1px solid var(--pd-color-border-subtle);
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
  width: 96px;
  flex: none;
}
.link-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.link {
  font-size: 12px;
  line-height: 1.35;
  word-break: break-all;
  user-select: all;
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
/* Stepped meter: 20 cells, lit cells = share used. */
.meter {
  display: grid;
  grid-template-columns: repeat(20, 1fr);
  gap: 2px;
  height: 8px;
}
.meter span {
  border: 1px solid var(--pd-color-border);
}
.meter span.on {
  background: var(--pd-color-text);
  border-color: var(--pd-color-text);
}
.warn .meter span.on {
  background: var(--pd-color-warning);
  border-color: var(--pd-color-warning);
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
