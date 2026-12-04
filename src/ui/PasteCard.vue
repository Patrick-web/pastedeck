<template>
  <article class="card" :class="[`kind-${kind}`, { mine, grouped }]" data-test="paste-card" :data-kind="kind">
    <!-- Board details (1, 2, 4): footprint pins, pin 1, the trace in (others) or bus out (yours), silkscreen line and chip marking -->
    <span class="pins" aria-hidden="true"></span>
    <span class="pin1" aria-hidden="true"></span>
    <span class="trace" aria-hidden="true"><i v-if="!mine" class="via"></i></span>
    <div class="silk" aria-hidden="true">
      <span data-test="silk">{{ silk }}</span><b class="chip" data-test="chip">{{ chip }}</b>
    </div>
    <header v-if="!grouped" class="head">
      <span class="who" data-test="sender">{{ mine ? "You" : entry.fromName || "A device that left" }}</span>
      <span v-if="mine && toLabel" class="to">→ {{ toLabel }}</span>
      <span class="time pd-num" data-test="time">{{ readout(time) }}</span>
    </header>

    <div class="body">
      <!-- One-time code -->
      <div v-if="kind === 'otp'" class="otp pd-num" dir="ltr" data-test="paste-text">{{ spacedCode }}</div>

      <!-- Link: shown as text, never fetched -->
      <div v-else-if="kind === 'link'" class="link" data-test="paste-text">
        <span class="link-icon"><PIcon name="link" :size="18" /></span>
        <span class="link-text">
          <span class="domain">{{ linkParts.domain }}</span>
          <span v-if="linkParts.path" class="path">{{ linkParts.path }}</span>
        </span>
      </div>

      <!-- Code -->
      <div v-else-if="kind === 'code'" class="code" data-test="paste-code">
        <div class="code-bar"><span>Code</span><span class="pd-num">{{ lineCount }} {{ lineCount === 1 ? "line" : "lines" }}</span></div>
        <!-- Board detail 5: a terminal with a line-number gutter and a still block cursor -->
        <div class="term">
          <pre class="gutter" aria-hidden="true" data-test="gutter">{{ gutter }}</pre>
          <pre v-highlightjs class="src"><code>{{ text }}</code><span class="cursor" aria-hidden="true"></span></pre>
        </div>
      </div>

      <!-- Formatted text -->
      <div v-else-if="kind === 'markdown'" class="md clamp" dir="auto" data-test="paste-text"><MarkdownView :source="text" /></div>

      <!-- Image -->
      <div v-else-if="kind === 'image' && file" class="images">
        <button class="thumb" type="button" data-test="paste-image" :aria-label="`View ${file.file_name}`" @click="$emit('open', entry)">
          <img :src="file.file_url" :alt="file.file_name" />
        </button>
      </div>

      <!-- File -->
      <div v-else-if="kind === 'file' && file" class="file" data-test="paste-file">
        <span class="file-icon"><PIcon name="file" :size="22" /><b>{{ ext }}</b></span>
        <span class="file-text">
          <span class="file-name" :title="file.file_name">{{ middle(file.file_name) }}</span>
          <span class="file-meta pd-num">{{ readout(formatBytes(file.file_size)) }}</span>
        </span>
      </div>

      <!-- Plain text -->
      <p v-else class="text clamp" dir="auto" data-test="paste-text">{{ text }}</p>
    </div>

    <footer class="foot">
      <div v-if="summary" class="delivery" :class="`tone-${summary.tone}`" role="status">
        <span class="sr-only" data-test="delivery">{{ summary.label }}</span>
        <!-- Board detail 3: one LED per device, numbered as on the room board -->
        <span v-if="leds" class="leds" aria-hidden="true">
          <span v-for="l in leds" :key="l.id" class="led" :class="`led-${l.state}`" :title="l.label" data-test="led">
            <span class="led-box">
              <i v-for="n in LED_STEPS" :key="n" :class="{ on: n <= l.lit }"></i>
              <svg v-if="l.state === 'failed'" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" /></svg>
            </span>
            <span class="led-ref">{{ l.ref }}</span>
          </span>
        </span>
        <span v-else class="line" aria-hidden="true">
          <PIcon v-if="summary.tone === 'sent'" name="check" :size="16" />
          <PIcon v-else-if="summary.tone === 'failed'" name="alert" :size="16" />
          <span v-else class="steps"><i v-for="i in STEPS" :key="i" :class="{ on: i <= litSteps }"></i></span>
          <span class="pd-num" data-test="delivery-line">{{ readout(summary.label) }}</span>
        </span>
      </div>
      <div class="actions">
        <button v-if="canRetry" class="btn" type="button" data-test="retry" @click="$emit('retry', entry)">Send again</button>
        <button v-if="kind === 'link'" class="btn" type="button" data-test="open-link" @click="openLink">
          <PIcon name="open" :size="16" /> Open
        </button>
        <button v-if="copyable" class="btn" :class="{ icon: kind === 'link' }" type="button" data-test="copy"
          :aria-label="kind === 'link' ? copyLabel : undefined" @click="copy">
          <PIcon :name="copied ? 'check' : 'copy'" :size="16" /><template v-if="kind !== 'link'"> {{ copyLabel }}</template>
        </button>
        <button v-if="kind === 'image'" class="btn" type="button" data-test="view" @click="$emit('open', entry)">
          <PIcon name="image" :size="16" /> View
        </button>
        <a v-if="file && !mine" class="btn" :class="{ icon: kind === 'image' }" data-test="save" :href="file.file_url"
          :download="file.file_name" :aria-label="kind === 'image' ? `Save ${file.file_name}` : undefined">
          <PIcon name="save" :size="16" /><template v-if="kind !== 'image'"> Save</template>
        </a>
      </div>
    </footer>
  </article>
