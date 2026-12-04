<template>
  <div class="panel">
    <section class="sec">
      <p class="status" role="status">
        <span class="dot" :class="event.phase" aria-hidden="true"></span>{{ statusLine(event, "host") }}
      </p>
      <p class="expiry" :class="{ urgent: expiry.urgent }">
        <PIcon v-if="expiry.urgent" name="alert" :size="14" />{{ expiry.text }}
      </p>
    </section>

    <button v-if="event.phase === 'live'" type="button" class="btn primary wide" @click="$emit('present')">
      <PIcon name="qr" :size="18" /> Present <kbd>P</kbd>
    </button>

    <section v-if="event.phase === 'live'" class="sec">
      <p class="eyebrow">Attendee link</p>
      <div class="attendee">
        <PQr class="small-qr" :value="event.attendeeLink" label="QR code for the attendee link" />
        <div class="attendee-text">
          <code class="link" :title="event.attendeeLink">{{ middle(event.attendeeLink) }}</code>
          <div class="row">
            <button type="button" class="btn quiet" @click="copy('attendee', event.attendeeLink)">
              <PIcon :name="copied === 'attendee' ? 'check' : 'copy'" :size="16" /> {{ copied === "attendee" ? "Copied" : "Copy" }}
            </button>
            <button type="button" class="btn quiet" @click="share(event.attendeeLink)"><PIcon name="open" :size="16" /> Share</button>
          </div>
        </div>
      </div>
    </section>

    <section class="sec">
      <p class="eyebrow">Usage</p>
      <ul class="usage">
        <li v-for="u in rows" :key="u.label" :class="{ warn: u.warn }">
          <span class="u-label">{{ u.label }}</span>
          <span class="u-text">{{ u.text }}</span>
          <span class="meter" role="meter" :aria-valuenow="u.used" :aria-valuemin="0" :aria-valuemax="u.max" :aria-label="u.label">
            <span :style="{ transform: `scaleX(${Math.min(1, u.ratio)})` }"></span>
          </span>
          <span v-if="u.warn" class="u-warn"><PIcon name="alert" :size="14" />{{ warnText(u) }}</span>
          <span v-else-if="u.hint" class="u-hint">{{ u.hint }}</span>
        </li>
      </ul>
    </section>

    <section class="sec">
      <p class="eyebrow">Host link</p>
      <p class="hint">Lets you post and end this event from any device. Keep it private: never show it on screen.</p>
      <div class="row">
        <button type="button" class="btn quiet" @click="copy('host', event.hostLink)">
          <PIcon :name="copied === 'host' ? 'check' : 'copy'" :size="16" /> {{ copied === "host" ? "Copied" : "Copy" }}
        </button>
        <button type="button" class="btn quiet" :aria-expanded="phoneQr" @click="phoneQr = !phoneQr"><PIcon name="phone" :size="16" /> Post from your phone</button>
      </div>
      <div v-if="phoneQr" class="phone-qr">
        <PQr class="small-qr" :value="event.hostLink" label="QR code for your host link. Scan only with your own phone." />
        <p class="hint"><PIcon name="lock" :size="14" /> Scan with your own phone only. Anyone with this code can post as you.</p>
      </div>
    </section>

    <section class="sec controls">
      <button v-if="event.phase === 'live'" type="button" class="btn quiet wide" @click="$emit('end')">End event…</button>
      <button type="button" class="btn danger wide" @click="$emit('delete')">Delete now…</button>
      <button type="button" class="btn link" @click="$emit('leave')">Leave</button>
    </section>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import { expiryLine, PLAN, statusLine, usage, type ProtoEvent } from "../../mock-event";

type UsageRow = ReturnType<typeof usage>[number];

export default defineComponent({
  components: { PIcon, PQr },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    now: { type: Number, required: true },
  },
  emits: ["present", "end", "delete", "leave"],
  data: () => ({ copied: "" as "" | "attendee" | "host", phoneQr: false }),
  computed: {
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    rows(): UsageRow[] {
      return usage(this.event);
    },
  },
  methods: {
    statusLine,
    middle(link: string): string {
      const bare = link.replace(/^https?:\/\//, "");
      return bare.length > 34 ? `${bare.slice(0, 20)}…${bare.slice(-10)}` : bare;
    },
    warnText(u: UsageRow): string {
      if (u.label === "Connected") return u.used >= PLAN.maxAttendees ? "Full: new people can’t join until someone leaves" : `${u.max - u.used} places left`;
      if (u.label === "Posts") return u.used >= u.max ? "No posts left" : `${u.max - u.used} posts left`;
      return u.used >= u.max ? "Full: post text or links instead" : `${Math.round((u.max - u.used) / 1_000_000)} MB left`;
    },
    copy(which: "attendee" | "host", text: string) {
      void navigator.clipboard?.writeText(text).catch(() => {});
      this.copied = which;
      setTimeout(() => (this.copied = ""), 2000);
    },
    share(url: string) {
      if (navigator.share) void navigator.share({ url }).catch(() => {});
      else this.copy("attendee", url);
    },
  },
});
</script>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.sec p {
  margin: 0;
}
.eyebrow {
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  text-transform: var(--eyebrow-case, none);
}
.status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--pd-color-text-secondary);
}
.dot.live {
  background: var(--pd-color-success);
}
.expiry,
.hint {
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
}
.expiry.urgent {
  color: var(--pd-color-danger);
  font-weight: 600;
}
.expiry :deep(svg),
.hint :deep(svg),
.u-warn :deep(svg) {
  vertical-align: -2px;
  margin-right: 4px;
}
.attendee {
  display: flex;
  gap: 12px;
  align-items: center;
}
.small-qr {
  width: 96px;
  flex: none;
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.attendee-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.link {
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  overflow-wrap: anywhere;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.phone-qr {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface);
}
.usage {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.usage li {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 8px;
  font-size: var(--pd-type-footnote-size);
}
.u-text {
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.meter {
  grid-column: 1 / -1;
  height: 4px;
  border-radius: 2px;
  background: var(--pd-color-border);
  overflow: hidden;
}
.meter span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: left;
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.warn .meter span {
  background: var(--pd-color-warning, var(--pd-color-danger));
}
.u-warn,
.u-hint {
  grid-column: 1 / -1;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.u-warn {
  color: var(--pd-color-text);
  font-weight: 600;
}
.controls {
  gap: 8px;
}
.btn {
  min-height: var(--pd-size-control);
  padding: 0 14px;
  border-radius: var(--pd-radius-control);
  border: 0;
  font: inherit;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}
.btn.wide {
  width: 100%;
}
.btn.primary {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.btn.quiet {
  background: var(--pd-color-surface);
  color: var(--pd-color-accent-text);
  box-shadow: inset 0 0 0 1px var(--pd-color-border);
}
.btn.danger {
  background: none;
  color: var(--pd-color-danger);
  box-shadow: inset 0 0 0 1px var(--pd-color-border);
}
.btn.link {
  background: none;
  color: var(--pd-color-accent-text);
  min-height: 32px;
}
kbd {
  font: inherit;
  font-size: 11px;
  opacity: 0.75;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid currentColor;
}
@media (pointer: coarse) {
  kbd {
    display: none;
  }
}
</style>
