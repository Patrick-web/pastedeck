<template>
  <article class="card" :class="[`kind-${kind}`, { mine, grouped }]" :style="kindStyle" data-test="paste-card" :data-kind="kind">
    <!-- Who, unless grouped under the previous card or every post is from the same sender -->
    <header v-if="!grouped && !hideSender" class="head">
      <span class="who" :style="mine ? undefined : { '--who': deviceColourVar(entry.from) }" data-test="sender">{{ mine ? "You" : entry.fromName || "A device that left" }}</span>
      <span v-if="mine && toLabel" class="to">→ {{ toLabel }}</span>
      <time class="when pd-num" :datetime="isoTime" data-test="time">{{ timeLabel }}</time>
    </header>

    <div class="body">
      <!-- Copy sits in the corner of the box, which keeps room for it so it never covers the text.
           With a mouse it shows on hover or focus; on touch it is always there, as an icon. -->
      <button v-if="cornerCopy" class="corner-copy" :class="{ shown: copied || copyFailed }" type="button" data-test="copy" @click="copy">
        <PIcon :name="copied ? 'check' : 'copy'" :size="14" /> <span class="copy-word">{{ copyLabel }}</span>
      </button>

      <!-- One-time code -->
      <div v-if="kind === 'otp'" class="otp box pd-num" dir="ltr" data-test="paste-text">{{ spacedCode }}</div>

      <!-- Link: shown as text, never fetched -->
      <div v-else-if="kind === 'link'" class="link" data-test="paste-text">
        <span class="link-icon"><PIcon name="link" :size="18" /></span>
        <span class="link-text">
          <span class="domain">{{ linkParts.domain }}</span>
          <span v-if="linkParts.path" class="path">{{ linkParts.path }}</span>
        </span>
      </div>

      <!-- Code -->
      <div v-else-if="kind === 'code'" class="code box" data-test="paste-code">
        <!-- Board detail 5: a terminal with a line-number gutter and a still block cursor -->
        <div class="term">
          <pre class="gutter" aria-hidden="true" data-test="gutter">{{ gutter }}</pre>
          <pre v-highlightjs class="src"><code>{{ text }}</code><span class="cursor" aria-hidden="true"></span></pre>
        </div>
      </div>

      <!-- Formatted text -->
      <div v-else-if="kind === 'markdown'" class="md box">
        <div ref="clampEl" class="clamp" :class="{ open: showAll }" dir="auto" data-test="paste-text"><MarkdownView :source="text" /></div>
        <button v-if="clamped" class="more" type="button" data-test="show-all" :aria-expanded="showAll ? 'true' : 'false'" @click="showAll = !showAll">{{ showAll ? "Show less" : "Show all" }}</button>
      </div>

      <!-- Image -->
      <div v-else-if="kind === 'image' && file" class="images">
        <button class="thumb" type="button" data-test="paste-image" :aria-label="`View ${file.file_name}`" @click="$emit('open', entry)">
          <img :src="file.file_url" :alt="file.file_name" />
        </button>
      </div>

      <!-- File -->
      <template v-else-if="kind === 'file' && file">
        <div class="file" data-test="paste-file">
          <span class="file-icon"><PIcon :name="fileIcon(file.file_name, file.file_type)" :size="22" data-test="file-icon" /></span>
          <span class="file-text">
            <span class="file-name" :title="file.file_name">{{ middleOfName(file.file_name, 34) }}</span>
            <span class="file-meta pd-num"><template v-if="ext !== '?'">{{ ext }} · </template>{{ readout(formatBytes(file.file_size)) }}</span>
          </span>
        </div>
        <FilePreview :url="file.file_url" :name="file.file_name" :mime="file.file_type" :size="file.file_size" />
      </template>

      <!-- Plain text -->
      <div v-else class="box">
        <p ref="clampEl" class="text clamp" :class="{ open: showAll }" dir="auto" data-test="paste-text">{{ text }}</p>
        <!-- Past eight lines the box is cut off; this opens the rest (Copy always takes all of it) -->
        <button v-if="clamped" class="more" type="button" data-test="show-all" :aria-expanded="showAll ? 'true' : 'false'" @click="showAll = !showAll">{{ showAll ? "Show less" : "Show all" }}</button>
      </div>
    </div>

    <footer v-if="hasFoot" class="foot" :class="{ split: showDelivery }">
      <div v-if="showDelivery && summary" class="delivery" :class="`tone-${summary.tone}`" role="status">
        <span class="sr-only" data-test="delivery">{{ summary.label }}</span>
        <!-- Board detail 3: one LED per device, numbered as on the room board -->
        <span v-if="leds" class="leds" aria-hidden="true">
          <span v-for="l in leds" :key="l.id" class="led" :class="`led-${l.state === 'refused' ? 'failed' : l.state}`" :title="l.label" data-test="led">
            <span class="led-box">
              <i v-for="n in LED_STEPS" :key="n" :class="{ on: n <= l.lit }"></i>
              <svg v-if="l.state === 'failed' || l.state === 'refused'" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" /></svg>
            </span>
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
        <button v-if="copyable && kind === 'link'" class="btn icon" type="button" data-test="copy" :aria-label="copyLabel" @click="copy">
          <PIcon :name="copied ? 'check' : 'copy'" :size="16" />
        </button>
        <button v-if="kind === 'image'" class="btn" type="button" data-test="view" @click="$emit('open', entry)">
          <PIcon name="image" :size="16" /> View
        </button>
        <!-- Images: Save on the card as well as in the viewer, yours too. Other files: only ones you received. -->
        <a v-if="file && (kind === 'image' || !mine)" class="btn" data-test="save" :href="file.file_url" :download="file.file_name">
          <PIcon name="save" :size="16" /> Save
        </a>
      </div>
    </footer>
  </article>
