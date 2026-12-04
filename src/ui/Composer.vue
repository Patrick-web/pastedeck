<template>
  <form class="composer" data-test="composer" @submit.prevent="submit">
    <!-- Attachments as packages on a strip; remove sits where pin 1 would be. -->
    <ul v-if="selection.items.length" class="strip" aria-label="Attached">
      <li v-for="item in selection.items" :key="item.id" class="pkg" :class="{ over: item.skipped }" data-test="attached"
        :title="item.skipped ? `${item.file.name}: over ${limitText}, not sent` : item.file.name">
        <button type="button" class="pkg-x" :aria-label="`Remove ${item.file.name}`" @click="selection.remove(item.id)">
          <PIcon name="x" :size="10" />
        </button>
        <img v-if="item.previewUrl" :src="item.previewUrl" alt="" />
        <PIcon v-else name="file" :size="18" class="pkg-icon" />
        <span class="pkg-text">
          <span class="pkg-name">{{ item.file.name }}</span>
          <span class="pkg-size">{{ formatBytes(item.file.size, 1) }}<template v-if="item.skipped"> · TOO BIG</template></span>
        </span>
      </li>
    </ul>

    <div class="row">
      <button type="button" class="key square" data-test="attach" aria-label="Add photos or files" @click="pick">
        <PIcon name="plus" :size="22" />
      </button>
      <input ref="files" class="sr-only" type="file" multiple tabindex="-1" aria-hidden="true" data-test="file-input" @change="onPick" />

      <!-- The socket: a sunken well, tagged with what was typed once there is something. -->
      <div class="socket">
        <button v-if="text.trim()" type="button" class="tag" data-test="kind" :aria-label="`Type: ${kindLabel}. Change`" @click="toggleKind">{{ tag }}</button>
        <textarea ref="input" v-model="text" rows="1" placeholder="Paste or type" aria-label="Paste or type" data-test="composer-text"
          :class="{ mono: kind === 'code', tagged: text.trim() }" @paste="onPaste" @keydown.enter.meta.prevent="submit" @keydown.enter.ctrl.prevent="submit"
          @input="grow" />
      </div>

      <button type="submit" class="key send" data-test="send" :disabled="!!disabledReason" :aria-label="disabledReason ?? label"
        :title="disabledReason ?? `${label} (⌘↵)`">
        <PIcon name="send" :size="20" />
        <kbd class="hint" aria-hidden="true">⌘↵</kbd>
      </button>
    </div>
    <div v-if="message || status || shownBlocked || selection.items.length" class="foot">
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
import PIcon from "./PIcon.vue";
import { looksLikeCode, textLook, type TextLook } from "./textKind";
import { buildFilePaste, buildTextPaste } from "../pastes/build";
import { MAX_SEND_BYTES } from "../pastes/limits";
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

export default defineComponent({
  components: { PIcon },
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
    },
  },
  beforeUnmount() {
    this.selection.clear();
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    formatBytes,
    /** Megabytes (as formatBytes counts them) as a readout: one decimal under 10. */
    mb(bytes: number): string {
      const v = bytes / MiB;
      return v < 10 ? v.toFixed(1) : v.toFixed(0);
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
          const paste = await buildFilePaste(file.type.startsWith("image/") ? "image" : "file", file);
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

/* Attachments: packages on a strip (a bus line runs behind them), pins top and bottom. */
.strip {
  position: relative;
  display: flex;
  gap: 12px;
  overflow-x: auto;
  margin: 0;
  padding: 8px 2px;
  list-style: none;
}
.strip::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  border-top: 1px solid var(--pd-color-border);
}
.pkg {
  --pin: var(--pd-color-border-strong);
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 220px;
  height: 40px;
  padding: 0 10px 0 24px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
}
.pkg.over {
  --pin: var(--pd-color-danger);
  border: 1px dashed var(--pd-color-danger);
}
/* Pins: 2 px ticks every 8 px, just outside the top and bottom edges. */
.pkg::before,
.pkg::after {
  content: "";
  position: absolute;
  left: 4px;
  right: 4px;
  height: 4px;
  background: repeating-linear-gradient(90deg, var(--pin) 0 2px, transparent 2px 8px);
}
.pkg::before {
  top: -5px;
}
.pkg::after {
  bottom: -5px;
}
.pkg img {
  width: 26px;
  height: 26px;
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
/* Remove: where pin 1 would be (top-left corner), drawn as the pin-1 square.
   The hit area reaches past the square so it stays easy to tap. */
.pkg-x {
  position: absolute;
  top: -1px;
  left: -1px;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
}
.pkg-x::after {
  content: "";
  position: absolute;
  inset: -8px -6px -14px -6px;
}
.pkg-x:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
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
.square:hover {
  background: var(--pd-color-surface-sunken);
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
textarea.mono {
  font-family: ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", monospace;
}

/* Under the bar: the message on the left, the size counter on the right. */
.foot {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.message {
  flex: 1;
  margin: 0;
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
.link {
  margin-left: 8px;
  min-height: 32px;
  border: 0;
  background: none;
  padding: 0;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
.message.bad {
  color: var(--pd-color-danger);
}
</style>
