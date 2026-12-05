<template>
  <form class="composer" data-test="composer" @submit.prevent="submit">
    <!-- Files dragged over the page: the whole window is the drop target -->
    <Teleport to="body">
      <div v-if="dragging" class="drop-zone" data-test="drop-zone" aria-hidden="true">
        <div class="drop-box"><PIcon name="attach" :size="28" /><span>Drop to attach</span></div>
      </div>
    </Teleport>
    <!-- Attachments as packages on a strip; remove sits where pin 1 would be. -->
    <ul v-if="selection.items.length" class="strip" aria-label="Attached">
      <li v-for="item in selection.items" :key="item.id" class="pkg" :class="{ over: item.skipped }" data-test="attached"
        :title="item.file.name">
        <button type="button" class="pkg-x" :aria-label="`Remove ${item.file.name}`" @click="selection.remove(item.id)">
          <PIcon name="x" :size="16" />
        </button>
        <img v-if="item.previewUrl" :src="item.previewUrl" alt="" />
        <PIcon v-else :name="fileIcon(item.file.name, item.file.type)" :size="18" class="pkg-icon" data-test="file-icon" />
        <span class="pkg-text">
          <span class="pkg-name">{{ item.file.name }}</span>
          <span class="pkg-size">{{ formatBytes(item.file.size, 1) }}<template v-if="item.skipped"> · TOO BIG</template></span>
        </span>
      </li>
      <li class="limit" :class="{ over: selection.exceeded }" data-test="size-limit">Up to {{ limitText }} per file</li>
    </ul>

    <div class="row">
      <button type="button" class="key square labelled" data-test="attach" aria-label="Attach photos or files" @click="pick">
        <PIcon name="attach" :size="20" /><span class="key-word" aria-hidden="true">Attach</span>
      </button>
      <input ref="files" class="sr-only" type="file" multiple tabindex="-1" aria-hidden="true" data-test="file-input" @change="onPick" />

      <!-- The socket: a sunken well, tagged with what was typed once there is something. -->
      <div class="socket">
        <button v-if="text.trim() && tag !== 'TXT'" type="button" class="tag" data-test="kind" :aria-label="`Type: ${kindLabel}. Change`" @click="toggleKind">{{ tag }}</button>
        <div class="editor">
          <!-- Code: the same text, highlighted, drawn behind the (see-through) text box -->
          <pre v-if="kind === 'code'" ref="mirror" v-highlightjs class="mirror mono" aria-hidden="true" data-test="code-mirror"><code>{{ shownCode }}{{ "\n" }}</code></pre>
          <textarea ref="input" :value="text" rows="1" placeholder="Paste or type" aria-label="Paste or type" data-test="composer-text"
          :class="{ mono: kind === 'code', tagged: text.trim() && tag !== 'TXT' }" @paste="onPaste" @keydown.enter.meta.prevent="submit" @keydown.enter.ctrl.prevent="submit"
          @input="onInput" @scroll="syncScroll" />
        </div>
      </div>

      <button type="submit" class="key send" data-test="send" :disabled="!!disabledReason" :aria-label="disabledReason ?? label"
        :title="disabledReason ?? `${label} (⌘↵)`">
        <PIcon name="send" :size="20" class="send-wide" /><PIcon name="arrowUp" :size="22" class="send-phone" /><span class="key-word" aria-hidden="true">{{ label }}</span>
        <kbd class="hint" aria-hidden="true">⌘↵</kbd>
      </button>
    </div>
    <!-- Always there, one line tall, so a message coming and going never moves the feed above -->
    <div class="foot" data-test="composer-foot">
      <p v-if="message" class="message" :class="{ bad: !ok }" role="status" data-test="send-result">{{ message }}</p>
      <p v-else-if="status || shownBlocked" class="message" role="status" data-test="composer-status">
        {{ status || shownBlocked }}
        <button v-if="statusAction" type="button" class="link" data-test="status-action" @click="$emit('status-action')">{{ statusAction }}</button>
      </p>
      <p v-else-if="fileNote && selection.items.length" class="message" data-test="file-note">{{ fileNote }}</p>
      <!-- The biggest attachment against the per-file limit. -->
      <span v-if="selection.items.length" class="counter pd-num" :class="{ over: biggest > maxBytes }" data-test="size-counter"
        :aria-label="`Largest file ${mb(biggest)} of ${mb(maxBytes)} megabytes`">{{ mb(biggest) }} / {{ mb(maxBytes) }} MB</span>
    </div>
  </form>
