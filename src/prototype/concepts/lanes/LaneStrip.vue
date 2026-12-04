<template>
  <!-- Board column (expanded): you are below, the device is at the top; the rail runs up the side. -->
  <section v-if="mode === 'column'" class="column" :class="classes" :style="hueStyle" :aria-label="device.name">
    <button type="button" class="col-head" role="radio" :aria-checked="selected" :disabled="gone" :aria-label="dockLabel"
      @click="$emit('pick', device.id)">
      <span class="dock-avatar"><PAvatar :device="device" :size="44" :ring="ring" :progress="activity.progress" :selected="selected" show-kind /></span>
      <span class="dock-text">
        <b>{{ device.name }}</b>
        <small :class="`w-${activity.state}`">
          <PIcon v-if="device.link === 'relayed' && !gone" name="relay" :size="12" />{{ stateWord }}
        </small>
      </span>
      <span v-if="selected" class="only">Only here</span>
    </button>
    <p class="activity" :class="`a-${activity.state}`" aria-live="polite">
      <span>{{ activity.text }}</span>
      <button v-if="device.link === 'relayed' && !gone" type="button" class="why" :aria-expanded="relayOpen" @click="relayOpen = !relayOpen">What's a relay?</button>
    </p>
    <p v-if="relayOpen && device.link === 'relayed'" class="relay-note">{{ relayNote }}</p>
    <div class="col-body">
      <LaneRail class="col-rail" orientation="v" :state="activity.state" :progress="activity.progress"
        :relayed="device.link === 'relayed'" :lit="targeted" :kind="activity.kind" />
      <TransitionGroup tag="div" name="lc" class="col-cards">
        <div v-for="e in newestFirst" :key="e.key" class="col-card" :class="`dir-${e.dir}`" :data-flight="e.dir === 'out' ? e.paste.id : undefined">
          <p v-if="e.delivery" class="col-status" :class="`t-${e.delivery.state}`">
            <PIcon v-if="e.delivery.state === 'arrived'" name="checks" :size="14" />
            <PIcon v-else-if="e.delivery.state === 'sent'" name="check" :size="14" />
            <PIcon v-else-if="e.delivery.state === 'failed'" name="alert" :size="14" />
            <span>{{ deliveryWord(e.delivery, device.name) }}</span>
            <span v-if="e.delivery.state === 'sending'" class="col-bar"><span :style="{ transform: `scaleX(${e.delivery.progress})` }"></span></span>
          </p>
          <PCard :paste="e.paste" :room="room" :now="now" :for-device="device.id" @open="$emit('view', $event)" @retry="$emit('retry', $event)" />
        </div>
      </TransitionGroup>
      <p v-if="!entries.length" class="col-empty">Nothing exchanged with {{ device.name }} yet. Pick this column, then paste.</p>
    </div>
  </section>

  <!-- Phone lane: the line from you (the trunk on the left) to the device (the dock on the right). -->
  <li v-else class="lane" :class="classes" :style="hueStyle">
    <span class="trunk" aria-hidden="true"></span>
    <span class="branch" aria-hidden="true"></span>
    <div class="row">
      <div class="rail-zone">
        <LaneRail class="lane-rail" :state="activity.state" :progress="activity.progress" :relayed="device.link === 'relayed'"
          :lit="targeted" :kind="activity.kind" />
        <span v-if="mode === 'roomy'" class="activity below" :class="`a-${activity.state}`">
          <span v-if="selected" class="only">Only here</span><span class="activity-text">{{ activity.text }}</span>
        </span>
        <button v-if="device.link === 'relayed' && !gone" type="button" class="relay-hit" :aria-expanded="relayOpen"
          :aria-label="`${device.name} is relayed. What does that mean?`" @click="relayOpen = !relayOpen"></button>
        <TransitionGroup v-if="mode === 'slim'" tag="div" name="lc" class="tiles">
          <LaneCard v-for="e in tileEntries" :key="e.key" :entry="e" :now="now" :device-name="device.name" tile
            @open="$emit('open', $event)" />
          <span v-if="hiddenTiles" key="more" class="tiles-more">+{{ hiddenTiles }}</span>
        </TransitionGroup>
      </div>
      <button type="button" class="dock" role="radio" :aria-checked="selected" :disabled="gone" :aria-label="dockLabel"
        @click="$emit('pick', device.id)">
        <span class="dock-text">
          <b>{{ device.name }}</b>
          <small :class="`w-${mode === 'slim' ? activity.state : 'link'}`">
            <PIcon v-if="device.link === 'relayed' && !gone && (mode === 'roomy' || activity.state === 'idle')" name="relay" :size="11" />{{ mode === "slim" ? slimWord : stateWord }}
          </small>
        </span>
        <span class="dock-avatar"><PAvatar :device="device" :size="40" :ring="ring" :progress="activity.progress" :selected="selected" show-kind /></span>
      </button>
    </div>
    <p v-if="relayOpen && device.link === 'relayed'" class="relay-note" role="note">{{ relayNote }}</p>
    <template v-if="mode === 'roomy'">
      <TransitionGroup tag="div" name="lc" class="track" :aria-label="`Pastes with ${device.name}`">
        <LaneCard v-for="e in newestFirst" :key="e.key" :entry="e" :now="now" :device-name="device.name" :can-retry="!gone"
          @open="$emit('open', $event)" @retry="$emit('retry', $event)" />
        <span v-if="!entries.length" key="empty" class="track-empty">Nothing yet. {{ selected ? "Paste below to send it here." : "Tap the name to send only here." }}</span>
      </TransitionGroup>
    </template>
  </li>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PAvatar, { type Ring } from "../../parts/PAvatar.vue";