</template>

<script lang="ts">
/**
 * One entry in the timeline: a paste from you or another device.
 * Props: `entry` (a TimelineEntry), `names` (current
 * device names by id, for "→ Phone"), `grouped` (hide the header under the
 * previous card from the same sender), `number` (P3 on the silkscreen line) and
 * `devices` (board order, for the delivery LEDs D1, D2…).
 * Circuit board details, kept to what carries meaning: terminal code, delivery LEDs, numbers as readouts.
 * Emits `open(entry)` to view an image and `retry(entry)` to send a failed paste again.
 * Text is never rendered as HTML: formatted text goes through renderMarkdown (vnodes),
 * links through linkUrl, code through v-highlightjs.
 */
import { defineComponent, h, type PropType } from "vue";
import { fileIcon } from "../pastes/fileKind";
import { middleOfName } from "../pastes/fileName";
import PIcon from "./PIcon.vue";
import FilePreview from "./preview/FilePreview.vue";
import { renderMarkdown } from "./markdown";
import { textLook } from "./textKind";
import { canResend, createSlotMemory, deliveryLeds, deliverySummary, LED_STEPS, relativeTime, type DeliveryLed, type DeliverySummary } from "./delivery";
import { readout, type CardKind } from "./card/marks";
import type { ListedFilePaste } from "../pastes/types";
import type { TimelineEntry } from "../timeline/types";
import { deviceColourVar } from "../room/deviceColour";

