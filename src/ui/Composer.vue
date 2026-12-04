<template>
  <form class="composer" data-test="composer" @submit.prevent="submit">
    <ul v-if="selection.items.length" class="tray" aria-label="Attached">
      <li v-for="item in selection.items" :key="item.id" class="tile" :class="{ skipped: item.skipped }" data-test="attached"
        :title="item.skipped ? `${item.file.name}: over ${limitText}, not sent` : item.file.name">
        <img v-if="item.previewUrl" :src="item.previewUrl" alt="" />
        <span v-else class="tile-file"><PIcon name="file" :size="18" /><small class="pd-num">{{ formatBytes(item.file.size) }}</small></span>
        <span v-if="item.skipped" class="tile-over">TOO BIG</span>
        <button type="button" class="tile-x" :aria-label="`Remove ${item.file.name}`" @click="selection.remove(item.id)">
          <PIcon name="x" :size="12" />
        </button>
      </li>
    </ul>

    <div class="row">
      <button type="button" class="square" data-test="attach" aria-label="Add photos or files" @click="pick">
        <PIcon name="plus" :size="22" />
      </button>
      <input ref="files" class="sr-only" type="file" multiple tabindex="-1" aria-hidden="true" data-test="file-input" @change="onPick" />

      <div class="field">
        <textarea ref="input" v-model="text" rows="1" placeholder="Paste or type" aria-label="Paste or type" data-test="composer-text"
          :class="{ mono: kind === 'code' }" @paste="onPaste" @keydown.enter.meta.prevent="submit" @keydown.enter.ctrl.prevent="submit"
          @input="grow" />
        <div v-if="text" class="chips">
          <button type="button" class="chip" data-test="kind" :aria-label="`Type: ${kindLabel}. Change`" @click="toggleKind">
            <PIcon :name="kind === 'code' ? 'code' : 'text'" :size="14" /> {{ kindLabel }}
          </button>
        </div>
      </div>

      <button type="submit" class="send" data-test="send" :disabled="!!disabledReason" :aria-label="disabledReason ?? label"
        :title="disabledReason ?? `${label} (⌘↵)`">
        <PIcon name="send" :size="20" />
      </button>
    </div>
    <p v-if="message" class="message" :class="{ bad: !ok }" role="status" data-test="send-result">{{ message }}</p>
    <p v-else-if="status || blocked" class="message" role="status" data-test="composer-status">
      {{ status || blocked }}
      <button v-if="statusAction" type="button" class="link" data-test="status-action" @click="$emit('status-action')">{{ statusAction }}</button>
    </p>
  </form>
</template>

<script lang="ts">
/**
 * The one field for sending: text or code (detected when pasted, switchable),
 * plus attached photos and files. Used by the room and by the event host.
 *
 * Props
 * - `send(paste) => Promise<SendResult>`: delivers one paste. The composer builds
 *   the pastes (each file is its own paste, sent in order; then the text) and calls
 *   this once per paste, stopping at the first that isn't "sent". The caller does
 *   the rest (timeline entries, progress).
 * - `label`: "Send" (room) or "Post" (event host).
 * - `blocked`: why sending is off right now, in a few words ("Reconnecting"), or null.
 * - `status` / `statusAction`: an optional line under the bar ("Connecting to Phone", or
 *   "Phone left" with the action "Send to everyone"); the action emits `status-action`.
 * - `maxBytes`: largest single file; bigger ones stay in the tray marked and aren't sent.
 *
 * Emits `sent` once everything went, and `result(result)` after every attempt; any
 * result but "sent" shows in a few words under the bar.
 * The draft is cleared as soon as it is handed over, and put back if nothing was
 * sent ("not-connected", "no-peers", "too-big", "full"). It lives in this component,
 * so keep it mounted through reconnects to keep the draft.
 */
import { defineComponent, type PropType } from "vue";
import PIcon from "./PIcon.vue";
import { looksLikeCode } from "./textKind";
import { buildFilePaste, buildTextPaste } from "../pastes/build";
import { MAX_SEND_BYTES } from "../pastes/limits";
import { createSelection, type Selection } from "../pastes/selection";
import type { Paste, SendResult } from "../pastes/types";
import { formatBytes } from "../utils/index";