</template>

<script lang="ts">
/**
 * The one field for sending: text or code (detected from the text; the tag switches
 * it for one paste),
 * plus attached photos and files. Used by the room and by the event host.
 *
 * Props
 * - `send(paste) => Promise<SendResult>`: delivers one paste. The composer builds
 *   the pastes (each file is its own paste, sent in order; then the text) and calls
 *   this once per paste, stopping at the first that isn't "sent". The caller does
 *   the rest (timeline entries, progress).
 * - `label`: "Send" (room) or "Post" (event host).
 * - `blocked`: why sending is off right now, in a few words ("Reconnecting"), or null.
 * - `showBlocked`: false when the screen already says why (its own status line); the send key still names it.
 * - `fileNote`: a short note shown only while files are attached ("files are live only").
 * - `status` / `statusAction`: an optional line under the bar ("Connecting to Phone", or
 *   "Phone left" with the action "Send to everyone"); the action emits `status-action`.
 * - `maxBytes`: largest single file; bigger ones stay in the tray marked and aren't sent.
 *
 * Emits `sent` once everything went, and `result(result)` after every attempt; any
 * result but "sent" shows in a few words under the bar.
 * The draft is cleared as soon as it is handed over, and put back if nothing was
 * sent ("not-connected", "no-peers", "too-big", "full", or an event's refusal). It lives in this component,
 * so keep it mounted through reconnects to keep the draft.
 */
import { defineComponent, type PropType } from "vue";
import { fileIcon } from "../pastes/fileKind";
import PIcon from "./PIcon.vue";
import { highlightjs } from "../code/highlight";
import { looksLikeCode, textLook, type TextLook } from "./textKind";
import { buildFilePaste, buildTextPaste } from "../pastes/build";
import { MAX_SEND_BYTES } from "../pastes/limits";
import { safeBlobType } from "../pastes/blobType";
import { createSelection, type Selection } from "../pastes/selection";
import type { Shared } from "../pwa/share";
import type { Paste, SendResult } from "../pastes/types";
import { formatBytes } from "../utils/index";

export type ComposerSend = (paste: Paste) => Promise<SendResult>;

/** The socket's tag for what was typed. */
const TAG: Record<TextLook, string> = { text: "TXT", link: "URL", otp: "OTP", markdown: "MD" };
const MiB = 1024 * 1024;

/** Results after which nothing went, so the draft comes back. */
const NOTHING_SENT: SendResult[] = ["not-connected", "no-peers", "too-big", "full", "ended", "rate-limited", "not-allowed"];

/** A few words for a result; "" when the card and board already say it (sent). */
export function resultMessage(result: SendResult): string {
  switch (result) {
    case "sent":
      return "";
    case "empty":
      return "Nothing to send";
    case "not-connected":
      return "Not connected";
    case "no-peers":
      return "No one else here";
    case "too-big":
      return "Too big";
    case "full":
      return "Event full";
    case "failed":
      return "Failed";
    case "ended":
      return "Event ended";
    case "rate-limited":
      return "Too fast · wait a moment";
    case "not-allowed":
      return "Host link refused";
  }
}

/** A text box (other than ours) that a paste should go to as usual. */
function editable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable;
}
function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