/** The kinds with a colour of their own (theme.ts --pd-kind-*): code, links, files and images. */
const KIND_COLOURS: Partial<Record<string, string>> = {
  code: "var(--pd-kind-code)",
  link: "var(--pd-kind-link)",
  file: "var(--pd-kind-file)",
  image: "var(--pd-kind-image)",
};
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
  components: { FilePreview, PIcon, MarkdownView },
  props: {
    entry: { type: Object as PropType<TimelineEntry>, required: true },
    /** Device names by id, for who your paste went to. */
    names: { type: Object as PropType<Record<string, string>>, default: () => ({}) },
    /** The time now (ms), ticked by the screen, for "now", "5 min" or the time of day. */
    now: { type: Number, default: () => Date.now() },
    grouped: { type: Boolean, default: false },
    /** Every post on the screen is from the same sender (the host's own event): no header. */
    hideSender: { type: Boolean, default: false },
    /** Show delivery only while it needs attention (sending, failed), not once sent (events). */
    quietSent: { type: Boolean, default: false },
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
  data: () => ({ copied: false, copyFailed: false, STEPS, LED_STEPS, showAll: false, clamped: false, sizeWatch: null as ResizeObserver | null }),
  watch: {
    // Learn the board's places even before any of your pastes needs them.
    devices: {
      handler(order: string[] | null) {
        if (order) slots.remember(order);
      },
      immediate: true,
    },
  },
  mounted() {
    this.measure();
    const el = this.$refs.clampEl as HTMLElement | undefined;
    if (el && typeof ResizeObserver !== "undefined") {
      this.sizeWatch = new ResizeObserver(() => this.measure());
      this.sizeWatch.observe(el);
    }
  },
  beforeUnmount() {
    this.sizeWatch?.disconnect();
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
    /** The card's kind colour, for its markers (link and file icons, the code cursor, the image frame). */
    kindStyle(): Record<string, string> | undefined {
      const colour = KIND_COLOURS[this.kind];
      return colour ? { "--kind": colour } : undefined;
    },
    kind(): Kind {
      const p = this.entry.paste;
      if (p.paste_type === "text") return textLook(p.text_content);
      return p.paste_type;
    },
    timeLabel(): string {
      return relativeTime(this.entry.at, this.now);
    },
    isoTime(): string {
      return new Date(this.entry.at).toISOString();
    },
    toLabel(): string {
      if (this.entry.to === "everyone") return "";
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
    /** Text, formatted text, codes and code: Copy lives in the box's corner, not the footer. */
    cornerCopy(): boolean {
      return this.copyable && this.kind !== "link";
    },
    /** The footer only when it has something: delivery, Send again, or a link's, image's or file's buttons. */
    hasFoot(): boolean {
      return this.showDelivery || this.canRetry || this.kind === "link" || this.kind === "image" || (!!this.file && !this.mine);
    },
    copyLabel(): string {
      return this.copied ? "Copied" : this.copyFailed ? "Couldn't copy" : "Copy";
    },
    summary(): DeliverySummary | null {
      return this.mine && this.entry.delivery ? deliverySummary(this.entry.delivery) : null;
    },
    /** The delivery line, unless it's done and the screen only wants it while it needs attention. */
    showDelivery(): boolean {
      return !!this.summary && !(this.quietSent && this.summary.tone === "sent");
    },
    litSteps(): number {
      const p = this.summary?.progress ?? 0;
      return p >= 1 ? STEPS : Math.min(STEPS - 1, Math.floor(p * STEPS));
    },
    leds(): DeliveryLed[] | null {
      if (!this.devices || !this.mine || !this.entry.delivery) return null;
      return deliveryLeds(this.entry.delivery, this.devices, this.names, slots);
    },
    gutter(): string {
      return Array.from({ length: this.lineCount }, (_, i) => String(i + 1)).join("\n");
    },
    canRetry(): boolean {
      return this.mine && Object.values(this.entry.delivery ?? {}).some(canResend);
    },
  },
  methods: {
    fileIcon,
    deviceColourVar,
    formatBytes,
    readout,
    middleOfName,
    /** Whether the clamped text shows less than all of itself (kept while it is open). */
    measure() {
      const el = this.$refs.clampEl as HTMLElement | undefined;
      if (!el || this.showAll) return;
      this.clamped = el.scrollHeight > el.clientHeight + 1;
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
/* Same device as the paste above: 12px instead of the feed's 24px, so a run reads as one */
.card.grouped {
  margin-top: -12px;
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
/* Another device's name in its own colour (deviceColour.ts); yours in the ink. */
.who {
  font-weight: 700;
  color: var(--who, var(--pd-color-text));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* "You" never shrinks; the device it went to does */
.mine .who {
  flex: none;
}
.to {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* When: pushed to the right, across from the sender */
.when {
  margin-left: auto;
  flex: none;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.body {
  position: relative;
  min-width: 0;
}
/* Text, codes and code sit in the same sunken box. */
.box {
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border-strong);
  padding: 10px 12px;
}
.code.box {
  padding: 0;
}
.corner-copy {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  cursor: pointer;
}
/* The box keeps the corner free for Copy, so the button never sits on the text. */
.body:has(> .corner-copy) > .box:not(.code) {
  padding-right: 96px;
}
.body:has(> .corner-copy) > .code .src {
  padding-right: 96px;
}
/* Touch screens: always shown, as a 40 px icon (its name stays for screen readers), so the text keeps its width. */
@media (hover: none) {
  .corner-copy {
    min-width: 40px;
    min-height: 40px;
    padding: 0;
    justify-content: center;
    top: 4px;
    right: 4px;
  }
  .copy-word {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .corner-copy.shown {
    min-width: 0;
    padding: 0 10px;
  }
  .corner-copy.shown .copy-word {
    position: static;
    width: auto;
    height: auto;
    clip-path: none;
  }
  .body:has(> .corner-copy) > .box:not(.code),
  .body:has(> .corner-copy) > .code .src {
    padding-right: 52px;
  }
}
/* With a mouse: out of the way until you point at the post (or tab to it). Touch screens always show it. */
@media (hover: hover) {
  .corner-copy {
    opacity: 0;
    transition: opacity 120ms steps(2, end);
  }
  .card:hover .corner-copy,
  .card:focus-within .corner-copy,
  .corner-copy.shown {
    opacity: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .corner-copy {
    transition: none;
  }
}
/* Eight lines, cut inside the box's padding so no part of a ninth line shows */
.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 8;
  line-clamp: 8;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.clamp.open {
  display: block;
  -webkit-line-clamp: unset;
  line-clamp: none;
}
.more {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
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
  color: var(--kind);
  border: 1px solid var(--kind);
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
/* (5) Code as a terminal: line-number gutter, a still block cursor. */
.code {
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border-strong);
  overflow: hidden;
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
  background: var(--kind, var(--pd-color-text));
}
.code pre code {
  display: inline;
  background: none;
  padding: 0;
}
/* Long emails and links in formatted text wrap rather than run past the box */
.md {
  overflow-wrap: anywhere;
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
/* The image spans the card at its own shape, up to a height that keeps the feed moving; past
   that it's cropped to fill (centred). View shows all of it. */
.thumb {
  display: block;
  width: 100%;
  padding: 0;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
  cursor: zoom-in;
}
.thumb img {
  display: block;
  width: 100%;
  height: auto;
  max-height: min(420px, 55vh);
  object-fit: cover;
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
  border: 1px solid var(--pd-color-border-strong);
  color: var(--pd-color-text);
  flex: none;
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
.mine .foot.split {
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
/* Status colours: blue while on its way, green once there, red when it failed */
.tone-pending {
  color: var(--pd-color-info);
}
.tone-sent {
  color: var(--pd-color-success);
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
  background: currentColor;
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
/* Pressed: the same feedback for a finger, the moment it lands */
.btn:active {
  border-color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .btn:hover {
    border-color: var(--pd-color-text);
  }
}
.btn.icon {
  padding: 0 10px;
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
/* The file's preview sits under its name row, apart from it */
.file + .file-preview {
  margin-top: 12px;
}
/* Phones: the card's keys (View, Save, Open, Send again) fill the width, shared equally; icon keys keep their size */
@media (max-width: 600px) {
  .actions {
    flex: 1 1 180px;
  }
  .actions > .btn:not(.icon) {
    flex: 1 1 0;
    justify-content: center;
  }
}
</style>