export type ComposerSend = (paste: Paste) => Promise<SendResult>;

/** Results after which nothing went, so the draft comes back. */
const NOTHING_SENT: SendResult[] = ["not-connected", "no-peers", "too-big", "full"];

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
  }
}

export default defineComponent({
  components: { PIcon },
  props: {
    send: { type: Function as PropType<ComposerSend>, required: true },
    label: { type: String, default: "Send" },
    blocked: { type: String as PropType<string | null>, default: null },
    status: { type: String, default: "" },
    statusAction: { type: String, default: "" },
    maxBytes: { type: Number, default: MAX_SEND_BYTES },
  },
  emits: {
    sent: () => true,
    result: (result: SendResult) => Boolean(result),
    "status-action": () => true,
  },
  data() {
    return {
      text: "",
      kind: "text" as "text" | "code",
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
    disabledReason(): string | null {
      if (this.blocked) return this.blocked;
      if (!this.hasContent) return this.selection.exceeded ? `Too big · ${this.limitText} per file` : "Nothing to send";
      return null;
    },
    kindLabel(): string {
      return this.kind === "code" ? "Code" : "Text";
    },
    limitText(): string {
      return formatBytes(this.maxBytes, 0);
    },
  },
  beforeUnmount() {
    this.selection.clear();
    if (this.timer) clearTimeout(this.timer);
  },
  methods: {
    formatBytes,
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
      const pasted = data.getData("text/plain");
      if (pasted) this.kind = looksLikeCode(pasted) ? "code" : "text";
      this.$nextTick(this.grow);
    },
    toggleKind() {
      this.kind = this.kind === "code" ? "text" : "code";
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
      // Hand the draft over now, so a new one can start while big files go.
      this.selection.clear();
      this.text = "";
      this.kind = "text";
      this.$nextTick(this.grow);
      this.busy = true;
      let result: SendResult = "sent";
      let unsent: File[] = [];
      try {
        for (const [i, file] of files.entries()) {
          result = await this.send(await buildFilePaste(file.type.startsWith("image/") ? "image" : "file", file));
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
          this.kind = kind;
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
.tray {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  margin: 0;
  padding: 4px 0;
  list-style: none;
}
.tile {
  position: relative;
  width: 64px;
  height: 64px;
  flex: none;
  overflow: hidden;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
}
.tile.skipped {
  border: 1px dashed var(--pd-color-danger);
}
.tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.tile-file {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 2px;
  height: 100%;
  color: var(--pd-color-text-secondary);
  font-size: 10px;
}
.tile-over {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  font-family: var(--pd-font-display);
  font-size: 9px;
  font-weight: 700;
  text-align: center;
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.tile-x {
  position: absolute;
  top: 0;
  right: 0;
  width: 24px;
  height: 24px;
  border: 0;
  padding: 0;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
}
.row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.square,
.send {
  width: 44px;
  height: 44px;
  padding: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}
.square {
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
}
.square:hover {
  border-color: var(--pd-color-text);
}
.send {
  border: 1px solid var(--pd-color-surface-inverse);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.send:disabled {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-muted);
  border-color: var(--pd-color-border);
  cursor: not-allowed;
}
.field {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border-strong);
  padding: 2px 4px 2px 12px;
}
.field:focus-within {
  border-color: var(--pd-color-text);
}
textarea {
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  font-size: max(16px, var(--pd-type-body-size, 16px));
  line-height: var(--pd-type-body-line, 24px);
  padding: 8px 0;
  min-height: 40px;
  max-height: 180px;
}
textarea.mono {
  font-family: ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", monospace;
}
.chips {
  display: flex;
  gap: 6px;
  padding: 0 0 4px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 0 8px;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-bg);
  color: var(--pd-color-text-secondary);
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  cursor: pointer;
}
.message {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
  text-align: left;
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
