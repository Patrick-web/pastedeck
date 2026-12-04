<template>
  <article class="card" :class="[`kind-${kind}`, { mine, grouped }]" data-test="paste-card" :data-kind="kind">
    <header v-if="!grouped" class="head">
      <span class="who" data-test="sender">{{ mine ? "You" : entry.fromName || "A device that left" }}</span>
      <span v-if="mine && toLabel" class="to">→ {{ toLabel }}</span>
      <span class="time pd-num" data-test="time">{{ time }}</span>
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
        <pre v-highlightjs><code>{{ text }}</code></pre>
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
          <span class="file-meta pd-num">{{ formatBytes(file.file_size) }}</span>
        </span>
      </div>

      <!-- Plain text -->
      <p v-else class="text clamp" dir="auto" data-test="paste-text">{{ text }}</p>
    </div>

    <footer class="foot">
      <div v-if="summary" class="delivery" :class="`tone-${summary.tone}`" role="status" data-test="delivery">
        <PIcon v-if="summary.tone === 'sent'" name="check" :size="16" />
        <PIcon v-else-if="summary.tone === 'failed'" name="alert" :size="16" />
        <span v-else class="steps" aria-hidden="true"><i v-for="i in STEPS" :key="i" :class="{ on: i <= litSteps }"></i></span>
        <span class="pd-num">{{ summary.label }}</span>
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
 * previous card from the same sender).
 * Emits `open(entry)` to view an image and `retry(entry)` to send a failed paste again.
 * Text is never rendered as HTML: formatted text goes through renderMarkdown (vnodes),
 * links through linkUrl, code through v-highlightjs.
 */
import { defineComponent, h, type PropType } from "vue";
import PIcon from "./PIcon.vue";
import { renderMarkdown } from "./markdown";
import { textLook, type TextLook } from "./textKind";
import { deliverySummary, relativeTime, type DeliverySummary } from "./delivery";
import type { ListedFilePaste } from "../pastes/types";
import type { TimelineEntry } from "../timeline/types";
import { formatBytes, linkUrl } from "../utils/index";

const MarkdownView = defineComponent({
  props: { source: { type: String, required: true } },
  setup(props) {
    return () => h("div", renderMarkdown(props.source));
  },
});

type Kind = TextLook | "code" | "image" | "file";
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
  },
  emits: {
    open: (entry: TimelineEntry) => Boolean(entry),
    retry: (entry: TimelineEntry) => Boolean(entry),
  },
  data: () => ({ copied: false, copyFailed: false, STEPS }),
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
    canRetry(): boolean {
      return this.mine && Object.values(this.entry.delivery ?? {}).some((d) => d.state === "failed");
    },
  },
  methods: {
    formatBytes,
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
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  min-width: 0;
}
.who {
  font-family: var(--pd-font-display);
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
.code {
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
  overflow: hidden;
}
.code-bar {
  display: flex;
  justify-content: space-between;
  padding: 6px 10px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.code pre {
  margin: 0;
  padding: 8px 10px 10px;
  max-height: 16em;
  overflow: auto;
  font-size: calc(var(--pd-type-code-size, 15px) * 0.86);
  line-height: 1.5;
  tab-size: 4;
}
.code pre code {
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
.delivery {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--pd-font-display);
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
  font-family: var(--pd-font-display);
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
</style>
