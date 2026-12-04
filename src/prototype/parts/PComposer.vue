<template>
  <form class="composer" :class="{ focused, expanded: hasContent }" @submit.prevent="submit">
    <div v-if="files.length" class="tray">
      <div v-for="(file, i) in files" :key="file.name" class="tile">
        <img v-if="file.url" :src="file.url" alt="" />
        <span v-else class="tile-file"><PIcon name="file" :size="20" /><small>{{ formatSize(file.size) }}</small></span>
        <button type="button" class="tile-x" :aria-label="`Remove ${file.name}`" @click="files.splice(i, 1)"><PIcon name="x" :size="12" /></button>
      </div>
    </div>

    <div class="row">
      <div class="attach-wrap">
        <button type="button" class="round" aria-label="Add photos or files" :aria-expanded="attachOpen" @click="attachOpen = !attachOpen">
          <PIcon name="plus" :size="22" />
        </button>
        <div v-if="attachOpen" class="attach-menu" role="menu">
          <button type="button" role="menuitem" @click="addPhoto"><PIcon name="image" :size="18" /> Photo</button>
          <button type="button" role="menuitem" @click="addFile"><PIcon name="file" :size="18" /> File</button>
          <button type="button" role="menuitem" @click="addVideo"><PIcon name="camera" :size="18" /> Video (48 MB)</button>
        </div>
      </div>

      <div class="field">
        <textarea ref="input" v-model="text" rows="1" :placeholder="placeholder" aria-label="Paste or type"
          :class="{ mono: kind === 'code' }" @focus="focused = true" @blur="focused = false" @paste="onPaste"
          @keydown.enter.meta.prevent="submit" @keydown.enter.ctrl.prevent="submit" @input="grow" />
        <div v-if="text || (showRecipient && room && room.devices.length > 1)" class="chips">
          <button v-if="text" type="button" class="chip" @click="cycleKind" :aria-label="`Type: ${kindLabel}. Change`">
            <PIcon :name="kindIcon" :size="14" /> {{ kindLabel }}<template v-if="kind === 'code'"> · {{ languageLabel }}</template>
          </button>
          <span v-if="showRecipient && room" class="chip to">To {{ recipientLabel }}</span>
        </div>
      </div>

      <button type="submit" class="send" :disabled="!!disabledReason" :aria-label="disabledReason ?? sendLabel" :title="disabledReason ?? `${sendLabel} (⌘↵)`">
        <PIcon name="send" :size="20" />
      </button>
    </div>
    <p v-if="disabledReason && hasContent" class="why" role="status">{{ disabledReason }}</p>
  </form>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "./PIcon.vue";
import { deviceById, detectKind, formatSize, send, type Draft, type PasteKind, type ProtoFile, type Room } from "../mock";
import { postBlocked, postToEvent, type ProtoEvent } from "../mock-event";
import type { IconName } from "./icons";

const KINDS: PasteKind[] = ["text", "code", "markdown"];
const LABEL: Partial<Record<PasteKind, string>> = { text: "Text", code: "Code", markdown: "Formatted", link: "Link", otp: "Code number" };
const ICON: Partial<Record<PasteKind, IconName>> = { text: "text", code: "code", markdown: "text", link: "link", otp: "text" };