import PCard from "../../parts/PCard.vue";
import PIcon from "../../parts/PIcon.vue";
import type { Device, ProtoPaste, Room } from "../../mock";
import LaneCard from "./LaneCard.vue";
import LaneRail from "./LaneRail.vue";
import { deliveryWord, linkWord, pasteTitle, type LaneActivity, type LaneEntry } from "./model";

export type LaneMode = "roomy" | "slim" | "column";

export default defineComponent({
  components: { LaneCard, LaneRail, PAvatar, PCard, PIcon },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    device: { type: Object as PropType<Device>, required: true },
    entries: { type: Array as PropType<LaneEntry[]>, required: true },
    activity: { type: Object as PropType<LaneActivity>, required: true },
    mode: { type: String as PropType<LaneMode>, required: true },
    gone: { type: Boolean, default: false },
    targeted: { type: Boolean, default: false },
    selected: { type: Boolean, default: false },
    /** The trunk below this lane carries a send to this lane or one above it. */
    trunkLit: { type: Boolean, default: false },
    first: { type: Boolean, default: false },
    flash: { type: String as PropType<"incoming" | "arrived" | null>, default: null },
    now: { type: Number, required: true },
  },
  emits: {
    pick: (id: string) => typeof id === "string",
    open: (entry: LaneEntry) => Boolean(entry),
    retry: (paste: ProtoPaste) => Boolean(paste),
    view: (paste: ProtoPaste) => Boolean(paste),
  },
  data: () => ({ relayOpen: false }),
  methods: { deliveryWord },
  watch: {
    "entries.length"(n: number, o: number) {
      if (n <= o) return;
      // Something new arrived in this lane: bring the newest end into view, unless the
      // person had scrolled back to look at older cards.
      const track = (this.$el as HTMLElement | null)?.querySelector?.(".track");
      if (track instanceof HTMLElement && Math.abs(track.scrollLeft) < 160) track.scrollTo({ left: 0, behavior: "auto" });
    },
  },
  computed: {
    classes(): Array<string | Record<string, boolean>> {
      return [
        this.mode,
        `rail-${this.activity.state}`,
        { gone: this.gone, targeted: this.targeted, selected: this.selected, "trunk-lit": this.trunkLit, first: this.first, dim: !this.targeted && !this.gone },
        this.flash ? `flash-${this.flash}` : "",
      ];
    },
    hueStyle(): Record<string, string> {
      return { "--hue": String(this.device.hue) };
    },
    newestFirst(): LaneEntry[] {
      return [...this.entries].reverse();
    },
    tileEntries(): LaneEntry[] {
      return this.newestFirst.slice(0, 4);
    },
    hiddenTiles(): number {
      return Math.max(0, this.entries.length - 4);
    },
    ring(): Ring {
      const s = this.activity.state;
      if (s === "gone" || s === "failed" || s === "unreachable") return "failed";
      if (s === "connecting" || s === "waiting") return "connecting";
      if (s === "sending" || s === "receiving") return "progress";
      if (s === "arrived") return "arrived";
      if (this.device.link === "relayed") return "relayed";
      return "none";
    },
    stateWord(): string {
      if (this.gone) return "Left the room";
      return linkWord(this.device);
    },
    /** Slim lanes have one line under the name, so it carries the activity when there is one. */
    slimWord(): string {
      const a = this.activity;
      if (this.gone) return "Left";
      switch (a.state) {
        case "sending":
        case "receiving":
          return `${a.state === "sending" ? "↑" : "↓"} ${Math.round(a.progress * 100)} %`;
        case "sent":
          return "Sent";
        case "arrived":
          return "Arrived";
        case "failed":
          return "Didn't arrive";
        case "waiting":
          return "Waiting…";
      }
      return linkWord(this.device);
    },
    relayNote(): string {
      return `Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end, and the relay can't read it.`;
    },
    dockLabel(): string {
      const parts = [this.device.name, `${this.device.kind}`, this.stateWord.toLowerCase(), this.activity.text];
      const latest = this.entries[this.entries.length - 1];
      if (latest) parts.push(`latest: ${pasteTitle(latest.paste)}`);
      parts.push(this.selected ? "Sending only here. Tap to send to everyone" : `Send only to ${this.device.name}`);
      return parts.join(", ");
    },
  },
});
</script>

