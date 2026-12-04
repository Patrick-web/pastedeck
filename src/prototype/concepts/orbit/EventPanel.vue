<template>
  <div class="ev-panel">
    <button type="button" class="present" @click="$emit('present')">
      <PIcon name="desktop" :size="20" /> Present <kbd aria-hidden="true">P</kbd>
    </button>
    <p class="fine">Shows the QR code, the count and your latest post on the projector. Never this panel.</p>

    <section class="part" aria-labelledby="ev-att-link">
      <h2 id="ev-att-link">Attendee link</h2>
      <div class="link-row">
        <div class="qr-small"><PQr :value="event.attendeeLink" label="QR code for the attendee link" /></div>
        <div class="link-text">
          <code class="link" :title="event.attendeeLink">{{ middle(event.attendeeLink) }}</code>
          <div class="btns">
            <button type="button" class="btn" @click="copy('attendee', event.attendeeLink)">
              <PIcon :name="copied === 'attendee' ? 'check' : 'copy'" :size="16" />{{ copied === "attendee" ? "Copied" : "Copy" }}
            </button>
            <button v-if="canShare" type="button" class="btn" @click="share(event.attendeeLink, 'Join my event')"><PIcon name="open" :size="16" />Share</button>
          </div>
          <p v-if="copyFailed === 'attendee'" class="warn-text" role="alert">Couldn’t copy. Select the link and copy it.</p>
        </div>
      </div>
      <p v-if="event.files === 'live'" class="live-note">
        <PIcon name="alert" :size="16" />
        <span><b>Files are shared live.</b> Only people connected when you post a file get it. Text and links are kept for everyone.</span>
      </p>
    </section>

    <section class="part" aria-labelledby="ev-usage">
      <h2 id="ev-usage">Usage</h2>
      <div v-for="row in rows" :key="row.label" class="meter-row" :class="{ warn: row.warn }">
        <div class="meter-head">
          <span>{{ row.label }}</span>
          <span class="meter-num">{{ row.text }}</span>
        </div>
        <div class="meter" role="meter" :aria-label="row.label" :aria-valuenow="row.used" aria-valuemin="0" :aria-valuemax="row.max" :aria-valuetext="row.text">
          <span :style="{ transform: `scaleX(${Math.min(1, row.ratio)})` }"></span>
        </div>
        <p v-if="row.warn" class="warn-text"><PIcon name="alert" :size="14" />{{ row.warning }}</p>
        <p v-else-if="row.hint" class="fine">{{ row.hint }}</p>
      </div>
    </section>

    <section class="part" aria-labelledby="ev-host-link">
      <h2 id="ev-host-link">Host link</h2>
      <p class="fine">Brings you back to this view. Anyone with it can post as you: never project it.</p>
      <div class="btns">
        <button type="button" class="btn" @click="copy('host', event.hostLink)">
          <PIcon :name="copied === 'host' ? 'check' : 'copy'" :size="16" />{{ copied === "host" ? "Copied" : "Copy" }}
        </button>
        <button type="button" class="btn" @click="$emit('phone')"><PIcon name="phone" :size="16" />Post from your phone</button>
      </div>
      <p v-if="copyFailed === 'host'" class="warn-text" role="alert">Couldn’t copy. Select the link and copy it.</p>
    </section>

    <section class="part controls" aria-label="Event controls">
      <button v-if="event.phase === 'live'" type="button" class="btn wide" @click="$emit('end')">End event…</button>
      <button type="button" class="btn wide danger" @click="$emit('delete')">Delete…</button>
      <button type="button" class="btn wide plain" @click="$emit('leave')">Leave</button>
    </section>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import { usage, type ProtoEvent } from "../../mock-event";

export default defineComponent({
  components: { PIcon, PQr },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
  },
  emits: ["present", "phone", "end", "delete", "leave"],
  data: () => ({
    copied: null as "attendee" | "host" | null,
    copyFailed: null as "attendee" | "host" | null,
    canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
  }),
  computed: {
    rows() {
      return usage(this.event).map((row) => {
        const left = row.max - row.used;
        let warning: string;
        if (row.label === "Posts") warning = left <= 0 ? "No posts left: this event has used all its posts" : `${left} posts left`;
        else if (row.label === "Connected") warning = left <= 0 ? "Full: new people can’t join until someone leaves" : `Nearly full: room for ${left} more`;
        else warning = left <= 0 ? `${row.label} used up. Text and links still work.` : `Nearly used up: ${Math.round(left / 1_000_000)} MB left`;
        return { ...row, warning };
      });
    },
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
        setTimeout(() => {
          if (this.copied === which) this.copied = null;
        }, 2000);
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
button {
  font: inherit;
  color: inherit;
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
  border-top: 1px solid var(--pd-color-border);
}
.part:first-of-type {
  margin-top: 8px;
}
.present {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: var(--pd-size-control);
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-weight: 650;
  cursor: pointer;
}
kbd {
  font: 600 11px/1 var(--pd-font-mono);
  padding: 3px 5px;
  border-radius: 4px;
  background: color-mix(in oklab, var(--pd-color-on-accent) 22%, transparent);
}
.fine {
  margin: 4px 0 0;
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
  font-family: var(--pd-font-mono);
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
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 600;
  font-size: var(--pd-type-footnote-size);
  cursor: pointer;
}
.btn:hover {
  background: color-mix(in oklab, var(--pd-color-accent) 12%, var(--pd-color-surface-sunken));
}
.btn.wide {
  width: 100%;
  min-height: var(--pd-size-target);
}
.btn.danger {
  color: var(--pd-color-danger);
}
.btn.plain {
  background: none;
  color: var(--pd-color-text-secondary);
}
.controls {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.live-note {
  display: flex;
  gap: 8px;
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: var(--pd-radius-control);
  background: color-mix(in oklab, var(--pd-color-warning) 14%, var(--pd-color-surface));
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
.live-note :deep(svg) {
  flex: none;
  margin-top: 2px;
  color: var(--pd-color-warning);
}
.meter-row + .meter-row {
  margin-top: 12px;
}
.meter-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--pd-type-footnote-size);
}
.meter-num {
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.meter {
  margin-top: 5px;
  height: 6px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--pd-color-surface-sunken);
}
.meter span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: 0 50%;
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.warn .meter span {
  background: var(--pd-color-warning);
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
