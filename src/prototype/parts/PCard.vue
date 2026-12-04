<template>
  <article class="card" :class="[`kind-${paste.kind}`, { mine, grouped }]" :data-test="`card-${paste.kind}`">
    <header v-if="!grouped" class="head">
      <PAvatar v-if="!mine && sender" :device="sender" :size="24" />
      <span class="who">{{ mine ? "You" : sender?.name ?? "A device that left" }}</span>
      <span v-if="mine && !eventRole" class="to">→ {{ toLabel }}</span>
      <span class="time">{{ time }}</span>
    </header>

    <div class="body">
      <!-- One-time code -->
      <div v-if="paste.kind === 'otp'" class="otp" dir="ltr">{{ spacedCode }}</div>

      <!-- Link -->
      <div v-else-if="paste.kind === 'link'" class="link">
        <span class="favicon"><PIcon name="link" :size="18" /></span>
        <span class="link-text">
          <span class="domain">{{ link.domain }}</span>
          <span class="path">{{ link.path }}</span>
        </span>
      </div>

      <!-- Code -->
      <div v-else-if="paste.kind === 'code'" class="code">
        <div class="code-bar"><span class="lang">{{ languageLabel }}</span><span>{{ lineCount }} {{ lineCount === 1 ? "line" : "lines" }}</span></div>
        <pre><code v-html="highlighted"></code></pre>
      </div>

      <!-- Formatted text -->
      <div v-else-if="paste.kind === 'markdown'" class="md clamp" dir="auto"><MarkdownView :source="paste.text ?? ''" /></div>

      <!-- Images -->
      <div v-else-if="paste.kind === 'image'" class="images" :class="`n${Math.min(paste.files?.length ?? 1, 3)}`">
        <button v-for="file in paste.files" :key="file.name" class="thumb" type="button" :aria-label="`View ${file.name}`"
          @click="$emit('open', paste)">
          <img :src="file.url" :alt="file.name" />
        </button>
      </div>

      <!-- Files -->
      <ul v-else-if="paste.kind === 'file'" class="files">
        <li v-for="file in paste.files" :key="file.name" class="file">
          <span class="file-icon"><PIcon name="file" :size="22" /><b>{{ ext(file.name) }}</b></span>
          <span class="file-text">
            <span class="file-name" :title="file.name">{{ middle(file.name) }}</span>
            <span class="file-meta">{{ formatSize(file.size) }}{{ ext(file.name) === "?" ? " · no file type" : "" }}</span>
          </span>
        </li>
      </ul>

      <!-- Plain text -->
      <p v-else class="text clamp" dir="auto">{{ paste.text }}</p>

      <div v-if="paste.download !== undefined" class="arriving">
        <div class="bar"><span :style="{ transform: `scaleX(${paste.download})` }"></span></div>
        <span>Downloading and decrypting on this device… {{ Math.round(paste.download * 100) }}%</span>
      </div>
      <p v-if="paste.missed" class="missed">Shared live, not kept. Only people connected at the time got it.</p>

      <div v-if="paste.arriving !== undefined" class="arriving">
        <div class="bar"><span :style="{ transform: `scaleX(${paste.arriving})` }"></span></div>
        <span>Arriving from {{ sender?.name }}… {{ Math.round(paste.arriving * 100) }}%</span>
      </div>
    </div>

    <footer class="foot">
      <div v-if="mine && summary" class="delivery" :class="`tone-${summary.tone}`" role="status">
        <span class="ticks">
          <PIcon v-if="summary.tone === 'arrived'" name="checks" :size="16" />
          <PIcon v-else-if="summary.tone === 'sent'" name="check" :size="16" />
          <PIcon v-else-if="summary.tone === 'failed'" name="alert" :size="16" />
          <span v-else class="mini-bar"><span :style="{ transform: `scaleX(${summary.progress})` }"></span></span>
        </span>
        <span>{{ summary.label }}</span>
        <span v-if="!eventRole" class="who-got">
          <PAvatar v-for="t in targets" :key="t.device.id" :device="t.device" :size="22" :ring="t.ring" :progress="t.progress" />
        </span>
      </div>
      <div class="actions">
        <button v-if="failedReason && !eventRole" class="btn" type="button" @click="$emit('retry', paste)">Send again</button>
        <button v-else-if="primary" class="btn" :class="{ done: copied }" type="button" @click="act">
          <PIcon :name="copied ? 'check' : primary.icon" :size="16" /> {{ copied ? "Copied" : primary.label }}
        </button>
        <button class="btn icon" type="button" aria-label="More actions"><PIcon name="more" :size="18" /></button>
      </div>
      <p v-if="failedReason" class="reason">{{ failedReason }}</p>
    </footer>
  </article>
</template>

<script lang="ts">
import { defineComponent, h, type PropType } from "vue";
import hljs from "highlight.js/lib/core";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import diff from "highlight.js/lib/languages/diff";
import PAvatar, { type Ring } from "./PAvatar.vue";
import PIcon from "./PIcon.vue";
import { renderMarkdown } from "./markdown";
import { deliverySummary, deviceById, formatSize, relativeTime, type Device, type ProtoPaste, type Room } from "../mock";
import type { IconName } from "./icons";