</template>

<script lang="ts">
/**
 * One entry in the timeline: a paste from you or another device.
 * Props: `entry` (a TimelineEntry), `now` (ms, for "5 min"), `names` (current
 * device names by id, for "→ Phone"), `grouped` (hide the header under the
 * previous card from the same sender), `number` (P3 on the silkscreen line) and
 * `devices` (board order, for the delivery LEDs D1, D2…).
 * Circuit board details: footprint pins, trace, silkscreen line, chip marking,
 * terminal code, delivery LEDs, numbers as readouts.
 * Emits `open(entry)` to view an image and `retry(entry)` to send a failed paste again.
 * Text is never rendered as HTML: formatted text goes through renderMarkdown (vnodes),
 * links through linkUrl, code through v-highlightjs.
 */
import { defineComponent, h, type PropType } from "vue";
import PIcon from "./PIcon.vue";
import { renderMarkdown } from "./markdown";
import { textLook } from "./textKind";
import { createSlotMemory, deliveryLeds, deliverySummary, LED_STEPS, relativeTime, type DeliveryLed, type DeliverySummary } from "./delivery";
import { CHIP, readout, silkLine, type CardKind } from "./card/marks";
import { pasteBytes, type ListedFilePaste } from "../pastes/types";
import type { TimelineEntry } from "../timeline/types";
import { formatBytes, linkUrl } from "../utils/index";

const MarkdownView = defineComponent({
  props: { source: { type: String, required: true } },
  setup(props) {
    return () => h("div", renderMarkdown(props.source));
  },
});

type Kind = CardKind;
/** Where each device last sat on the room board, shared by every card so a device that left keeps its number. */
const slots = createSlotMemory();
/** The delivery meter: 20 cells, all bytes to all recipients (transfer.md). */
const STEPS = 20;