export default defineComponent({
  components: { PIcon },
  props: {
    /** Exactly one of room or event. */
    room: { type: Object as PropType<Room | null>, default: null },
    /** Event host: posts to the event instead ("Post"). */
    event: { type: Object as PropType<ProtoEvent | null>, default: null },
    /** Concepts that already show who you're sending to hide the "To …" chip. */
    showRecipient: { type: Boolean, default: true },
  },
  emits: ["sent"],
  data: () => ({
    text: "",
    kind: "text" as PasteKind,
    language: undefined as string | undefined,
    files: [] as ProtoFile[],
    focused: false,
    attachOpen: false,
    photoCount: 0,
  }),
  computed: {
    hasContent(): boolean {
      return this.text.trim().length > 0 || this.files.length > 0;
    },
    placeholder(): string {
      return "Paste or type";
    },
    recipientLabel(): string {
      const room = this.room;
      if (!room) return "everyone";
      return room.recipient === "everyone" ? "everyone" : deviceById(room, room.recipient)?.name ?? "everyone";
    },
    sendLabel(): string {
      return this.event ? "Post" : "Send";
    },
    disabledReason(): string | null {
      if (this.event) {
        if (this.event.phase === "ended") return "The event has ended. Nothing more can be posted";
        if (!this.hasContent) return "Paste, type or add a file first";
        const draft: Draft = { kind: "file", files: this.files };
        return postBlocked(this.event, draft);
      }
      if (!this.hasContent) return "Paste, type or add a file first";
      if (!this.room) return "Not connected";
      if (this.room.banner) return "Reconnecting. Send will work again in a moment";
      if (!this.room.devices.length) return "Nobody else is here yet. Add a device first";
      return null;
    },
    kindLabel(): string {
      return LABEL[this.kind] ?? "Text";
    },
    kindIcon(): IconName {
      return ICON[this.kind] ?? "text";
    },
    languageLabel(): string {
      return ({ typescript: "TypeScript", python: "Python", json: "JSON", bash: "Shell", diff: "Diff" } as Record<string, string>)[this.language ?? ""] ?? "Plain text";
    },
  },
  methods: {
    formatSize,
    grow() {
      const el = this.$refs.input as HTMLTextAreaElement | undefined;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    },
    onPaste(event: ClipboardEvent) {
      const pasted = event.clipboardData?.getData("text/plain") ?? "";
      if (!pasted) return;
      const found = detectKind(pasted);
      this.kind = found.kind;
      this.language = found.language;
      this.$nextTick(this.grow);
    },
    cycleKind() {
      const i = KINDS.indexOf(this.kind);
      this.kind = KINDS[(i + 1) % KINDS.length]!;
    },
    addPhoto() {
      this.attachOpen = false;
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 300;
      const ctx = c.getContext("2d");
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 400, 300);
        g.addColorStop(0, `hsl(${(this.photoCount * 70) % 360} 70% 60%)`);
        g.addColorStop(1, `hsl(${(this.photoCount * 70 + 120) % 360} 60% 35%)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 400, 300);
      }
      this.photoCount++;
      this.files.push({ name: `IMG_30${this.photoCount}.jpg`, size: 2_400_000 + this.photoCount * 91_000, type: "image/jpeg", url: c.toDataURL("image/jpeg") });
    },
    addFile() {
      this.attachOpen = false;
      this.files.push({ name: `Invoice ${this.files.length + 1}.pdf`, size: 412_000, type: "application/pdf" });
    },
    addVideo() {
      this.attachOpen = false;
      this.files.push({ name: "Beach day.mov", size: 48_300_000, type: "video/quicktime" });
    },
    submit() {
      if (this.disabledReason) return;
      const deliver = (draft: Draft) => {
        if (this.event) postToEvent(this.event, draft);
        else if (this.room) send(this.room, draft);
      };
      if (this.files.length) {
        const images = this.files.every((f) => f.type.startsWith("image/"));
        deliver({ kind: images ? "image" : "file", files: [...this.files] });
      }
      if (this.text.trim()) {
        const found = this.kind === "text" ? detectKind(this.text) : { kind: this.kind, language: this.language };
        const kind = found.kind === "otp" || found.kind === "link" ? found.kind : this.kind;
        deliver({ kind, text: this.text, ...(found.language ? { language: found.language } : {}) });
      }
      this.text = "";
      this.files = [];
      this.kind = "text";
      this.language = undefined;
      this.$nextTick(this.grow);
      this.$emit("sent");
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
  padding: 8px var(--pd-size-margin);
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
  background: var(--composer-bg, var(--pd-color-bg));
  border-top: var(--composer-border, 1px solid var(--pd-color-border));
}
.tray {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 4px 0;
}
.tile {
  position: relative;
  width: 64px;
  height: 64px;
  flex: none;
  border-radius: var(--pd-radius-field);
  overflow: hidden;
  background: var(--pd-color-surface-sunken);
}
.tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.tile-file {
  display: grid;
  place-items: center;
  height: 100%;
  color: var(--pd-color-text-secondary);
  font-size: 10px;
}
.tile-x {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 0;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  cursor: pointer;
}
.row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.attach-wrap {
  position: relative;
}
.round,
.send {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  max-width: 48px;
  max-height: 48px;
  min-width: 32px;
  min-height: 32px;
  border-radius: var(--send-radius, 50%);
  border: 0;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}
.round {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.send {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard), opacity var(--pd-motion-short);
}
.send:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.send:not(:disabled):active {
  transform: scale(0.92);
}
.attach-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 5;
  min-width: 180px;
  padding: 6px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
}
.attach-menu button {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  min-height: var(--pd-size-target);
  border: 0;
  background: none;
  font: inherit;
  color: var(--pd-color-text);
  border-radius: var(--pd-radius-control);
  text-align: left;
  cursor: pointer;
}
.attach-menu button:hover {
  background: var(--pd-color-surface-sunken);
}
.field {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--field-bg, var(--pd-color-surface));
  border: var(--field-border, 1px solid var(--pd-color-border));
  border-radius: var(--field-radius, 22px);
  padding: 4px 4px 4px 14px;
}
textarea {
  resize: none;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  font-size: max(16px, var(--pd-type-body-size));
  line-height: var(--pd-type-body-line);
  padding: 7px 0;
  max-height: 180px;
}
textarea.mono {
  font-family: var(--pd-font-mono);
  font-size: max(16px, var(--pd-type-code-size));
}
.chips {
  display: flex;
  gap: 6px;
  padding: 0 0 4px;
  flex-wrap: wrap;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 0;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
  font: inherit;
  font-size: var(--pd-type-caption-size);
  cursor: pointer;
}
.chip.to {
  cursor: default;
}
.why {
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  text-align: right;
}
</style>