export default defineComponent({
  components: { PIcon },
  directives: { highlightjs },
  props: {
    send: { type: Function as PropType<ComposerSend>, required: true },
    label: { type: String, default: "Send" },
    blocked: { type: String as PropType<string | null>, default: null },
    showBlocked: { type: Boolean, default: true },
    fileNote: { type: String, default: "" },
    status: { type: String, default: "" },
    statusAction: { type: String, default: "" },
    maxBytes: { type: Number, default: MAX_SEND_BYTES },
    /** Text and files shared from another app, to add to the draft (not sent until Send). */
    prefill: { type: Object as PropType<Shared | null>, default: null },
    /** Take pastes and dropped files anywhere on the page (when no other text box has focus). */
    global: { type: Boolean, default: false },
  },
  emits: {
    sent: () => true,
    /** The prefill is in the draft now; the parent can drop it. */
    prefilled: () => true,
    result: (result: SendResult) => Boolean(result),
    "status-action": () => true,
  },
  data() {
    return {
      /** The code drawn behind the text box: follows the text a moment later, so highlighting doesn't run on every key. */
      shownCode: "",
      codeTimer: null as ReturnType<typeof setTimeout> | null,
      /** Files are being dragged over the page. */
      dragging: false,
      /** dragenter/dragleave pairs fire for every child; count them so the zone doesn't flicker. */
      dragDepth: 0,
      text: "",
      /** A type picked by hand with the tag; null = detected from the text. Lasts one paste. */
      manualKind: null as "text" | "code" | null,
      selection: createSelection({
        maxBytes: this.maxBytes,
        previews: {
          create: (file: File) => (file.type.startsWith("image/") ? URL.createObjectURL(file) : ""),
          revoke: (url: string) => URL.revokeObjectURL(url),
        },
      }) as Selection,
      message: "",
      ok: true,
      busy: false,
      timer: 0 as ReturnType<typeof setTimeout> | 0,
    };
  },
  computed: {
    hasContent(): boolean {
      return this.text.trim().length > 0 || this.selection.items.some((i) => !i.skipped);
    },
    shownBlocked(): string | null {
      return this.showBlocked ? this.blocked : null;
    },
    disabledReason(): string | null {
      if (this.blocked) return this.blocked;
      if (!this.hasContent) return this.selection.exceeded ? `Too big · ${this.limitText} per file` : "Nothing to send";
      return null;
    },
    /** Code when sent as code; otherwise how the text will show (link, one-time code, formatted). */
    tag(): string {
      return this.kind === "code" ? "CODE" : TAG[textLook(this.text)];
    },
    /** Bytes of the biggest attachment: the limit is per file, not per batch. */
    biggest(): number {
      return Math.max(0, ...this.selection.items.map((i) => i.file.size));
    },
    /** Code or text: picked by hand, else detected from what is in the field now. */
    kind(): "text" | "code" {
      return this.manualKind ?? (looksLikeCode(this.text) ? "code" : "text");
    },
    kindLabel(): string {
      return this.kind === "code" ? "Code" : "Text";
    },
    limitText(): string {
      return formatBytes(this.maxBytes, 0);
    },
  },
  watch: {
    prefill: {
      immediate: true,
      handler(shared: Shared | null) {
        if (!shared) return;
        if (shared.files.length) this.selection.add(shared.files);
        if (shared.text) this.text = this.text.trim() ? `${this.text}\n${shared.text}` : shared.text;
        this.$emit("prefilled");
        this.$nextTick(() => this.grow());
      },
    },
    /** A cleared field starts over with detection. */
    text(value: string) {
      if (!value.trim()) this.manualKind = null;
      if (this.codeTimer) clearTimeout(this.codeTimer);
      // A big jump (a paste, a cleared box) shows at once, so the see-through box is never blank.
      if (Math.abs(value.length - this.shownCode.length) > 20) this.shownCode = value;
      this.codeTimer = setTimeout(() => {
        this.shownCode = this.text;
        this.$nextTick(this.syncScroll);
      }, 120);
    },
  },
  mounted() {
    if (!this.global) return;
    window.addEventListener("paste", this.onWindowPaste);
    window.addEventListener("dragenter", this.onDragEnter);
    window.addEventListener("dragover", this.onDragOver);
    window.addEventListener("dragleave", this.onDragLeave);
    window.addEventListener("drop", this.onDrop);
  },
  beforeUnmount() {
    window.removeEventListener("paste", this.onWindowPaste);
    window.removeEventListener("dragenter", this.onDragEnter);
    window.removeEventListener("dragover", this.onDragOver);
    window.removeEventListener("dragleave", this.onDragLeave);
    window.removeEventListener("drop", this.onDrop);
    this.selection.clear();
    if (this.timer) clearTimeout(this.timer);
    if (this.codeTimer) clearTimeout(this.codeTimer);
  },
  methods: {
    fileIcon,
    formatBytes,
    /** Megabytes (as formatBytes counts them) as a readout: one decimal under 10. */
    mb(bytes: number): string {
      const v = bytes / MiB;
      return v < 10 ? v.toFixed(1) : v.toFixed(0);
    },
    syncScroll() {
      const box = this.$refs.input as HTMLTextAreaElement | undefined;
      const mirror = this.$refs.mirror as HTMLElement | undefined;
      if (box && mirror) mirror.scrollTop = box.scrollTop;
    },
    /**
     * Read the box on every input. Not v-model: it waits for the keyboard to finish composing
     * a word, and Android keyboards compose every word, so Send stayed grey while typing.
     */
    onInput(event: Event) {
      this.text = (event.target as HTMLTextAreaElement).value;
      this.grow();
    },
    grow() {
      const el = this.$refs.input as HTMLTextAreaElement | undefined;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    },
    pick() {
      (this.$refs.files as HTMLInputElement | undefined)?.click();
    },
    onPick(event: Event) {
      const input = event.target as HTMLInputElement;
      if (input.files) this.selection.add(input.files);
      input.value = "";
    },
    onPaste(event: ClipboardEvent) {
      const data = event.clipboardData;
      if (!data) return;
      if (data.files.length) {
        event.preventDefault();
        this.selection.add(data.files);
        return;
      }
      this.$nextTick(this.grow);
    },
    /** A paste outside any text box goes to the composer: files attach, text joins the draft. */
    onWindowPaste(event: ClipboardEvent) {
      if (editable(event.target) || !event.clipboardData) return;
      const data = event.clipboardData;
      event.preventDefault();
      if (data.files.length) {
        this.selection.add(data.files);
        return;
      }
      const pasted = data.getData("text/plain");
      if (!pasted) return;
      this.text = this.text ? `${this.text}\n${pasted}` : pasted;
      this.$nextTick(() => {
        this.grow();
        (this.$refs.input as HTMLTextAreaElement | undefined)?.focus();
      });
    },
    onDragEnter(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      this.dragDepth++;
      this.dragging = true;
    },
    onDragOver(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    },
    onDragLeave(event: DragEvent) {
      if (!hasFiles(event)) return;
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (!this.dragDepth) this.dragging = false;
    },
    onDrop(event: DragEvent) {
      this.dragDepth = 0;
      this.dragging = false;
      const files = event.dataTransfer?.files;
      if (!files?.length) return;
      event.preventDefault();
      this.selection.add(files);
    },
    toggleKind() {
      this.manualKind = this.kind === "code" ? "text" : "code";
    },
    show(result: SendResult) {
      this.message = resultMessage(result);
      this.ok = result === "sent";
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => (this.message = ""), this.ok ? 2000 : 5000);
    },
    async submit() {
      if (this.disabledReason || this.busy) return;
      const files = this.selection.filesToSend();
      const text = this.text;
      const kind = this.kind;
      const manual = this.manualKind;
      // Hand the draft over now, so a new one can start while big files go.
      this.selection.clear();
      this.text = "";
      this.manualKind = null;
      this.$nextTick(this.grow);
      this.busy = true;
      let result: SendResult = "sent";
      let unsent: File[] = [];
      try {
        // Files sent together go as one batch, so the other devices can group them.
        const batch = files.length > 1 ? crypto.randomUUID() : undefined;
        for (const [i, file] of files.entries()) {
          const paste = await buildFilePaste(file.type.startsWith("image/") && safeBlobType(file.type) === file.type ? "image" : "file", file);
          result = await this.send(batch ? { ...paste, batch_id: batch } : paste);
          if (result !== "sent") {
            unsent = files.slice(NOTHING_SENT.includes(result) ? i : i + 1);
            break;
          }
        }
        if (result === "sent" && text.trim()) {
          const built = buildTextPaste(kind, text);
          if (built.paste) result = await this.send(built.paste);
        }
      } catch {
        result = "failed";
      } finally {
        this.busy = false;
      }
      if (result !== "sent") {
        // Put back what didn't go, unless a new draft was started.
        if (unsent.length) this.selection.add(unsent);
        if (!this.text && (NOTHING_SENT.includes(result) || unsent.length)) {
          this.text = text;
          this.manualKind = manual;
          this.$nextTick(this.grow);
        }
      }
      this.show(result);
      this.$emit("result", result);
      if (result === "sent") this.$emit("sent");
    },
    focus() {
      (this.$refs.input as HTMLTextAreaElement | undefined)?.focus();
    },
  },
});
</script>