export default defineComponent({
  components: { PIcon, MarkdownView },
  props: {
    entry: { type: Object as PropType<TimelineEntry>, required: true },
    now: { type: Number, default: () => Date.now() },
    /** Device names by id, for who your paste went to. */
    names: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    grouped: { type: Boolean, default: false },
    /** The paste's place in the room timeline (P3); 0 for event posts, which have none. */
    number: { type: Number, default: 0 },
    /**
     * Room only: the other devices' ids in the order the board shows them (D1, D2…). Your pastes
     * then show one delivery LED per device; without it (events) they keep the delivery line.
     */
    devices: { type: Array as PropType<string[] | null>, default: null },
  },
  emits: {
    open: (entry: TimelineEntry) => Boolean(entry),
    retry: (entry: TimelineEntry) => Boolean(entry),
  },
  data: () => ({ copied: false, copyFailed: false, STEPS, LED_STEPS }),
  watch: {
    // Learn the board's places even before any of your pastes needs them.
    devices: {
      handler(order: string[] | null) {
        if (order) slots.remember(order);
      },
      immediate: true,
    },
  },
  computed: {
    mine(): boolean {
      return this.entry.from === "me";
    },
    text(): string {
      return this.entry.paste.text_content;
    },
    file(): ListedFilePaste | null {
      const p = this.entry.paste;
      return p.paste_type === "image" || p.paste_type === "file" ? p : null;
    },
    kind(): Kind {
      const p = this.entry.paste;
      if (p.paste_type === "text") return textLook(p.text_content);
      return p.paste_type;
    },
    time(): string {
      return relativeTime(this.entry.at, this.now);
    },
    toLabel(): string {
      if (this.entry.to === "everyone") return "Everyone";
      return this.names[this.entry.to] ?? "A device that left";
    },
    spacedCode(): string {
      const c = this.text.replace(/\s/g, "");
      return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
    },
    link(): string | null {
      return this.kind === "link" ? linkUrl(this.text) : null;
    },
    linkParts(): { domain: string; path: string } {
      const raw = this.text.trim().replace(/^https?:\/\//i, "");
      const slash = raw.indexOf("/");
      const domain = slash < 0 ? raw : raw.slice(0, slash);
      const path = slash < 0 ? "" : raw.slice(slash);
      return { domain: domain.replace(/^www\./, ""), path: path.length > 48 ? `${path.slice(0, 26)}…${path.slice(-16)}` : path };
    },
    lineCount(): number {
      return this.text.split("\n").length;
    },
    ext(): string {
      const name = this.file?.file_name ?? "";
      const dot = name.lastIndexOf(".");
      return dot > 0 ? name.slice(dot + 1).toUpperCase().slice(0, 4) : "?";
    },
    copyable(): boolean {
      return !this.file;
    },
    copyLabel(): string {
      return this.copied ? "Copied" : this.copyFailed ? "Couldn't copy" : "Copy";
    },
    summary(): DeliverySummary | null {
      return this.mine && this.entry.delivery ? deliverySummary(this.entry.delivery) : null;
    },
    litSteps(): number {
      const p = this.summary?.progress ?? 0;
      return p >= 1 ? STEPS : Math.min(STEPS - 1, Math.floor(p * STEPS));
    },
    leds(): DeliveryLed[] | null {
      if (!this.devices || !this.mine || !this.entry.delivery) return null;
      return deliveryLeds(this.entry.delivery, this.devices, this.names, slots);
    },
    chip(): string {
      return CHIP[this.kind];
    },
    silk(): string {
      return silkLine({ number: this.number, kind: this.kind, bytes: pasteBytes(this.entry.paste) });
    },
    gutter(): string {
      return Array.from({ length: this.lineCount }, (_, i) => String(i + 1)).join("\n");
    },
    canRetry(): boolean {
      return this.mine && Object.values(this.entry.delivery ?? {}).some((d) => d.state === "failed");
    },
  },
  methods: {
    formatBytes,
    readout,
    middle(name: string): string {
      if (name.length <= 34) return name;
      const dot = name.lastIndexOf(".");
      const tail = dot > 0 ? name.slice(dot - 6) : name.slice(-10);
      return `${name.slice(0, 34 - tail.length - 1)}…${tail}`;
    },
    async copy() {
      try {
        await navigator.clipboard.writeText(this.text);
        this.copied = true;
        setTimeout(() => (this.copied = false), 2000);
      } catch {
        this.copyFailed = true;
        setTimeout(() => (this.copyFailed = false), 3000);
      }
    },
    openLink() {
      if (this.link) window.open(this.link, "_blank", "noopener,noreferrer");
    },
  },
});
</script>

<style scoped>
.card {
  position: relative;
  background: var(--pd-color-surface);
  border: 1px solid var(--pd-color-border);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.card.mine {
  border-left: 3px solid var(--pd-color-text);
}
.card.grouped {
  margin-top: -6px;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-family: var(--pd-font-mono);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  min-width: 0;
}
.who {
  font-weight: 700;
  color: var(--pd-color-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.to {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.time {
  margin-left: auto;
  flex: none;
}
.body {
  min-width: 0;
}
.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 8;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.otp {
  font-family: var(--pd-font-display);
  font-size: 32px;
  line-height: 1.2;
  letter-spacing: 0.08em;
  font-weight: 600;
  padding: 4px 0;
}
.link {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
}
.link-icon {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 1px solid var(--pd-color-border);
  flex: none;
}
.link-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.domain {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.path {
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* (5) Code as a terminal: inverse title bar, line-number gutter, a still block cursor. */
.code {
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border-strong);
  overflow: hidden;
}
.code-bar {
  display: flex;
  justify-content: space-between;
  padding: 3px 10px;
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.term {
  display: flex;
  max-height: 16em;
  overflow-y: auto;
}
.code pre {
  margin: 0;
  padding: 8px 10px 10px;
  font-size: calc(var(--pd-type-code-size, 15px) * 0.86);
  line-height: 1.5;
  tab-size: 4;
}
.code .gutter {
  flex: none;
  padding-right: 8px;
  text-align: right;
  color: var(--pd-color-text-muted);
  border-right: 1px solid var(--pd-color-border-subtle);
  user-select: none;
}
.code .src {
  flex: 1;
  min-width: 0;
  overflow-x: auto;
}
.cursor {
  display: inline-block;
  width: 0.6em;
  height: 1.2em;
  margin-left: 1px;
  vertical-align: text-bottom;
  background: var(--pd-color-text);
}
.code pre code {
  display: inline;
  background: none;
  padding: 0;
}
.code :deep(.hljs-keyword),
.code :deep(.hljs-built_in) {
  font-weight: 700;
}
.code :deep(.hljs-string),
.code :deep(.hljs-addition) {
  color: var(--pd-color-success);
}
.code :deep(.hljs-comment),
.code :deep(.hljs-meta) {
  color: var(--pd-color-text-secondary);
  font-style: italic;
}
.code :deep(.hljs-number),
.code :deep(.hljs-deletion) {
  color: var(--pd-color-danger);
}
.md :deep(h3),
.md :deep(h4),
.md :deep(h5) {
  margin: 0 0 4px;
  font-size: var(--pd-type-headline-size);
}
.md :deep(p),
.md :deep(ul),
.md :deep(ol),
.md :deep(blockquote),
.md :deep(pre) {
  margin: 0 0 6px;
}
.md :deep(ul),
.md :deep(ol) {
  padding-left: 1.3em;
}
.md :deep(blockquote) {
  border-left: 3px solid var(--pd-color-border);
  padding-left: 10px;
  color: var(--pd-color-text-secondary);
}
.md :deep(code) {
  background: var(--pd-color-surface-sunken);
  padding: 1px 4px;
  font-size: 0.9em;
}
.md :deep(a) {
  color: var(--pd-color-text);
  text-decoration: underline;
}
.images {
  max-width: 560px;
}
.thumb {
  display: block;
  width: 100%;
  max-height: 280px;
  padding: 0;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
  cursor: zoom-in;
}
.thumb img {
  width: 100%;
  max-height: 278px;
  object-fit: contain;
  display: block;
}
.file {
  display: flex;
  gap: 12px;
  align-items: center;
}
.file-icon {
  position: relative;
  width: 44px;
  height: 52px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
  color: var(--pd-color-text-secondary);
  flex: none;
}
.file-icon b {
  position: absolute;
  bottom: 3px;
  font-family: var(--pd-font-display);
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--pd-color-text);
}
.file-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.file-name {
  font-weight: 500;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.file-meta {
  font-family: var(--pd-font-mono);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
}
.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.mine .foot {
  border-top: 1px solid var(--pd-color-border-subtle);
  padding-top: 8px;
}
.delivery,
.line {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  min-width: 0;
}
.tone-sent {
  color: var(--pd-color-text);
}
.tone-failed {
  color: var(--pd-color-danger);
}
.steps {
  display: inline-flex;
  gap: 2px;
}
.steps i {
  width: 3px;
  height: 10px;
  background: var(--pd-color-border);
}
.steps i.on {
  background: var(--pd-color-text);
}
.actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}
.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  min-width: 44px;
  justify-content: center;
  padding: 0 14px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
  font-family: var(--pd-font-mono);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-weight: 600;
  font-size: var(--pd-type-subhead-size);
  text-decoration: none;
  cursor: pointer;
}
.btn:hover {
  border-color: var(--pd-color-text);
}
.btn.icon {
  padding: 0 10px;
}
/* ---------- Board details (1, 2, 4): footprint, trace, silkscreen line, chip marking ---------- */
.pins {
  position: absolute;
  left: -6px;
  top: 34px;
  bottom: 12px;
  width: 5px;
  background: repeating-linear-gradient(to bottom, var(--pd-color-border-strong) 0 2px, transparent 2px 8px);
}
.mine .pins {
  left: -8px;
}
.pin1 {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 5px;
  height: 5px;
  background: var(--pd-color-text);
}
.silk {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: -2px;
  font-family: var(--pd-font-mono);
  font-size: 10px;
  line-height: 14px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-muted);
}
.silk > span {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chip {
  margin-left: auto;
  flex: none;
  padding: 0 5px;
  font-weight: 700;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
/* Others' cards: a thin trace comes in from the left and lands on a via. Yours: a solid bus goes out. */
.trace {
  position: absolute;
  top: 18px;
  left: -17px;
  width: 16px;
  height: 1px;
  background: var(--pd-color-border-strong);
}
.via {
  position: absolute;
  right: -4px;
  top: -3px;
  width: 7px;
  height: 7px;
  border: 1px solid var(--pd-color-text);
  background: var(--pd-color-surface);
}
.mine .trace {
  top: 17px;
  left: -19px;
  height: 3px;
  background: var(--pd-color-text);
}

/* ---------- Board detail 3: delivery LEDs. Empty: waiting; steps: sending; solid: sent; red X: failed. ---------- */
.leds {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
}
.led {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.led-box {
  position: relative;
  width: 14px;
  height: 14px;
  display: flex;
  gap: 1px;
  padding: 1px;
  border: 1px solid var(--pd-color-text);
}
.led-box i {
  flex: 1;
}
.led-box i.on {
  background: var(--pd-color-text);
}
.led-sent .led-box {
  background: var(--pd-color-text);
}
.led-waiting .led-box {
  border-color: var(--pd-color-text-muted);
}
.led-failed .led-box {
  border-color: var(--pd-color-danger);
  color: var(--pd-color-danger);
}
.led-box svg {
  position: absolute;
  inset: 1px;
  stroke: currentColor;
  stroke-width: 1.5;
  fill: none;
}
.led-ref {
  font-size: 9px;
  line-height: 1;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
}
.led-failed .led-ref {
  color: var(--pd-color-danger);
}
</style>