<style scoped>
button {
  font: inherit;
  color: inherit;
}
/* ================= Phone lane ================= */
.lane {
  --trunk-x: 16px;
  --rail-y: 26px;
  --line: 2.5px;
  position: relative;
  list-style: none;
  padding: 4px 0 6px var(--gutter, 34px);
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
/* Identity: a faint wash of the device's own hue behind its end of the lane. */
.lane::before {
  content: "";
  position: absolute;
  inset: 0 0 0 calc(var(--gutter, 34px) - 6px);
  border-radius: var(--pd-radius-card) 0 0 var(--pd-radius-card);
  background: linear-gradient(to left, oklch(var(--wash-l, 0.8) 0.1 var(--hue) / 0.22), transparent 70%);
  pointer-events: none;
  transition: background var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.lane.selected::before {
  background:
    linear-gradient(to left, oklch(var(--wash-l, 0.8) 0.1 var(--hue) / 0.22), transparent 70%),
    color-mix(in srgb, var(--pd-color-accent) 12%, transparent);
}
.trunk,
.branch {
  position: absolute;
  left: var(--trunk-x);
  border: 0 solid var(--pd-color-border);
  transition: border-color var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.trunk {
  top: 0;
  bottom: 0;
  border-left-width: var(--line);
}
.lane.roomy {
  flex: 1 1 148px;
  max-height: 228px;
  display: flex;
  flex-direction: column;
}
.lane.roomy .track {
  flex: 1;
  min-height: 96px;
}
.lane.slim {
  padding-top: 7px;
  padding-bottom: 7px;
  --rail-y: 29px;
}
.lane.first .trunk {
  top: calc(var(--rail-y) + 12px);
}
.branch {
  top: var(--rail-y);
  width: calc(var(--gutter, 34px) - var(--trunk-x));
  height: 14px;
  border-top-width: var(--line);
  border-left-width: var(--line);
  border-top-left-radius: 12px;
}
.trunk-lit .trunk,
.targeted .branch {
  border-color: color-mix(in oklch, var(--pd-color-accent) 35%, var(--pd-color-border));
}
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding-right: 12px;
}
.rail-zone {
  position: relative;
  flex: 1;
  min-width: 0;
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}
.lane-rail {
  position: absolute;
  left: -2px;
  right: 4px;
  top: calc(50% - 7px);
}
.slim .lane-rail {
  --relay-at: 24%;
}
.dock {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: none;
  padding: 2px;
  border-radius: 999px;
  cursor: pointer;
  text-align: right;
  min-width: 0;
  max-width: 58%;
  touch-action: manipulation;
}
.dock:disabled {
  cursor: default;
}
.dock-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}
.dock-text b {
  font-size: var(--pd-type-subhead-size);
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dock-text small {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.w-sending,
.w-receiving {
  color: var(--pd-color-accent-text) !important;
  font-weight: 650;
}
.w-arrived {
  color: var(--pd-color-success) !important;
  font-weight: 650;
}
.w-failed,
.w-gone,
.w-unreachable {
  color: var(--pd-color-danger) !important;
}
.dock-avatar {
  position: relative;
  display: grid;
  border-radius: 50%;
}
/* M11: the sender's avatar flashes once when something arrives from it. */
.dock-avatar::after {
  content: "";
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--pd-color-accent);
  opacity: 0;
  pointer-events: none;
}
.flash-incoming .dock-avatar::after {
  animation: flash var(--pd-motion-long) var(--pd-motion-ease-standard) 1;
}
/* M9: one pulse when the device confirms. */
.flash-arrived .dock-avatar {
  animation: pulse var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-standard)) 1;
}
@keyframes flash {
  40% {
    opacity: 1;
  }
}
@keyframes pulse {
  50% {
    transform: scale(1.08);
  }
}
.activity {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.activity.below {
  position: absolute;
  left: 6px;
  right: 0;
  top: calc(50% + 6px);
  gap: 6px;
  line-height: 16px;
  min-width: 0;
}
.activity-text {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.a-sending,
.a-receiving {
  color: var(--pd-color-accent-text);
  font-weight: 600;
}
.a-arrived {
  color: var(--pd-color-success);
  font-weight: 600;
}
.a-failed,
.a-gone {
  color: var(--pd-color-danger);
  font-weight: 600;
}
.only {
  flex: none;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-size: 11px;
  font-weight: 700;
}
.only.above {
  position: absolute;
  left: 6px;
  bottom: calc(50% + 6px);
  line-height: 15px;
}
/* The relay checkpoint is a real button: tap it for the plain-words explanation. */
.relay-hit {
  position: absolute;
  z-index: 3;
  left: calc(var(--relay-at, 50%) - 22px);
  top: calc(50% - 22px);
  width: 44px;
  height: 44px;
  border: 0;
  padding: 0;
  border-radius: 50%;
  background: none;
  cursor: help;
}
.slim .relay-hit {
  --relay-at: 24%;
}
.why {
  margin-left: auto;
  flex: none;
  border: 0;
  background: none;
  padding: 4px 0;
  color: var(--pd-color-accent-text);
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  cursor: pointer;
}
.relay-note {
  position: relative;
  margin: 2px 12px 4px 2px;
  padding: 8px 10px;
  border-radius: var(--pd-radius-field);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
.track {
  position: relative;
  display: flex;
  flex-direction: row-reverse;
  gap: 8px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  overflow-anchor: none;
  padding: 8px 12px 2px 2px;
  scrollbar-width: none;
  mask-image: linear-gradient(to right, transparent 4px, #000 48px);
}
.track::-webkit-scrollbar {
  display: none;
}
.track-empty {
  align-self: center;
  margin-right: auto;
  padding: 18px 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.tiles {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: row-reverse;
  align-items: center;
  gap: 5px;
  padding-left: 6px;
}
.tiles-more {
  font-size: 11px;
  font-weight: 700;
  color: var(--pd-color-text-secondary);
  padding: 2px 5px;
  border-radius: 6px;
  background: var(--pd-color-bg);
}
.gone {
  opacity: 0.55;
}
.gone .dock-text b {
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}
/* When one device is picked, the others step back (still readable, still tappable). */
.lane.dim .track {
  opacity: 0.6;
}

/* Cards entering a lane: from the device's side if they came from it. */
.lc-enter-active {
  transition:
    transform var(--pd-motion-medium) var(--pd-motion-ease-enter),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.lc-enter-from.dir-in {
  transform: translateX(24px);
  opacity: 0;
}
.lc-move {
  transition: transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-standard));
}

/* ================= Board column ================= */
.column {
  position: relative;
  flex: 1 0 280px;
  max-width: 440px;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-sunken);
  overflow: hidden;
  transition:
    box-shadow var(--pd-motion-medium) var(--pd-motion-ease-standard),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.column.selected {
  box-shadow: inset 0 0 0 2px var(--pd-color-accent);
}
.col-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 14px 10px;
  border: 0;
  text-align: left;
  cursor: pointer;
  background: linear-gradient(to bottom, oklch(var(--wash-l, 0.8) 0.09 var(--hue) / 0.32), transparent);
}
.col-head:disabled {
  cursor: default;
}
.col-head .dock-text b {
  font-size: var(--pd-type-headline-size);
}
.col-head .dock-text small {
  justify-content: flex-start;
}
.col-head .only {
  margin-left: auto;
}
.column .activity {
  padding: 0 14px 8px 16px;
}
.column .relay-note {
  margin: 0 14px 10px;
}
.col-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
}
.col-rail {
  position: absolute;
  left: 6px;
  top: 8px;
  bottom: 12px;
  height: auto;
}
.col-cards {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 12px 16px 28px;
  scrollbar-width: thin;
}
.col-card.dir-out :deep(.card) {
  background: color-mix(in srgb, var(--pd-color-accent) 7%, var(--pd-color-surface));
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
}
/* The paste's own chip sums up every device; a column shows only this device's delivery. */
.col-card.dir-out :deep(.delivery) {
  display: none;
}
.col-status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 2px;
  padding: 6px 12px;
  border-radius: calc(var(--pd-radius-card) * 0.7) calc(var(--pd-radius-card) * 0.7) 6px 6px;
  background: color-mix(in srgb, var(--pd-color-accent) 7%, var(--pd-color-surface));
  font-size: var(--pd-type-footnote-size);
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.col-status.t-arrived {
  color: var(--pd-color-success);
}
.col-status.t-sending {
  color: var(--pd-color-accent-text);
}
.col-status.t-failed {
  color: var(--pd-color-danger);
}
.col-bar {
  flex: 1;
  max-width: 120px;
  height: 4px;
  margin-left: auto;
  border-radius: 2px;
  overflow: hidden;
  background: color-mix(in srgb, var(--pd-color-accent) 18%, transparent);
}
.col-bar span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: left;
  transition: transform 100ms linear;
}
.col-empty {
  position: absolute;
  inset: 8px 16px auto 30px;
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}

@media (prefers-reduced-motion: reduce) {
  .lc-enter-from.dir-in {
    transform: none;
  }
  .lc-enter-active {
    transition: opacity 150ms linear;
  }
  .lc-move {
    transition: none;
  }
  .flash-arrived .dock-avatar {
    animation: none;
  }
}
</style>
