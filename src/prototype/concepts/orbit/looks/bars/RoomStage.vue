<template>
  <div class="bars" :class="{ dense, offline: !!room.banner, reduced }" :style="{ width: `${width}px`, height: `${height}px` }">
    <!-- Empty room -->
    <div v-if="alone" class="alone">
      <p class="you-line">
        <span class="sig" aria-hidden="true"><i v-for="i in 5" :key="i" :style="{ height: `${i * 3 + 2}px` }"></i></span>
        You're here as <b>{{ room.me.name }}</b>
      </p>
      <PPairing :code="room.code" small />
    </div>

    <div v-else class="field" :style="fieldStyle">
      <div class="baseline" aria-hidden="true" :style="{ top: `${geo.base}px`, left: `${geo.x0 - 6}px`, width: `${geo.total + 12}px` }"></div>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <!-- You: the "everyone" choice, first and wider -->
        <div class="col you" :class="{ on: everyone, pulse: !!pulse }" :style="colStyle(0, geo.youW)">
          <button type="button" role="radio" class="pick" :aria-checked="everyone"
            :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`" @click="pick('everyone')">
            <span class="stack" :style="{ height: `${geo.stackH}px` }">
              <span v-for="b in youBars" :key="b.i" class="bar" :class="b.cls"></span>
            </span>
            <span class="name" :style="{ marginTop: '6px' }">YOU</span>
            <span class="to" :class="{ on: everyone }">{{ everyone ? "EVERYONE" : `TO ${short(recipientName, 9).toUpperCase()}` }}</span>
          </button>
        </div>

        <div v-for="(s, k) in seats" :key="s.id" class="col" :class="{ on: s.chosen, dim: s.dim, gone: s.gone, fresh: fresh[s.id], flash: flash[s.id], wait: s.device.link === 'connecting', cant: s.device.link === 'cant-connect' }"
          :style="colStyle(k + 1, geo.colW)">
          <button type="button" role="radio" class="pick" :aria-checked="s.chosen" :aria-label="s.aria" :aria-hidden="s.gone"
            :tabindex="s.gone ? -1 : undefined" @click="!s.gone && pick(s.id)">
            <span class="stack" :style="{ height: `${geo.stackH}px` }">
              <span v-for="b in barsFor(s)" :key="b.i" class="bar" :class="b.cls"></span>
            </span>
            <span class="label" :class="{ low: geo.stagger && k % 2 === 1 }" :style="{ width: `${geo.labelW}px`, translate: `${labelShift(k + 1)}px 0` }">
              <span class="name">{{ short(s.device.name, geo.chars) }}</span>
              <span class="state" :class="s.tone">{{ s.word }}</span>
            </span>
          </button>

          <!-- Relay: one bar of the stack, tappable -->
          <button v-if="s.relayed && s.linked" type="button" class="relay" :class="{ lit: relayLit(s) }" :style="relayStyle"
            :aria-expanded="relayInfo === s.id" :aria-label="`${s.device.name} is relayed. What does that mean?`"
            @click.stop="relayInfo = relayInfo === s.id ? null : s.id">RELAY</button>

          <!-- The paste on this path: tap to find it in the timeline -->
          <button v-if="s.pasteId && s.flow !== 'landing'" type="button" class="chip" :class="`f-${s.flow}`" :aria-label="`Show this paste in the list`"
            @click.stop="$emit('focus', s.pasteId)">
            <PIcon :name="s.flow === 'failed' ? 'alert' : s.flow === 'in' ? 'chevronDown' : 'send'" :size="11" />
            <span v-if="s.count > 1">{{ s.count }}</span>
          </button>
        </div>
      </div>

      <div v-if="relaySeat" class="info" role="dialog" aria-label="Relayed connection" :style="infoStyle" @click.stop>
        <p>{{ relayText }}</p>
        <button type="button" class="x" aria-label="Close" @click="relayInfo = null"><PIcon name="x" :size="14" /></button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import PPairing from "../../../../parts/PPairing.vue";
import { deviceById, type DeliveryState, type Device, type Room } from "../../../../mock";
import {
  RELAY_TEXT, deliveryStatesOf, incomingOf, litSteps, membersOf, outgoingOf, seatModels, shortName,
  type Ghost, type SeatModel,
} from "./roomModel";

interface Geo {
  pad: number;
  youW: number;
  colW: number;
  gap: number;
  x0: number;
  total: number;
  top: number;
  base: number;
  stackH: number;
  barH: number;
  stagger: boolean;
  labelW: number;
  chars: number;
}

interface BarView {
  i: number;
  cls: string[];
}

export default defineComponent({
  components: { PIcon, PPairing },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    dense: { type: Boolean, default: false },
  },
  emits: ["focus", "pick"],
  data: () => ({
    landing: {} as Record<string, number>,
    ghosts: [] as Ghost[],
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    pulse: 0,
    relayInfo: null as string | null,
    reduced: false,
    relayText: RELAY_TEXT,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    alone(): boolean {
      return this.room.devices.length === 0 && this.ghosts.length === 0;
    },
    everyone(): boolean {
      return this.room.recipient === "everyone";
    },
    recipientName(): string {
      return deviceById(this.room, this.room.recipient)?.name ?? "everyone";
    },
    seats(): SeatModel[] {
      const members = membersOf(this.room, this.ghosts);
      return seatModels(this.room, members, outgoingOf(this.room, this.landing), incomingOf(this.room));
    },
    steps(): number {
      return this.dense ? 8 : 10;
    },
    geo(): Geo {
      const n = Math.max(1, this.seats.length);
      const pad = this.dense ? 10 : 24;
      const youW = this.dense ? 58 : 92;
      const gap = this.dense ? 8 : 16;
      const colW = Math.round(Math.max(26, Math.min(this.dense ? 54 : 76, (this.width - 2 * pad - youW - gap * n) / n)));
      const total = youW + n * (colW + gap);
      const x0 = Math.max(pad, (this.width - total) / 2);
      const stagger = colW + gap < 74;
      const labelW = stagger ? colW * 2 + gap - 4 : colW + gap - 2;
      const labelH = stagger ? 64 : 34;
      const chipH = 30;
      const stackH = Math.max(60, Math.min(this.dense ? 150 : 230, this.height - 2 * pad - labelH - chipH - 8));
      const top = Math.max(pad + chipH, (this.height - stackH - labelH - chipH) / 2 + chipH);
      const barGap = 3;
      const barH = (stackH - barGap * (this.steps - 1)) / this.steps;
      return { pad, youW, colW, gap, x0, total, top, base: top + stackH + 1, stackH, barH, stagger, labelW, chars: Math.max(4, Math.floor(labelW / 7.6)) };
    },
    fieldStyle(): Record<string, string> {
      return { "--bar-h": `${this.geo.barH}px` };
    },
    /** Your column: how far the paste in flight has got, averaged over everyone it's going to. */
    youBars(): BarView[] {
      const moving = this.seats.filter((s) => s.linked && ["out", "sent", "landing", "failed"].includes(s.flow));
      const failed = moving.some((s) => s.flow === "failed");
      const t = moving.length ? moving.reduce((sum, s) => sum + (s.flow === "out" || s.flow === "failed" ? s.progress : 1), 0) / moving.length : 0;
      const lit = moving.length ? Math.max(1, Math.floor(t * this.steps + 1e-6)) : 0;
      return this.stack((i) => (i < lit ? [failed ? "danger" : "lit"] : []));
    },
    relayStyle(): Record<string, string> {
      const mid = Math.floor(this.steps / 2);
      const fromTop = this.steps - 1 - mid;
      return { top: `${fromTop * (this.geo.barH + 3)}px`, height: `${this.geo.barH}px` };
    },
    relaySeat(): SeatModel | null {
      return this.seats.find((s) => s.id === this.relayInfo && s.relayed) ?? null;
    },
    infoStyle(): Record<string, string> {
      const k = this.seats.findIndex((s) => s.id === this.relayInfo);
      const w = Math.min(240, this.width - 16);
      const cx = this.geo.x0 + this.geo.youW + this.geo.gap + k * (this.geo.colW + this.geo.gap) + this.geo.colW / 2;
      const x = Math.min(Math.max(8, cx - w / 2), this.width - w - 8);
      return { width: `${w}px`, left: `${x}px`, top: `${this.relayStyleTop + this.geo.barH + 8}px` };
    },
    relayStyleTop(): number {
      const mid = Math.floor(this.steps / 2);
      return this.geo.top + (this.steps - 1 - mid) * (this.geo.barH + 3);
    },
    deliveryStates(): Record<string, DeliveryState> {
      return deliveryStatesOf(this.room);
    },
    arrivingIds(): string[] {
      return this.room.pastes.filter((p) => p.arriving !== undefined).map((p) => p.id);
    },
    devicesSnapshot(): Device[] {
      return this.room.devices.map((d) => ({ ...d }));
    },
  },
  watch: {
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const [key, state] of Object.entries(now)) {
        if (state === "arrived" && before[key] && before[key] !== "arrived") {
          this.landing[key] = Date.now();
          this.after(1100, () => delete this.landing[key]);
        }
      }
    },
    arrivingIds(now: string[], before: string[]) {
      if (before.some((id) => !now.includes(id))) this.bump();
    },
    "room.pastes.length"(now: number, before: number) {
      for (const p of this.room.pastes.slice(before, now)) {
        if (p.from === "me") continue;
        this.flash[p.from] = true;
        this.after(700, () => (this.flash[p.from] = false));
        if (p.arriving === undefined) this.bump();
      }
    },
    devicesSnapshot(nowDevices: Device[], beforeDevices: Device[]) {
      const now = nowDevices.map((d) => d.id);
      const before = beforeDevices.map((d) => d.id);
      for (const id of now) {
        if (before.includes(id)) continue;
        this.fresh[id] = true;
        this.after(900, () => delete this.fresh[id]);
      }
      for (const id of before.filter((x) => !now.includes(x))) {
        const device = beforeDevices.find((d) => d.id === id);
        if (!device) continue;
        const ghost: Ghost = { key: `g-${id}`, device, index: before.indexOf(id) };
        this.ghosts.push(ghost);
        this.after(2600, () => (this.ghosts = this.ghosts.filter((g) => g.key !== ghost.key)));
      }
    },
  },
  mounted() {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
    document.addEventListener("click", this.closeInfo);
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener("click", this.closeInfo);
  },
  methods: {
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    closeInfo() {
      this.relayInfo = null;
    },
    bump() {
      this.pulse = 0;
      this.$nextTick(() => {
        this.pulse = Date.now();
        this.after(700, () => (this.pulse = 0));
      });
    },
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
    },
    short(name: string, max: number): string {
      return shortName(name, max);
    },
    colStyle(k: number, w: number): Record<string, string> {
      const x = k === 0 ? this.geo.x0 : this.geo.x0 + this.geo.youW + this.geo.gap + (k - 1) * (this.geo.colW + this.geo.gap);
      return { left: `${x}px`, top: `${this.geo.top}px`, width: `${w}px` };
    },
    /** Keeps a label that is wider than its column inside the stage. */
    labelShift(k: number): number {
      const cx = this.geo.x0 + this.geo.youW + this.geo.gap + (k - 1) * (this.geo.colW + this.geo.gap) + this.geo.colW / 2;
      const half = this.geo.labelW / 2;
      return Math.min(Math.max(cx, half + 2), this.width - half - 2) - cx;
    },
    /** Bars top to bottom; `on(i)` gets the index counted from the baseline. */
    stack(on: (fromBottom: number) => string[]): BarView[] {
      return Array.from({ length: this.steps }, (_, top) => {
        const i = this.steps - 1 - top;
        return { i, cls: on(i) };
      });
    },
    barsFor(s: SeatModel): BarView[] {
      const n = this.steps;
      const lit = litSteps(s.flow, s.progress, n);
      const mid = Math.floor(n / 2);
      return this.stack((i) => {
        const cls: string[] = [];
        if (s.relayed && s.linked && i === mid) cls.push("is-relay");
        if (s.flow === "in") {
          // Incoming fills from the top down, hatched.
          if (n - 1 - i < lit) cls.push("in");
        } else if (i < lit) cls.push(s.flow === "failed" ? "danger" : s.flow === "landing" ? "ok" : "lit");
        if (s.flow === "waiting" && i === 0) cls.push("queued");
        return cls;
      });
    },
    relayLit(s: SeatModel): boolean {
      const mid = Math.floor(this.steps / 2);
      const lit = litSteps(s.flow, s.progress, this.steps);
      return s.flow === "in" ? this.steps - 1 - mid < lit : mid < lit;
    },
  },
});
</script>

<style scoped>
.bars {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --edge: var(--pd-color-border-subtle);
}
button {
  font: inherit;
  color: inherit;
  border-radius: 0;
}
.field {
  position: absolute;
  inset: 0;
  transition: opacity var(--pd-motion-short) linear;
}
.offline .field {
  opacity: 0.45;
}
.baseline {
  position: absolute;
  height: 0;
  border-top: 1px solid var(--pd-color-text);
}
.seats {
  position: absolute;
  inset: 0;
}
.col {
  position: absolute;
  transition: left var(--pd-motion-medium) var(--pd-motion-ease-standard), opacity var(--pd-motion-short) linear;
}
.pick {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.pick:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 3px;
}
.stack {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
}
.bar {
  flex: none;
  height: var(--bar-h);
  box-shadow: inset 0 0 0 1px var(--edge);
  background: transparent;
  transition: background-color 90ms linear, box-shadow 90ms linear;
}
.bar.lit {
  background: var(--pd-color-surface-inverse);
  box-shadow: inset 0 0 0 1px var(--pd-color-surface-inverse);
}
.bar.in {
  background: repeating-linear-gradient(135deg, var(--pd-color-text-secondary) 0 2px, transparent 2px 5px);
  box-shadow: inset 0 0 0 1px var(--pd-color-surface-inverse);
}
.bar.danger {
  background: var(--pd-color-danger);
  box-shadow: inset 0 0 0 1px var(--pd-color-danger);
}
.bar.ok {
  background: var(--pd-color-success);
  box-shadow: inset 0 0 0 1px var(--pd-color-success);
}
.bar.queued {
  box-shadow: inset 0 0 0 1px var(--pd-color-text);
  background: repeating-linear-gradient(90deg, var(--pd-color-text) 0 2px, transparent 2px 6px) center / 100% 1px no-repeat;
}
.col.on .bar:not(.lit, .in, .danger, .ok) {
  box-shadow: inset 0 0 0 2px var(--pd-color-border-strong);
}
.col.dim {
  opacity: 0.4;
}
.col.wait .bar,
.col.cant .bar {
  box-shadow: none;
  background: repeating-linear-gradient(90deg, var(--edge) 0 3px, transparent 3px 6px) top / 100% 1px no-repeat,
    repeating-linear-gradient(90deg, var(--edge) 0 3px, transparent 3px 6px) bottom / 100% 1px no-repeat;
}
.col.cant .bar {
  background: repeating-linear-gradient(90deg, var(--pd-color-danger) 0 3px, transparent 3px 6px) bottom / 100% 1px no-repeat;
}
.col.gone {
  opacity: 0.35;
  animation: fade-out var(--pd-motion-medium) linear 2.1s forwards;
}
.col.fresh {
  animation: fade-in var(--pd-motion-medium) linear;
}
.col.flash .bar:first-child,
.col.you.pulse .bar:first-child {
  animation: flash 700ms steps(2, jump-none) 1;
}

/* Labels */
.label {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 6px;
}
.label.low {
  margin-top: 36px;
}
.name {
  max-width: 100%;
  font-size: 11px;
  line-height: 14px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0.02em;
}
.col.on .name {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  padding: 0 3px;
}
.state {
  min-height: 14px;
  font-size: 10px;
  line-height: 14px;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.state.accent {
  color: var(--pd-color-text);
  font-weight: 700;
}
.state.ok {
  color: var(--pd-color-success);
  font-weight: 700;
}
.state.warn {
  color: var(--pd-color-danger);
  font-weight: 700;
}
.you .name {
  font-size: 12px;
}
.to {
  margin-top: 3px;
  padding: 0 4px;
  font-size: 10px;
  line-height: 15px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: inset 0 0 0 1px var(--pd-color-text);
}
.to.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}

/* Relay: a bar of its own */
.relay {
  position: absolute;
  left: 0;
  width: 100%;
  padding: 0;
  border: 0;
  display: grid;
  place-items: center;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 1;
  overflow: visible;
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 1px var(--pd-color-border-strong);
  outline: 1px dashed var(--pd-color-border-strong);
  outline-offset: 1px;
  cursor: pointer;
}
.relay::before {
  content: "";
  position: absolute;
  inset: -14px -6px;
}
.relay.lit {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.relay:focus-visible {
  outline: 2px solid var(--pd-color-text);
}

/* The paste on a path */
.chip {
  position: absolute;
  left: 50%;
  top: -26px;
  translate: -50% 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 20px;
  min-width: 20px;
  padding: 0 4px;
  border: 0;
  font-size: 10px;
  font-weight: 700;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
}
.chip::before {
  content: "";
  position: absolute;
  inset: -12px;
}
.chip.f-in,
.chip.f-waiting {
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  box-shadow: inset 0 0 0 1px var(--pd-color-text);
}
.chip.f-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger, var(--pd-color-bg));
}

/* Relay info */
.info {
  position: absolute;
  z-index: 5;
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 8px 8px 8px 10px;
  background: var(--pd-color-surface-overlay);
  box-shadow: inset 0 0 0 1px var(--pd-color-border-strong);
  font-size: 11px;
  line-height: 15px;
}
.info p {
  margin: 0;
}
.x {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin: -4px -4px 0 0;
  border: 0;
  background: none;
  cursor: pointer;
}

/* Empty room */
.alone {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  overflow: hidden;
}
.you-line {
  display: inline-flex;
  align-items: flex-end;
  gap: 8px;
  margin: 0;
  padding: 5px 10px;
  box-shadow: inset 0 0 0 1px var(--pd-color-text);
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
.you-line b {
  color: var(--pd-color-text);
}
.sig {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
}
.sig i {
  width: 4px;
  box-shadow: inset 0 0 0 1px var(--pd-color-text);
}
.sig i:first-child {
  background: var(--pd-color-text);
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 8px;
  padding-bottom: 8px;
}
.dense .alone :deep(.qr) {
  width: min(180px, 50vw);
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}
@keyframes fade-out {
  to {
    opacity: 0;
  }
}
@keyframes flash {
  0%,
  60% {
    background: var(--pd-color-surface-inverse);
  }
}
@media (prefers-reduced-motion: reduce) {
  .col,
  .bar,
  .field {
    transition: none;
  }
  .col.fresh,
  .col.flash .bar:first-child,
  .col.you.pulse .bar:first-child {
    animation: none;
  }
}
</style>