for (const [name, lang] of Object.entries({ typescript, python, json, bash, diff })) hljs.registerLanguage(name, lang);

const MarkdownView = defineComponent({
  props: { source: { type: String, required: true } },
  setup(props) {
    return () => h("div", renderMarkdown(props.source));
  },
});

/** Attendees don't see devices: posts come from "Host". */
const HOST: Device = { id: "host", name: "Host", kind: "laptop", hue: 265, link: "direct" };

const LANG_LABEL: Record<string, string> = { typescript: "TypeScript", python: "Python", json: "JSON", bash: "Shell", diff: "Diff" };

export default defineComponent({
  components: { PAvatar, PIcon, MarkdownView },
  props: {
    paste: { type: Object as PropType<ProtoPaste>, required: true },
    /** Null for event posts. */
    room: { type: Object as PropType<Room | null>, default: null },
    /** Event posts: "host" (your own posts, with post state) or "attendee" (the host's posts). */
    eventRole: { type: String as PropType<"host" | "attendee" | null>, default: null },
    grouped: { type: Boolean, default: false },
    now: { type: Number, required: true },
    /** Show delivery for this one device only (e.g. inside a per-device column). */
    forDevice: { type: String, default: null },
  },
  emits: ["open", "retry", "download"],
  data: () => ({ copied: false }),
  computed: {
    mine(): boolean {
      return this.paste.from === "me" || this.eventRole === "host";
    },
    sender(): Device | undefined {
      if (this.eventRole) return HOST;
      return this.room ? deviceById(this.room, this.paste.from) : undefined;
    },
    time(): string {
      return relativeTime(this.paste.at, this.now);
    },
    toLabel(): string {
      if (this.paste.to === "everyone") return "Everyone";
      return (this.room && deviceById(this.room, this.paste.to)?.name) ?? "A device that left";
    },
    spacedCode(): string {
      const c = (this.paste.text ?? "").replace(/\s/g, "");
      return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
    },
    link(): { domain: string; path: string } {
      const raw = (this.paste.text ?? "").trim().replace(/^https?:\/\//, "");
      const slash = raw.indexOf("/");
      const domain = slash < 0 ? raw : raw.slice(0, slash);
      const path = slash < 0 ? "" : raw.slice(slash);
      return { domain: domain.replace(/^www\./, ""), path: path.length > 48 ? `${path.slice(0, 26)}…${path.slice(-16)}` : path };
    },
    languageLabel(): string {
      return LANG_LABEL[this.paste.language ?? ""] ?? "Plain text";
    },
    lineCount(): number {
      return (this.paste.text ?? "").split("\n").length;
    },
    highlighted(): string {
      const text = (this.paste.text ?? "").split("\n").slice(0, 8).join("\n");
      const language = this.paste.language && hljs.getLanguage(this.paste.language) ? this.paste.language : null;
      // hljs escapes the text; this is the prototype's only v-html.
      return language ? hljs.highlight(text, { language }).value : hljs.highlight(text, { language: "plaintext" }).value;
    },
    summary(): ReturnType<typeof deliverySummary> | null {
      const post = this.paste.post;
      if (this.eventRole === "host" && post) {
        if (post.state === "posting") return { label: `Posting… ${Math.round(post.progress * 100)}%`, tone: "pending", progress: post.progress };
        if (post.state === "refused") return { label: "Not posted", tone: "failed", progress: post.progress };
        return { label: "Posted", tone: "arrived", progress: 1 };
      }
      return this.mine && this.room ? deliverySummary(this.paste, this.room) : null;
    },
    targets(): Array<{ device: Device; ring: Ring; progress: number }> {
      const room = this.room;
      if (!room) return [];
      return Object.entries(this.paste.delivery ?? {}).flatMap(([id, d]) => {
        const device = deviceById(room, id);
        if (!device) return [];
        const ring: Ring = d.state === "arrived" ? "arrived" : d.state === "failed" ? "failed" : d.state === "waiting" ? "connecting" : d.state === "sent" ? "progress" : "progress";
        return [{ device, ring, progress: d.progress }];
      });
    },
    failedReason(): string | null {
      if (this.eventRole) return this.paste.post?.state === "refused" ? this.paste.post.reason ?? "Not posted" : null;
      const deliveries = this.forDevice ? [this.paste.delivery?.[this.forDevice]] : Object.values(this.paste.delivery ?? {});
      const failed = deliveries.find((d) => d?.state === "failed");
      return failed?.reason ?? null;
    },
    primary(): { label: string; icon: IconName } | null {
      // You already have your own files; their card only reports delivery.
      if (this.mine && this.paste.files) return null;
      switch (this.paste.kind) {
        case "otp":
        case "text":
        case "code":
        case "markdown":
          return { label: "Copy", icon: "copy" };
        case "link":
          return { label: "Open", icon: "open" };
        case "image":
          return { label: (this.paste.files?.length ?? 1) > 1 ? "View all" : "View", icon: "image" };
        case "file":
          if (this.eventRole === "attendee") {
            if (this.paste.missed || this.paste.download !== undefined) return null;
            return this.paste.saved ? { label: "Saved", icon: "check" } : { label: "Download", icon: "save" };
          }
          return { label: (this.paste.files?.length ?? 1) > 1 ? "Save all" : "Save", icon: "save" };
      }
      return null;
    },
  },
  methods: {
    formatSize,
    ext(name: string): string {
      const dot = name.lastIndexOf(".");
      return dot > 0 ? name.slice(dot + 1).toUpperCase().slice(0, 4) : "?";
    },
    middle(name: string): string {
      if (name.length <= 34) return name;
      const dot = name.lastIndexOf(".");
      const tail = dot > 0 ? name.slice(dot - 6) : name.slice(-10);
      return `${name.slice(0, 34 - tail.length - 1)}…${tail}`;
    },
    act() {
      if (this.primary?.icon === "copy") {
        void navigator.clipboard?.writeText(this.paste.text ?? "").catch(() => {});
        this.copied = true;
        setTimeout(() => (this.copied = false), 2000);
      } else if (this.paste.kind === "image") this.$emit("open", this.paste);
      else if (this.eventRole === "attendee" && this.paste.kind === "file" && !this.paste.saved) this.$emit("download", this.paste);
    },
  },
});
</script>

<style scoped>
.card {
  background: var(--pd-color-surface);
  border-radius: var(--pd-radius-card);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: var(--card-shadow, none);
  border: var(--card-border, none);
  min-width: 0;
}
.card.grouped {
  margin-top: -6px;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
}
.who {
  font-weight: 600;
  color: var(--pd-color-text);
}
.time {
  margin-left: auto;
}
.body {
  min-width: 0;
}
.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.text {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.otp {
  font-family: var(--pd-font-mono);
  font-size: 32px;
  letter-spacing: 0.08em;
  font-weight: 600;
  padding: 4px 0;
}
.link {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 10px;
  border-radius: var(--pd-radius-field);
  background: var(--pd-color-surface-sunken);
}
.favicon {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface);
  color: var(--pd-color-accent-text);
  flex: none;
}
.link-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.domain {
  font-weight: 600;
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
  border-radius: var(--pd-radius-field);
  overflow: hidden;
}
.code-bar {
  display: flex;
  justify-content: space-between;
  padding: 6px 10px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.lang {
  font-weight: 600;
}
.code pre {
  margin: 0;
  padding: 0 10px 10px;
  overflow-x: auto;
  font-family: var(--pd-font-mono);
  font-size: calc(var(--pd-type-code-size) * 0.86);
  line-height: 1.5;
  tab-size: 4;
}
.code :deep(.hljs-keyword),
.code :deep(.hljs-built_in) {
  color: var(--pd-color-accent-text);
  font-weight: 600;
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
.md :deep(blockquote) {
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
  font-family: var(--pd-font-mono);
  background: var(--pd-color-surface-sunken);
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 0.9em;
}
.md :deep(a) {
  color: var(--pd-color-accent-text);
}
.images {
  max-width: 560px;
  display: grid;
  gap: 4px;
  border-radius: var(--pd-radius-field);
  overflow: hidden;
}
.images.n2 {
  grid-template-columns: 1fr 1fr;
}
.images.n3 {
  grid-template-columns: 2fr 1fr;
}
.thumb {
  max-height: 240px;
  padding: 0;
  border: 0;
  background: var(--pd-color-surface-sunken);
  aspect-ratio: 4 / 3;
  cursor: zoom-in;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.files {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
  flex: none;
}
.file-icon b {
  position: absolute;
  bottom: 4px;
  font-size: 9px;
  letter-spacing: 0.04em;
  color: var(--pd-color-accent-text);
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
.missed {
  margin: 8px 0 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.arriving {
  margin-top: 8px;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.bar,
.mini-bar {
  height: 4px;
  border-radius: 2px;
  background: var(--pd-color-border);
  overflow: hidden;
  margin-bottom: 4px;
}
.mini-bar {
  display: inline-block;
  width: 28px;
  margin: 0;
  vertical-align: middle;
}
.bar span,
.mini-bar span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: left;
  transition: transform var(--pd-motion-short) linear;
}
.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.delivery {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  min-width: 0;
}
.tone-arrived .ticks {
  color: var(--pd-color-success);
}
.tone-failed {
  color: var(--pd-color-danger);
}
.who-got {
  display: inline-flex;
  margin-left: 2px;
}
.who-got > * + * {
  margin-left: -6px;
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
  min-height: min(var(--pd-size-target), 40px);
  padding: 0 14px;
  border-radius: var(--pd-radius-control);
  border: var(--btn-border, 0);
  background: var(--btn-bg, var(--pd-color-surface-sunken));
  color: var(--btn-fg, var(--pd-color-accent-text));
  font: inherit;
  font-weight: 600;
  font-size: var(--pd-type-subhead-size);
  cursor: pointer;
}
.btn.icon {
  padding: 0 10px;
  color: var(--pd-color-text-secondary);
}
.btn.done {
  color: var(--pd-color-success);
}
.reason {
  width: 100%;
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-danger);
}
</style>
