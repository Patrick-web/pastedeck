<template>
  <div ref="root" class="wire" :class="{ dense, offline: !!room.banner, dragging, gl: mode === 'gl' && !alone }" :style="{ width: `${width}px`, height: `${height}px` }"
    @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd">
    <canvas v-show="mode === 'gl' && !alone" ref="canvas" class="layer" :style="{ width: `${width}px`, height: `${height}px` }" aria-hidden="true"></canvas>

    <!-- Empty room -->
    <div v-if="alone" class="alone">
      <div class="mini" aria-hidden="true"><WireSvg :lines="miniModel.lines" :frame="miniFrame" /></div>
      <p class="you-line">You're here as <b>{{ room.me.name }}</b></p>
      <PPairing :code="room.code" small />
    </div>

    <template v-else>
      <div class="drawing">
        <WireSvg v-if="mode === 'svg'" :lines="model.lines" :frame="frame" />
      </div>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="hit you" :class="{ on: everyone }" :aria-checked="everyone"
          :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`" :style="hitStyle(you)" @click="pick('everyone')"></button>
        <button v-for="s in seatViews" :key="s.id" type="button" role="radio" class="hit" :class="{ on: s.model.chosen, gone: s.model.gone }"
          :aria-checked="s.model.chosen" :aria-label="s.model.aria" :aria-hidden="s.model.gone" :tabindex="s.model.gone ? -1 : undefined"
          :style="hitStyle(s.box)" @click="!s.model.gone && pick(s.id)"></button>
      </div>

      <div class="label you-label" aria-hidden="true" :style="labelStyle(you, false)">
        <span class="name">YOU</span>
        <span class="to" :class="{ on: everyone }">{{ everyone ? "EVERYONE" : `TO ${short(recipientName, 10).toUpperCase()}` }}</span>
      </div>
      <div v-for="s in seatViews" :key="`l-${s.id}`" class="label" aria-hidden="true"
        :class="{ on: s.model.chosen, dim: s.model.dim, gone: s.model.gone, flash: flash[s.id], fresh: fresh[s.id] }" :style="labelStyle(s.box, s.up)">
        <span class="name">{{ short(s.model.device.name, chars) }}</span>
        <span v-if="s.model.word" class="state" :class="s.model.tone">{{ s.model.word }}</span>
      </div>

      <button v-for="s in relayViews" :key="`r-${s.id}`" type="button" class="relay" :style="at(s.relay)"
        :aria-expanded="relayInfo === s.id" :aria-label="`${s.model.device.name} is relayed. What does that mean?`"
        @click.stop="relayInfo = relayInfo === s.id ? null : s.id">RELAY</button>

      <button v-for="s in chipViews" :key="`c-${s.id}`" type="button" class="chip" :class="`f-${s.model.flow}`" :style="at(s.front)"
        aria-label="Show this paste in the list" @click.stop="s.model.pasteId && $emit('focus', s.model.pasteId)">
        <PIcon :name="s.model.flow === 'failed' ? 'alert' : kindIconOf(s.model.pasteId)" :size="11" />
        <span v-if="s.model.count > 1">{{ s.model.count }}</span>
      </button>

      <div v-if="relayOpen" class="info" role="dialog" aria-label="Relayed connection" :style="infoStyle(relayOpen)" @click.stop>
        <p>{{ relayText }}</p>
        <button type="button" class="x" aria-label="Close" @click="relayInfo = null"><PIcon name="x" :size="14" /></button>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import PPairing from "../../../../parts/PPairing.vue";
import type { IconName } from "../../../../parts/icons";
import { deviceById, type DeliveryState, type Device, type Room } from "../../../../mock";
import { kindIcon } from "../../OrbitStage.vue";
import WireSvg from "./WireSvg.vue";
import { WireGL } from "./renderer";
import { buildRoom, pickSlots, type Anchor, type RoomModel } from "./roomScene";
import { RELAY_TEXT, deliveryStatesOf, incomingOf, membersOf, outgoingOf, seatModels, shortName, type Ghost, type SeatModel } from "./roomModel";
import { canUseWebGL, fit, project, type Frame, type View } from "./scene";

interface Pt {
  x: number;
  y: number;
}
interface Box2 {
  x: number;
  y: number;
  top: number;
  bottom: number;
  size: number;
}
interface SeatView {
  id: string;
  model: SeatModel;
  box: Box2;
  up: boolean;
  relay: Pt | null;
  front: Pt | null;
}

export default defineComponent({
  components: { PIcon, PPairing, WireSvg },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    dense: { type: Boolean, default: false },
  },
  emits: ["focus", "pick"],
  data: () => ({
    mode: "svg" as "svg" | "gl",
    reduced: false,
    gl: null as WireGL | null,
    drag: { theta: 0, phi: 0 },
    dragFrom: null as { x: number; y: number; theta: number; phi: number; id: number } | null,
    dragging: false,
    raf: 0,
    linesDirty: true,
    landing: {} as Record<string, number>,
    ghosts: [] as Ghost[],
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    relayInfo: null as string | null,
    relayText: RELAY_TEXT,
    observer: null as MutationObserver | null,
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
      return seatModels(this.room, membersOf(this.room, this.ghosts), outgoingOf(this.room, this.landing), incomingOf(this.room));
    },
    wide(): boolean {
      return this.width > this.height * 1.1;
    },
    baseView(): View {
      return { theta: 45, phi: this.wide ? 35.26 : 55 };
    },
    view(): View {
      if (this.mode === "svg") return this.baseView;
      return { theta: this.baseView.theta + this.drag.theta, phi: Math.min(78, Math.max(18, this.baseView.phi + this.drag.phi)) };
    },
    steps(): number {
      return this.dense ? 8 : 10;
    },
    model(): RoomModel {
      const slots = pickSlots(this.seats.length, this.baseView, this.wide);
      return buildRoom(this.seats, this.room.me.kind, this.steps, this.everyone, slots);
    },
    labelW(): number {
      return this.dense ? 92 : 124;
    },
    chars(): number {
      return Math.floor(this.labelW / 7.4);
    },
    frame(): Frame {
      const pts = Object.entries(this.model.lines).filter(([k]) => k !== "grid").map(([, v]) => v);
      const side = this.labelW / 2 + 4;
      return fit(pts, this.width, this.height, { l: side, r: side, t: this.dense ? 34 : 40, b: this.dense ? 40 : 48 }, this.view, this.dense ? 46 : 64);
    },
    you(): Box2 {
      return this.box2(this.model.you);
    },
    seatViews(): SeatView[] {
      const youY = this.you.y;
      return this.seats.flatMap((m): SeatView[] => {
        const a = this.model.seats[m.id];
        if (!a) return [];
        const box = this.box2(a);
        return [{ id: m.id, model: m, box, up: box.y < youY - 4, relay: a.relay ? this.p(a.relay) : null, front: a.front ? this.p(a.front) : null }];
      });
    },
    relayViews(): Array<SeatView & { relay: Pt }> {
      return this.seatViews.filter((s): s is SeatView & { relay: Pt } => s.relay !== null && s.model.linked);
    },
    chipViews(): Array<SeatView & { front: Pt }> {
      return this.seatViews.filter((s): s is SeatView & { front: Pt } => s.front !== null);
    },
    relayOpen(): (SeatView & { relay: Pt }) | null {
      return this.relayViews.find((s) => s.id === this.relayInfo) ?? null;
    },
    miniModel(): RoomModel {
      return buildRoom([], this.room.me.kind, this.steps, false, []);
    },
    miniFrame(): Frame {
      const pts = Object.entries(this.miniModel.lines).filter(([k]) => k !== "grid").map(([, v]) => v);
      return fit(pts, 160, 96, { l: 8, r: 8, t: 8, b: 8 }, { theta: 45, phi: 35.26 }, 40);
    },
    deliveryStates(): Record<string, DeliveryState> {
      return deliveryStatesOf(this.room);
    },
    devicesSnapshot(): Device[] {
      return this.room.devices.map((d) => ({ ...d }));
    },
  },
  watch: {
    model() {
      this.linesDirty = true;
      this.requestDraw();
    },
    frame() {
      this.requestDraw();
    },
    alone(now: boolean) {
      if (!now) {
        this.linesDirty = true;
        this.$nextTick(() => this.requestDraw());
      }
    },
    reduced(now: boolean) {
      if (now) this.useSvg();
      else this.tryGL();
    },
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const [key, state] of Object.entries(now)) {
        if (state === "arrived" && before[key] && before[key] !== "arrived") {
          this.landing[key] = Date.now();
          this.after(1100, () => delete this.landing[key]);
        }
      }
    },
    "room.pastes.length"(now: number, before: number) {
      for (const p of this.room.pastes.slice(before, now)) {
        if (p.from === "me") continue;
        this.flash[p.from] = true;
        this.after(700, () => (this.flash[p.from] = false));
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
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", this.requestDraw);
    // Theme and scheme are set on an ancestor: redraw when one of them changes.
    this.observer = new MutationObserver(() => this.requestDraw());
    for (let el = (this.$refs.root as HTMLElement).parentElement; el; el = el.parentElement) {
      this.observer.observe(el, { attributes: true, attributeFilter: ["style", "class", "data-scheme", "data-skin", "data-theme"] });
    }
    document.addEventListener("click", this.closeInfo);
    if (!this.reduced) this.tryGL();
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    matchMedia("(prefers-color-scheme: dark)").removeEventListener("change", this.requestDraw);
    document.removeEventListener("click", this.closeInfo);
    this.useSvg();
  },
  methods: {
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    tryGL() {
      if (this.gl || !canUseWebGL()) return;
      const canvas = this.$refs.canvas as HTMLCanvasElement | undefined;
      if (!canvas) return;
      WireGL.create(canvas).then((gl) => {
        if (this.reduced || !this.$refs.root) {
          gl.dispose();
          return;
        }
        this.gl = markRaw(gl);
        this.mode = "gl";
        this.linesDirty = true;
        this.requestDraw();
      }, () => (this.mode = "svg"));
    },
    useSvg() {
      this.gl?.dispose();
      this.gl = null;
      this.mode = "svg";
    },
    /** One frame, on demand: nothing renders while idle. */
    requestDraw() {
      if (this.raf || !this.gl) return;
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        const gl = this.gl;
        const root = this.$refs.root as HTMLElement | undefined;
        if (!gl || !root || this.alone) return;
        if (this.linesDirty) {
          gl.setLines(this.model.lines);
          this.linesDirty = false;
        }
        gl.render(this.frame, root);
      });
    },
    dragStart(e: PointerEvent) {
      if (this.mode !== "gl" || this.alone || (e.target as HTMLElement).closest("button, .info")) return;
      this.dragFrom = { x: e.clientX, y: e.clientY, theta: this.drag.theta, phi: this.drag.phi, id: e.pointerId };
      try {
        (this.$refs.root as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointers can't be captured; dragging still works inside the stage.
      }
    },
    dragMove(e: PointerEvent) {
      const d = this.dragFrom;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!this.dragging && Math.hypot(dx, dy) < 4) return;
      this.dragging = true;
      this.drag = { theta: Math.min(40, Math.max(-40, d.theta - dx * 0.35)), phi: Math.min(25, Math.max(-25, d.phi + dy * 0.25)) };
    },
    dragEnd(e: PointerEvent) {
      if (!this.dragFrom || this.dragFrom.id !== e.pointerId) return;
      this.dragFrom = null;
      this.dragging = false;
    },
    closeInfo() {
      this.relayInfo = null;
    },
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
    },
    short(name: string, max: number): string {
      return shortName(name, max);
    },
    kindIconOf(pasteId: string | null): IconName {
      const p = this.room.pastes.find((x) => x.id === pasteId);
      return p ? kindIcon(p.kind) : "send";
    },
    p(v: [number, number, number]): Pt {
      return project(this.frame, v);
    },
    box2(a: Anchor): Box2 {
      const top = this.p(a.top);
      const bottom = this.p(a.bottom);
      const mid = this.p(a.mid);
      const size = Math.max(44, bottom.y - top.y + 14);
      return { x: mid.x, y: mid.y, top: Math.min(top.y, mid.y - size / 2), bottom: Math.max(bottom.y, mid.y + size / 2), size };
    },
    hitStyle(b: Box2): Record<string, string> {
      return { width: `${b.size}px`, height: `${b.size}px`, transform: `translate(${b.x - b.size / 2}px, ${b.y - b.size / 2}px)` };
    },
    labelStyle(b: Box2, up: boolean): Record<string, string> {
      const w = this.labelW;
      return up
        ? { width: `${w}px`, transform: `translate(${b.x - w / 2}px, ${b.top - 2}px) translateY(-100%)` }
        : { width: `${w}px`, transform: `translate(${b.x - w / 2}px, ${b.bottom + 2}px)` };
    },
    at(p: Pt): Record<string, string> {
      return { transform: `translate(${p.x}px, ${p.y}px)` };
    },
    infoStyle(s: SeatView & { relay: Pt }): Record<string, string> {
      const w = Math.min(240, this.width - 16);
      const x = Math.min(Math.max(8, s.relay.x - w / 2), this.width - w - 8);
      const below = s.relay.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? s.relay.y + 18 : s.relay.y - 18}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.wire {
  position: relative;
  overflow: hidden;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  user-select: none;
  -webkit-user-select: none;
}
.wire.gl {
  touch-action: none;
  cursor: grab;
}
.wire.dragging {
  cursor: grabbing;
}
button {
  font: inherit;
  color: inherit;
  border-radius: 0;
}
.layer,
.drawing {
  position: absolute;
  left: 0;
  top: 0;
  inset: 0;
}
.drawing,
.layer,
.seats,
.label {
  transition: opacity var(--pd-motion-short) linear;
}
.offline .drawing,
.offline .layer,
.offline .label {
  opacity: 0.4;
}
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.hit {
  position: absolute;
  left: 0;
  top: 0;
  padding: 0;
  border: 0;
  background: none;
  pointer-events: auto;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.hit:focus-visible {
  outline: 2px solid var(--pd-color-border-strong);
  outline-offset: -2px;
}
.hit.gone {
  pointer-events: none;
}
.label,
.relay,
.chip,
.info {
  position: absolute;
  left: 0;
  top: 0;
}
.label {
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  text-align: center;
}
.name {
  max-width: 100%;
  font-size: 11px;
  line-height: 15px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.label.on .name {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.label.dim {
  opacity: 0.5;
}
.label.flash .name {
  animation: flash 700ms steps(1, end) 1;
}
.label.fresh {
  animation: fade-in var(--pd-motion-medium) linear;
}
.label.gone {
  opacity: 0.45;
  animation: fade-out var(--pd-motion-medium) linear 2.1s forwards;
}
.state {
  font-size: 10px;
  line-height: 14px;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  padding: 0 3px;
  background: var(--pd-color-bg);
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
.you-label .name {
  font-size: 12px;
}
.to {
  margin-top: 2px;
  padding: 0 4px;
  font-size: 10px;
  line-height: 15px;
  font-weight: 700;
  white-space: nowrap;
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 1px var(--pd-color-border-strong);
}
.to.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  box-shadow: none;
}

.relay {
  translate: -50% -100%;
  margin-top: -3px;
  padding: 0 4px;
  border: 0;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 15px;
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 1px var(--pd-color-border-strong);
  cursor: pointer;
}
.relay::before,
.chip::before {
  content: "";
  position: absolute;
  inset: -14px -10px;
}
.relay[aria-expanded="true"] {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.chip {
  translate: -50% 0;
  margin-top: 8px;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 20px;
  min-width: 20px;
  padding: 0 4px;
  border: 0;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
}
.chip.f-in,
.chip.f-waiting {
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  box-shadow: inset 0 0 0 1px var(--pd-color-border-strong);
}
.chip.f-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger, var(--pd-color-bg));
}
.relay:focus-visible,
.chip:focus-visible {
  outline: 2px solid var(--pd-color-border-strong);
  outline-offset: 2px;
}
.info {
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
}
.mini {
  position: relative;
  width: 160px;
  height: 96px;
}
.you-line {
  margin: 0;
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
.you-line b {
  color: var(--pd-color-text);
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 8px;
  padding-bottom: 8px;
}
.dense .alone :deep(.qr) {
  width: min(170px, 48vw);
}
.dense .mini {
  height: 72px;
}

@keyframes flash {
  0%,
  60% {
    background: var(--pd-color-surface-inverse);
    color: var(--pd-color-on-inverse);
  }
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
@media (prefers-reduced-motion: reduce) {
  .label.flash .name,
  .label.fresh {
    animation: none;
  }
}
</style>
