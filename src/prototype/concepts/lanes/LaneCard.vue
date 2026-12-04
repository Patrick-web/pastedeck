<template>
  <button v-if="tile" type="button" class="tile" :class="[`dir-${entry.dir}`, `st-${stateClass}`]" :data-flight="flightKey"
    :aria-label="accessibleName" @click="$emit('open', entry)">
    <img v-if="thumb" :src="thumb" alt="" />
    <PIcon v-else :name="icon" :size="16" />
    <span v-if="badge" class="tile-badge"><PIcon :name="badge" :size="9" /></span>
  </button>

  <div v-else class="card" :class="[`dir-${entry.dir}`, `st-${stateClass}`, `k-${paste.kind}`, { 'can-retry': canRetry }]" :data-flight="flightKey">
    <button type="button" class="open" :aria-label="accessibleName" @click="$emit('open', entry)">
      <span class="preview">
        <img v-if="thumb" class="photo" :src="thumb" alt="" />
        <span v-if="thumb && (paste.files?.length ?? 0) > 1" class="more">+{{ (paste.files?.length ?? 1) - 1 }}</span>
        <span v-else-if="paste.kind === 'otp'" class="otp" dir="ltr">{{ otp }}</span>
        <span v-else-if="paste.kind === 'link'" class="link"><PIcon name="link" :size="14" /><b>{{ domain }}</b></span>
        <span v-else-if="paste.kind === 'code'" class="code" dir="ltr">{{ snippet }}</span>
        <span v-else-if="paste.kind === 'file'" class="file">
          <span class="ext">{{ ext }}</span>
          <span class="fname">{{ fileName }}</span>
        </span>
        <span v-else-if="!thumb" class="text" dir="auto">{{ snippet }}</span>
      </span>
    </button>
    <span class="meta">
      <template v-if="entry.dir === 'out'">
        <span class="state" :class="`tone-${stateClass}`">
          <PIcon v-if="badge" :name="badge" :size="12" />
          {{ stateWord }}
        </span>
      </template>
      <template v-else>
        <span class="state" :class="{ 'tone-sending': paste.arriving !== undefined }">{{ paste.arriving !== undefined ? `${Math.round(paste.arriving * 100)} %` : time }}</span>
      </template>
      <span v-if="entry.dir === 'out'" class="you" title="You sent this">You</span>
    </span>
    <span v-if="barProgress !== null" class="bar"><span :style="{ transform: `scaleX(${barProgress})` }"></span></span>
    <button v-if="stateClass === 'failed' && canRetry" type="button" class="retry" @click="$emit('retry', paste)">Send again</button>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import type { IconName } from "../../parts/icons";
import { relativeTime, type ProtoPaste } from "../../mock";
import { KIND_ICON, pasteTitle, type LaneEntry } from "./model";

export default defineComponent({
  components: { PIcon },
  props: {
    entry: { type: Object as PropType<LaneEntry>, required: true },
    now: { type: Number, required: true },
    tile: { type: Boolean, default: false },
    deviceName: { type: String, required: true },
    canRetry: { type: Boolean, default: true },
  },
  emits: ["open", "retry"],
  computed: {
    paste(): ProtoPaste {
      return this.entry.paste;
    },
    flightKey(): string | undefined {
      return this.entry.dir === "out" ? this.paste.id : undefined;
    },
    icon(): IconName {
      return KIND_ICON[this.paste.kind];
    },
    thumb(): string | undefined {
      return this.paste.kind === "image" ? this.paste.files?.[0]?.url : undefined;
    },
    stateClass(): string {
      if (this.entry.dir === "in") return this.paste.arriving !== undefined ? "sending" : "done";
      return this.entry.delivery?.state ?? "sent";
    },
    badge(): IconName | null {
      if (this.entry.dir === "in") return null;
      return ({ arrived: "checks", sent: "check", failed: "alert" } as Record<string, IconName>)[this.stateClass] ?? null;
    },
    stateWord(): string {
      const d = this.entry.delivery;
      if (!d) return "";
      switch (d.state) {
        case "waiting":
          return "Waiting";
        case "sending":
          return `${Math.round(d.progress * 100)} %`;
        case "sent":
          return "Sent";
        case "arrived":
          return "Arrived";
        case "failed":
          return "Didn't arrive";
      }
      return "";
    },
    barProgress(): number | null {
      if (this.entry.dir === "in") return this.paste.arriving ?? null;
      const d = this.entry.delivery;
      return d && (d.state === "sending" || d.state === "waiting") ? d.progress : null;
    },
    time(): string {
      return relativeTime(this.paste.at, this.now);
    },
    otp(): string {
      const c = (this.paste.text ?? "").replace(/\s/g, "");
      return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
    },
    domain(): string {
      return (this.paste.text ?? "").trim().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] ?? "";
    },
    snippet(): string {
      const t = (this.paste.text ?? "").slice(0, 400);
      if (this.paste.kind !== "markdown") return t.trim().slice(0, 140);
      return t.replace(/^#+\s*/gm, "").replace(/^[-*]\s+(\[[ x]\]\s*)?/gm, "• ").replace(/\*\*|__|[*_`]/g, "").trim().slice(0, 140);
    },
    fileName(): string {
      const files = this.paste.files ?? [];
      return files.length > 1 ? `${files.length} files` : files[0]?.name ?? "File";
    },
    ext(): string {
      const name = this.paste.files?.[0]?.name ?? "";
      const dot = name.lastIndexOf(".");
      return dot > 0 ? name.slice(dot + 1).toUpperCase().slice(0, 4) : "FILE";
    },
    accessibleName(): string {
      const what = pasteTitle(this.paste);
      if (this.entry.dir === "in") return `${what} from ${this.deviceName}, ${this.time}. Open`;
      return `${what} you sent to ${this.deviceName}: ${this.stateWord}. Open`;
    },
  },
});
</script>