<style scoped>
.composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px var(--pd-size-margin, 16px);
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
  background: var(--pd-color-bg);
  border-top: 1px solid var(--pd-color-border-strong);
}

/* Attachments: plain cards in a row, the size limit at the end. */
.strip {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  margin: 0;
  padding: 8px 2px;
  list-style: none;
}
.pkg {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 220px;
  height: 44px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  overflow: hidden;
}
.pkg.over {
  border: 1px dashed var(--pd-color-danger);
}
.pkg img {
  width: 28px;
  height: 28px;
  object-fit: cover;
  flex: none;
}
.pkg-icon {
  flex: none;
  color: var(--pd-color-text-secondary);
}
.pkg-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.15;
}
.pkg-name {
  font-size: var(--pd-type-footnote-size, 13px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pkg-size {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.pkg.over .pkg-size {
  color: var(--pd-color-danger);
}
/* Remove: the card's full height at its right edge, shown on hover or focus (always on touch). */
.pkg-x {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 36px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-left: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text);
  cursor: pointer;
  visibility: hidden;
}
.pkg:focus-within .pkg-x {
  visibility: visible;
}
@media (hover: hover) and (pointer: fine) {
  .pkg:hover .pkg-x {
    visibility: visible;
  }
}
/* Pressed: the same feedback for a finger, the moment it lands */
.pkg-x:active {
  background: var(--pd-color-danger);
  color: var(--pd-color-bg);
}
@media (hover: hover) and (pointer: fine) {
  .pkg-x:hover {
    background: var(--pd-color-danger);
    color: var(--pd-color-bg);
  }
}
.pkg-x:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: -2px;
}
@media (hover: none) {
  .pkg {
    padding-right: 52px;
  }
  .pkg-x {
    visibility: visible;
    width: 44px;
  }
}
.limit {
  flex: none;
  padding: 0 4px;
  font-size: var(--pd-type-caption-size, 12px);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.limit.over {
  color: var(--pd-color-danger);
}

.row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

/* Attach and send are keycaps: outline, a 3 px bottom edge, down 1 px when pressed. */
.key {
  min-width: 44px;
  height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex: none;
  border: 1px solid var(--pd-color-border-strong);
  border-bottom-width: 3px;
  cursor: pointer;
}
.key:not(:disabled):active {
  translate: 0 1px;
  border-bottom-width: 2px;
}
.key:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
.square {
  background: transparent;
  color: var(--pd-color-text);
}
/* Pressed: the same feedback for a finger, the moment it lands */
.square:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .square:hover {
    background: var(--pd-color-surface-sunken);
  }
}
/* Send is the primary key: inverse, with the shortcut it answers to. */
.send {
  padding: 0 10px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
  border-bottom-color: color-mix(in oklab, var(--pd-color-surface-inverse) 55%, var(--pd-color-bg));
}
.send:disabled {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-muted);
  border-color: var(--pd-color-border);
  cursor: not-allowed;
}
.hint {
  padding-left: 8px;
  border-left: 1px solid color-mix(in oklab, currentColor 35%, transparent);
  color: color-mix(in oklab, currentColor 65%, transparent);
  font: 600 var(--pd-type-caption-size, 12px) / 1 var(--pd-font-display);
}
@media (pointer: coarse) {
  .hint {
    display: none;
  }
}