<style scoped>
button {
  font: inherit;
  color: inherit;
}
/* ---------- Card (roomy lanes) ---------- */
.card {
  position: relative;
  flex: none;
  width: 132px;
  min-height: 84px;
  max-height: 150px;
  container-type: size;
  border-radius: calc(var(--pd-radius-card) * 0.62);
  background: var(--pd-color-surface);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--pd-color-border) 70%, transparent),
    0 1px 2px color-mix(in srgb, var(--pd-color-text) 6%, transparent);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition:
    transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-standard)),
    box-shadow var(--pd-motion-medium) var(--pd-motion-ease-standard),
    opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
/* Yours: a thin accent edge on the side it left from. */
.card.dir-out::before {
  content: "";
  position: absolute;
  left: 0;
  top: 10px;
  bottom: 10px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--pd-color-accent);
}
/* In transit: an outline, not yet a solid card. */
.card.st-sending,
.card.st-waiting {
  background: color-mix(in srgb, var(--pd-color-surface) 55%, transparent);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--pd-color-accent) 55%, transparent);
}
.card.st-waiting {
  box-shadow: inset 0 0 0 1.5px var(--pd-color-border);
}
.card.st-sending .preview,
.card.st-waiting .preview {
  opacity: 0.55;
}
/* Handed over but not confirmed: lifted, waiting to be taken. */
.card.st-sent {
  transform: translateY(-5px);
  box-shadow:
    0 0 0 1px var(--pd-color-border),
    0 8px 18px color-mix(in srgb, var(--pd-color-text) 14%, transparent);
}
.card.st-failed {
  box-shadow: inset 0 0 0 1.5px var(--pd-color-danger);
}
.open {
  flex: 1;
  min-height: 0;
  display: block;
  width: 100%;
  border: 0;
  padding: 0;
  background: none;
  text-align: left;
  cursor: pointer;
}
.preview {
  position: relative;
  display: block;
  height: 100%;
  padding: 8px 10px 0 12px;
  overflow: hidden;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.k-image .preview {
  padding: 0;
}
.photo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.more {
  position: absolute;
  right: 6px;
  top: 6px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}
.text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
}
@container (min-height: 110px) {
  .text {
    -webkit-line-clamp: 4;
  }
  .code {
    padding-top: 2px;
  }
}
.text {
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.otp {
  display: block;
  font-family: var(--pd-font-mono);
  font-size: 21px;
  line-height: 28px;
  font-weight: 650;
  letter-spacing: 0.04em;
  padding-top: 4px;
}
.link {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--pd-color-accent-text);
}
.link b {
  color: var(--pd-color-text);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.code {
  display: block;
  font-family: var(--pd-font-mono);
  font-size: 10.5px;
  line-height: 14px;
  white-space: pre;
  color: var(--pd-color-text-secondary);
}
.file {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ext {
  align-self: flex-start;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.05em;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.fname {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 7px 12px;
  font-size: 11px;
  line-height: 14px;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.k-image .meta {
  position: absolute;
  left: 6px;
  top: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  color: #fff;
  background: rgba(0, 0, 0, 0.55);
  pointer-events: none;
}
.k-image .more {
  top: auto;
  bottom: 6px;
}
.k-image .meta .state {
  color: #fff;
}
.state {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
}
.tone-arrived {
  color: var(--pd-color-success);
}
.tone-failed {
  color: var(--pd-color-danger);
}
.tone-sending {
  color: var(--pd-color-accent-text);
  font-variant-numeric: tabular-nums;
}
.you {
  margin-left: auto;
  font-weight: 700;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--pd-color-accent-text);
}
.k-image .you {
  color: #fff;
}
.bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: color-mix(in srgb, var(--pd-color-accent) 18%, transparent);
}
.bar span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: left;
  transition: transform 100ms linear;
}
.dir-in .bar span {
  transform-origin: right;
}
.retry {
  position: absolute;
  inset: auto 6px 6px 6px;
  min-height: 30px;
  border: 0;
  border-radius: calc(var(--pd-radius-control) * 0.7);
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.st-failed.can-retry .meta {
  visibility: hidden;
}

/* ---------- Tile (slim lanes, many devices) ---------- */
.tile {
  position: relative;
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 9px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface);
  color: var(--pd-color-text-secondary);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--pd-color-border) 80%, transparent);
  cursor: pointer;
  transition: transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-standard));
}
.tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: inherit;
}
.tile.dir-out {
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--pd-color-accent) 70%, transparent);
  color: var(--pd-color-accent-text);
}
.tile.st-sending,
.tile.st-waiting {
  background: transparent;
  opacity: 0.7;
}
.tile.st-sent {
  transform: translateY(-4px);
}
.tile.st-failed {
  box-shadow: inset 0 0 0 1.5px var(--pd-color-danger);
}
.tile-badge {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text-secondary);
  box-shadow: 0 0 0 1.5px var(--pd-color-bg);
}
.st-arrived .tile-badge {
  background: var(--pd-color-success);
  color: var(--pd-color-bg);
}
.st-failed .tile-badge {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
@media (prefers-reduced-motion: reduce) {
  .card,
  .tile {
    transition: opacity 150ms linear;
  }
  .card.st-sent,
  .tile.st-sent {
    transform: none;
  }
}
</style>