/* The field is a socket: sunken well, strong outline, an inverse tag once something is typed. */
.socket {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border-strong);
  padding: 2px 4px 2px 8px;
}
.socket:focus-within {
  border-color: var(--pd-color-text);
}
.tag {
  flex: none;
  margin-top: 9px;
  min-width: 36px;
  padding: 2px 5px;
  border: 0;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font: 600 var(--pd-type-caption-size, 12px) / 1.2 var(--pd-font-display);
  letter-spacing: 0.06em;
  cursor: pointer;
}
.tag:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
textarea {
  flex: 1;
  min-width: 0;
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  font-size: max(16px, var(--pd-type-body-size, 16px));
  line-height: var(--pd-type-body-line, 24px);
  padding: 8px 0 8px 4px;
  min-height: 40px;
  max-height: 180px;
}
textarea.tagged {
  padding-left: 0;
}
textarea.mono,
.mirror {
  font-family: ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", monospace;
}
/* The text box and the highlighted copy behind it share font, size, padding and wrapping exactly. */
.editor {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
}
.mirror {
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 8px 0 8px 0;
  overflow: hidden;
  pointer-events: none;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: max(16px, var(--pd-type-body-size, 16px));
  line-height: var(--pd-type-body-line, 24px);
  color: var(--pd-color-text);
  background: transparent;
}
.mirror code {
  font: inherit;
  background: none;
  padding: 0;
}
textarea.mono {
  position: relative;
  color: transparent;
  caret-color: var(--pd-color-text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
textarea.mono::selection {
  color: transparent;
  background: color-mix(in srgb, var(--pd-color-text) 25%, transparent);
}

/* Under the bar: the message on the left, the size counter on the right. */
.foot {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-height: 20px;
}
.message {
  flex: 1;
  margin: 0;
  line-height: 20px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
  text-align: left;
}
.counter {
  margin-left: auto;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.counter.over {
  color: var(--pd-color-danger);
}
/* One line tall like the message; the ::before gives it a 44 px tall target */
.link {
  position: relative;
  margin-left: 8px;
  border: 0;
  background: none;
  padding: 0;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
.link::before {
  content: "";
  position: absolute;
  inset: -12px -4px;
}
.message.bad {
  color: var(--pd-color-danger);
}
.labelled {
  padding: 0 14px 0 12px;
}
.key-word {
  font-family: var(--pd-font-display);
  font-size: 14px;
  font-weight: 700;
}
.drop-zone {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--pd-color-bg) 80%, transparent);
  pointer-events: none;
}
.drop-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 48px 64px;
  border: 2px dashed var(--pd-color-text);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-size: 20px;
  font-weight: 700;
}
/* Phones: Attach and Send are icon-only keys (their names stay in aria-label) */
.send-phone {
  display: none;
}
@media (max-width: 600px) {
  .send-phone {
    display: block;
  }
  .key-word,
  .send-wide,
  .send .hint {
    display: none;
  }
  .send {
    padding: 0;
  }
  .labelled {
    padding: 0;
  }
}
</style>
