<template>
  <div class="metro" :class="{ dense, offline: !!room.banner, reduced }" :style="stageStyle">
    <!-- Empty room: one station, one line still to be built -->
    <Transition name="fade">
      <div v-if="alone" class="alone">
        <svg class="stub" viewBox="0 0 132 24" width="132" height="24" aria-hidden="true">
          <rect class="stub-you" x="2" y="2" width="20" height="20" />
          <line class="stub-line" x1="22" y1="12" x2="108" y2="12" />
          <rect class="stub-next" x="110" y="2" width="20" height="20" />
        </svg>
        <p class="you-sign">You're here as <b>{{ room.me.name }}</b></p>
        <PPairing :code="room.code" small />
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="!alone" class="net">
        <svg class="map" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
          <g v-for="l in lineViews" :key="l.id" class="line" :class="[`k-${l.kind}`, `t-${l.tone}`, { dim: l.dim, chosen: l.chosen, active: l.active, fresh: fresh[l.id] }]">
            <!-- Can't connect: the line stops short at a red bar -->
            <template v-if="l.kind === 'cant'">
              <polyline class="track" :points="l.stub" />
              <line class="buffer" :x1="l.bar.x1" :y1="l.bar.y1" :x2="l.bar.x2" :y2="l.bar.y2" />
            </template>
            <template v-else>
              <polyline class="track" :points="l.path" :pathLength="fresh[l.id] && (l.kind === 'direct' || l.kind === 'relayed') ? 1 : undefined" />
              <polyline v-if="l.active" class="core" :points="l.path" />
              <polyline v-for="(s, i) in l.segs" :key="i" class="lit" :class="{ on: s.on }" :points="s.points" />
              <rect v-for="(t, i) in l.ticks" :key="`t${i}`" class="stop" :class="{ on: t.on }"
                :x="-l.stop / 2" :y="-l.stop / 2" :width="l.stop" :height="l.stop"
                :transform="`translate(${t.x} ${t.y}) rotate(${t.angle})`" />
            </template>
          </g>
          <!-- Arrival: the hub's frame steps out once -->
          <rect v-if="pulse" :key="pulse" class="pulse" :x="hubBox.x" :y="hubBox.y" :width="hubBox.w" :height="hubBox.h" />
        </svg>

        <!-- Relay interchanges: tappable -->
        <button v-for="r in relays" :key="`r-${r.id}`" type="button" class="relay" :class="{ dim: r.dim }" :style="at(r.x, r.y)"
          :aria-expanded="relayInfo === r.id" :aria-label="`${r.name} goes through a relay. What does that mean?`"
          @click.stop="relayInfo = relayInfo === r.id ? null : r.id">
          <span class="relay-mark"><PIcon name="lock" :size="dense ? 9 : 10" /></span>
          <span v-if="!dense" class="relay-word">RELAY</span>
        </button>

        <!-- Trains: one per paste on the move, hopping stop to stop -->
        <div v-for="f in trains" :key="f.key" class="train" :class="[`dir-${f.dir}`, `st-${f.state}`]" :style="at(f.x, f.y)"
          aria-hidden="true" @click.stop="f.pasteId && $emit('focus', f.pasteId)">
          <span class="car" :style="{ transform: `rotate(${f.angle}deg)` }"></span>
          <span class="cargo"><PIcon :name="f.icon" :size="dense ? 11 : 13" /></span>
          <span v-if="f.count > 1" class="count">×{{ f.count }}</span>
        </div>

        <!-- The real controls: a radio group over the map -->
        <div class="seats" role="radiogroup" aria-label="Send to">
          <button type="button" role="radio" class="hub" :class="{ on: everyone }" :aria-checked="everyone"
            :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`"
            :style="hubStyle" @click="pick('everyone')">
            <span class="hub-you">YOU</span>
            <span class="hub-to">{{ everyone ? "EVERYONE" : `→ ${short(recipientName, hubChars)}` }}</span>
          </button>

          <button v-for="s in stations" :key="s.id" type="button" role="radio" class="station"
            :class="[`k-${s.kind}`, { on: s.chosen, dim: s.dim, up: s.labelUp, fresh: fresh[s.id], flash: flash[s.id] }]"
            :aria-checked="s.chosen" :aria-label="s.aria" :aria-hidden="s.kind === 'gone'" :tabindex="s.kind === 'gone' ? -1 : undefined"
            :style="stationStyle(s)" @click="s.kind !== 'gone' && pick(s.id)">
            <span class="mark"><PIcon :name="s.device.kind" :size="Math.round(node * 0.46)" /></span>
            <span class="label">
              <span class="name">{{ short(s.device.name, labelChars).toUpperCase() }}</span>
              <span v-if="s.word" class="word" :class="s.wordTone">{{ s.word }}</span>
            </span>
          </button>
        </div>

        <div v-if="relayOpen" class="relay-info" role="dialog" aria-label="Relay" :style="popoverStyle(relayOpen)" @click.stop>
          <p>No direct route on this network; a relay passes it on, still end-to-end encrypted.</p>
          <button type="button" class="ok" @click="relayInfo = null">OK</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import PPairing from "../../../../parts/PPairing.vue";
import type { IconName } from "../../../../parts/icons";
import { deviceById, type DeliveryState, type Device, type ProtoPaste, type Room } from "../../../../mock";
import { kindIcon } from "../../OrbitStage.vue";
import { pathLength, type Point } from "../../geometry";
import { at as pointOn, layoutMetro, polyline, relayStop, slice, stops, STOPS, type Line, type MetroLayout } from "./metroGeometry";

type Kind = "direct" | "relayed" | "connecting" | "cant" | "gone";
type Tone = "idle" | "accent" | "danger" | "done";
type TrainState = "waiting" | "moving" | "parked" | "sent" | "landing" | "failed";

interface Outgoing {
  paste: ProtoPaste;
  state: DeliveryState | "landing";
  progress: number;
  count: number;
}

interface Member {
  device: Device;
  gone: boolean;
}

interface Ghost {
  key: string;
  device: Device;
  index: number;
}

interface LineView {
  id: string;
  kind: Kind;
  tone: Tone;
  path: string;
  stub: string;
  bar: { x1: number; y1: number; x2: number; y2: number };
  segs: Array<{ points: string; on: boolean }>;
  ticks: Array<Point & { angle: number; on: boolean }>;
  /** Stop size: smaller on short lines so the stops never touch. */
  stop: number;
  active: boolean;
  dim: boolean;
  chosen: boolean;
}

interface StationView extends Point {
  id: string;
  device: Device;
  kind: Kind;
  labelUp: boolean;
  word: string;
  wordTone: string;
  chosen: boolean;
  dim: boolean;
  aria: string;
}

interface Train extends Point {
  key: string;
  pasteId: string | null;
  dir: "out" | "in";
  state: TrainState;
  angle: number;
  icon: IconName;
  count: number;
}

/** An incoming paste that arrived whole: it still runs the line, one stop at a time. */
interface Zip {
  key: string;
  deviceId: string;
  icon: IconName;
  stop: number;
}

const ACTIVE: DeliveryState[] = ["waiting", "sending", "sent", "failed"];
/** At most this many trains run at once; the rest wait at the hub and only their line lights. */
const MAX_MOVING = 4;

/** Keeps a train's body readable: never upside down. */
const upright = (angle: number) => ((((angle + 90) % 180) + 180) % 180) - 90;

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
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    ghosts: [] as Ghost[],
    zips: [] as Zip[],
    pulse: 0,
    relayInfo: null as string | null,
    reduced: false,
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
    many(): boolean {
      return this.room.devices.length >= 5;
    },
    node(): number {
      if (!this.dense) return 40;
      return this.many ? 30 : 34;
    },
    stopSize(): number {
      return this.dense ? 7 : 9;
    },
    hub(): { w: number; h: number } {
      return this.dense ? { w: 92, h: 46 } : { w: 124, h: 60 };
    },
    hubChars(): number {
      return this.dense ? 8 : 11;
    },
    labelWidth(): number {
      if (!this.dense) return 132;
      return this.many ? 86 : 104;
    },
    labelChars(): number {
      return Math.floor(this.labelWidth / 7.6);
    },
    members(): Member[] {
      const list: Member[] = this.room.devices.map((device) => ({ device, gone: false }));
      for (const g of [...this.ghosts].sort((x, y) => x.index - y.index)) {
        if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
      }
      return list;
    },
    layout(): MetroLayout {
      return layoutMetro(this.members.map((m) => m.device.id), this.width, this.height, {
        hubW: this.hub.w,
        hubH: this.hub.h,
        node: this.node,
        labelW: this.labelWidth,
        labelH: this.dense ? 30 : 36,
        pad: this.dense ? 8 : 20,
      });
    },
    hubBox(): { x: number; y: number; w: number; h: number } {
      return { x: this.layout.cx - this.hub.w / 2, y: this.layout.cy - this.hub.h / 2, w: this.hub.w, h: this.hub.h };
    },
    outgoing(): Record<string, Outgoing> {
      const out: Record<string, Outgoing> = {};
      const mine = this.room.pastes.filter((p) => p.from === "me" && p.delivery);
      for (let i = mine.length - 1; i >= 0; i--) {
        const paste = mine[i]!;
        for (const [deviceId, d] of Object.entries(paste.delivery ?? {})) {
          const landingNow = this.landing[`${paste.id}:${deviceId}`] !== undefined;
          if (!ACTIVE.includes(d.state) && !landingNow) continue;
          const prev = out[deviceId];
          if (prev) prev.count++;
          else out[deviceId] = { paste, state: landingNow && d.state === "arrived" ? "landing" : d.state, progress: d.progress, count: 1 };
        }
      }
      return out;
    },
    incoming(): Record<string, ProtoPaste> {
      const inc: Record<string, ProtoPaste> = {};
      for (const p of this.room.pastes) if (p.from !== "me" && p.arriving !== undefined) inc[p.from] = p;
      return inc;
    },
    lineById(): Record<string, Line> {
      return Object.fromEntries(this.layout.lines.map((l) => [l.id, l]));
    },
    lineViews(): LineView[] {
      return this.layout.lines.flatMap((line): LineView[] => {
        const member = this.members.find((m) => m.device.id === line.id);
        if (!member) return [];
        const device = member.device;
        const kind = this.kindOf(member);
        const out = this.outgoing[device.id];
        const inc = this.incoming[device.id];
        let lit = 0;
        let dir: "out" | "in" = "out";
        let tone: Tone = "idle";
        if (kind === "direct" || kind === "relayed" || kind === "gone") {
          if (out) {
            lit = out.state === "sent" || out.state === "landing" ? STOPS : Math.floor(out.progress * STOPS);
            tone = out.state === "failed" ? "danger" : out.state === "landing" ? "done" : "accent";
          } else if (inc) {
            lit = Math.floor((inc.arriving ?? 0) * STOPS);
            dir = "in";
            tone = "accent";
          }
        }
        const isLit = (i: number) => (dir === "out" ? i < lit : i >= STOPS - lit);
        const segs = Array.from({ length: STOPS }, (_, i) => ({ points: polyline(slice(line.pts, i / STOPS, (i + 1) / STOPS)), on: isLit(i) }));
        const relayAt = kind === "relayed" ? relayStop(line.pts) : -1;
        const ticks = kind === "connecting" ? [] : stops(line.pts).flatMap((s, i) => (i + 1 === relayAt ? [] : [{ ...s, on: dir === "out" ? i + 1 <= lit : i + 1 >= STOPS - lit }]));
        // Can't connect: the track gives up halfway, at a red buffer.
        const end = pointOn(line.pts, 0.45);
        const a = (end.angle * Math.PI) / 180;
        const half = this.dense ? 8 : 11;
        const bar = { x1: end.x - Math.sin(a) * half, y1: end.y + Math.cos(a) * half, x2: end.x + Math.sin(a) * half, y2: end.y - Math.cos(a) * half };
        const chosen = this.room.recipient === device.id;
        return [{
          id: device.id, kind, tone, path: polyline(line.pts), stub: polyline(slice(line.pts, 0, 0.45)), bar, segs, ticks,
          stop: Math.max(4, Math.min(this.stopSize, Math.round((pathLength(line.pts) / STOPS) * 0.5))),
          active: tone !== "idle" && kind !== "connecting" && kind !== "cant",
          chosen, dim: kind !== "gone" && !this.everyone && !chosen && tone === "idle",
        }];
      });
    },
    relays(): Array<Point & { id: string; name: string; dim: boolean }> {
      return this.lineViews.flatMap((l) => {
        const line = this.lineById[l.id];
        const device = this.members.find((m) => m.device.id === l.id)?.device;
        if (l.kind !== "relayed" || !line || !device) return [];
        const p = pointOn(line.pts, relayStop(line.pts) / STOPS);
        return [{ id: l.id, name: device.name, x: p.x, y: p.y, dim: l.dim }];
      });
    },
    relayOpen(): Point | null {
      return this.relays.find((r) => r.id === this.relayInfo) ?? null;
    },
    stations(): StationView[] {
      return this.layout.lines.flatMap((line): StationView[] => {
        const member = this.members.find((m) => m.device.id === line.id);
        if (!member) return [];
        const device = member.device;
        const kind = this.kindOf(member);
        const out = this.outgoing[device.id];
        const inc = this.incoming[device.id];
        let word = "";
        let wordTone = "";
        if (kind === "gone") [word, wordTone] = out?.state === "failed" ? ["LEFT EARLY", "warn"] : ["LEFT", ""];
        else if (kind === "connecting") word = "CONNECTING";
        else if (kind === "cant") [word, wordTone] = ["CAN'T CONNECT", "warn"];
        else if (out?.state === "failed") [word, wordTone] = ["FAILED", "warn"];
        else if (out?.state === "landing") [word, wordTone] = ["ARRIVED", "ok"];
        else if (out?.state === "waiting") word = "WAITING";
        else if (out?.state === "sent") [word, wordTone] = ["SENT", "busy"];
        else if (out?.state === "sending") [word, wordTone] = [`SENDING ${Math.round(out.progress * 100)}%`, "busy"];
        else if (inc) [word, wordTone] = [`RECEIVING ${Math.round((inc.arriving ?? 0) * 100)}%`, "busy"];
        else if (kind === "relayed" && !(this.dense && this.many)) word = "RELAYED";
        const chosen = this.room.recipient === device.id;
        const kindWord = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "desktop computer" }[device.kind];
        const linkWord = { connecting: "connecting", direct: "direct", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" }[device.link];
        const doing = word && kind !== "connecting" && kind !== "cant" ? `, ${word.toLowerCase()}` : "";
        return [{
          id: device.id, device, kind, x: line.station.x, y: line.station.y, labelUp: line.labelUp, word, wordTone,
          chosen, dim: kind !== "gone" && !this.everyone && !chosen, aria: `${device.name}, ${kindWord}, ${linkWord}${doing}`,
        }];
      });
    },
    trains(): Train[] {
      const list: Train[] = [];
      let moving = 0;
      for (const l of this.lineViews) {
        const line = this.lineById[l.id];
        if (!line || l.kind === "connecting" || l.kind === "cant") continue;
        const out = this.outgoing[l.id];
        if (out) {
          const icon: IconName = out.state === "failed" ? "alert" : out.state === "sent" ? "check" : kindIcon(out.paste.kind);
          let stop = Math.floor(out.progress * STOPS);
          let state: TrainState = "moving";
          if (out.state === "waiting") [stop, state] = [0, "waiting"];
          else if (out.state === "sent") [stop, state] = [STOPS, "sent"];
          else if (out.state === "landing") [stop, state] = [STOPS, "landing"];
          else if (out.state === "failed") state = "failed";
          else if (++moving > MAX_MOVING) [stop, state] = [0, "parked"];
          const p = state === "landing" ? { ...line.station, angle: pointOn(line.pts, 1).angle } : pointOn(line.pts, stop / STOPS);
          list.push({ key: `o-${out.paste.id}-${l.id}`, pasteId: out.paste.id, dir: "out", state, x: p.x, y: p.y, angle: upright(p.angle), icon, count: out.count });
        }
        const inc = this.incoming[l.id];
        if (inc) {
          const p = pointOn(line.pts, 1 - Math.floor((inc.arriving ?? 0) * STOPS) / STOPS);
          list.push({ key: `i-${inc.id}`, pasteId: inc.id, dir: "in", state: "moving", x: p.x, y: p.y, angle: upright(p.angle), icon: kindIcon(inc.kind), count: 1 });
        }
      }
      for (const z of this.zips) {
        const line = this.lineById[z.deviceId];
        if (!line) continue;
        const p = pointOn(line.pts, 1 - z.stop / STOPS);
        list.push({ key: z.key, pasteId: null, dir: "in", state: "moving", x: p.x, y: p.y, angle: upright(p.angle), icon: z.icon, count: 1 });
      }
      return list;
    },
    deliveryStates(): Record<string, DeliveryState> {
      const states: Record<string, DeliveryState> = {};
      for (const p of this.room.pastes) {
        if (p.from !== "me") continue;
        for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
      }
      return states;
    },
    arrivingIds(): string[] {
      return this.room.pastes.filter((p) => p.arriving !== undefined).map((p) => p.id);
    },
    devicesSnapshot(): Device[] {
      return this.room.devices.map((d) => ({ ...d }));
    },
    hubStyle(): Record<string, string> {
      return { width: `${this.hub.w}px`, height: `${this.hub.h}px`, transform: `translate(${this.hubBox.x}px, ${this.hubBox.y}px)` };
    },
    stageStyle(): Record<string, string> {
      return {
        width: `${this.width}px`,
        height: `${this.height}px`,
        "--node": `${this.node}px`,
        "--label-w": `${this.labelWidth}px`,
        "--rail": `${this.dense ? 4 : 5}px`,
      };
    },
  },
  watch: {
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const [key, state] of Object.entries(now)) {
        if (state === "arrived" && before[key] && before[key] !== "arrived") {
          this.landing[key] = Date.now();
          this.after(this.reduced ? 900 : 1100, () => delete this.landing[key]);
        }
      }
    },
    arrivingIds(now: string[], before: string[]) {
      if (before.some((id) => !now.includes(id))) this.pulse++;
    },
    "room.pastes.length"(now: number, before: number) {
      for (const p of this.room.pastes.slice(before, now)) {
        if (p.from === "me") continue;
        this.blink(p.from);
        if (p.arriving === undefined && !this.reduced) this.zip(p);
        else if (p.arriving === undefined) this.pulse++;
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
    kindOf(member: Member): Kind {
      if (member.gone) return "gone";
      const link = member.device.link;
      return link === "cant-connect" ? "cant" : link;
    },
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
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
    },
    blink(deviceId: string) {
      this.flash[deviceId] = false;
      this.$nextTick(() => {
        this.flash[deviceId] = true;
        this.after(700, () => (this.flash[deviceId] = false));
      });
    },
    /** A paste that arrived whole still rides in, one stop every 70 ms. */
    zip(p: ProtoPaste) {
      const z: Zip = { key: `z-${p.id}`, deviceId: p.from, icon: kindIcon(p.kind), stop: 0 };
      this.zips.push(z);
      const hop = () => {
        const live = this.zips.find((x) => x.key === z.key);
        if (!live) return;
        if (live.stop >= STOPS) {
          this.zips = this.zips.filter((x) => x.key !== z.key);
          this.pulse++;
          return;
        }
        live.stop++;
        this.after(70, hop);
      };
      this.after(70, hop);
    },
    short(name: string, max: number): string {
      return name.length > max ? `${name.slice(0, max - 1)}…` : name;
    },
    at(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
    stationStyle(s: StationView): Record<string, string> {
      const w = this.labelWidth;
      const y = s.labelUp ? s.y + this.node / 2 : s.y - this.node / 2;
      return { transform: `translate(${s.x - w / 2}px, ${y}px)${s.labelUp ? " translateY(-100%)" : ""}` };
    },
    popoverStyle(p: Point): Record<string, string> {
      const w = Math.min(248, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + 20 : p.y - 20}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.metro {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-text);
  --line: var(--pd-color-border-strong, var(--pd-color-text-secondary));
  /* Inverse video. Text-on-bg rather than surface-inverse so it also holds on screens that only set the base colours (the projector). */
  --lit: var(--pd-color-text);
  --on-lit: var(--pd-color-bg);
  --hop: 220ms;
}
.net,
.alone {
  position: absolute;
  inset: 0;
}
.net > * {
  position: absolute;
  left: 0;
  top: 0;
}
button {
  font: inherit;
  color: inherit;
}
.offline .net {
  opacity: 0.45;
  transition: opacity var(--pd-motion-short);
}

/* ---------- Lines ---------- */
.map {
  overflow: visible;
}
.line {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.line.dim {
  opacity: 0.3;
}
.track,
.core,
.lit {
  fill: none;
  stroke-linejoin: miter;
  stroke-linecap: butt;
}
.track {
  stroke: var(--line);
  stroke-width: var(--rail);
}
.line.chosen .track {
  stroke: var(--ink);
  stroke-width: calc(var(--rail) + 2px);
}
/* While something rides a line, the track turns hollow and fills stop by stop. */
.line.active .track {
  stroke: var(--ink);
  stroke-width: calc(var(--rail) + 4px);
}
.core {
  stroke: var(--pd-color-bg);
  stroke-width: calc(var(--rail) - 1px);
}
.lit {
  stroke: transparent;
  stroke-width: calc(var(--rail) + 4px);
  transition: stroke 120ms linear;
}
.lit.on {
  stroke: var(--lit);
}
.t-danger .lit.on {
  stroke: var(--pd-color-danger);
}
.t-done .lit.on {
  stroke: var(--pd-color-success);
}
.stop {
  fill: var(--pd-color-bg);
  stroke: var(--line);
  stroke-width: 1.75;
  transition: fill 120ms linear;
}
.stop.on {
  fill: var(--lit);
  stroke: var(--lit);
}
.t-danger .stop.on {
  fill: var(--pd-color-danger);
  stroke: var(--pd-color-danger);
}
.t-done .stop.on {
  fill: var(--pd-color-success);
  stroke: var(--pd-color-success);
}
.k-connecting .track {
  stroke-dasharray: 6 5;
  stroke-width: calc(var(--rail) - 1px);
}
.k-gone .track,
.k-gone .stop {
  stroke-dasharray: 2 4;
  opacity: 0.5;
}
.k-gone {
  animation: fade-out var(--pd-motion-medium) var(--pd-motion-ease-exit) 2.1s forwards;
}
.k-cant .track {
  stroke: var(--pd-color-text-secondary);
}
.buffer {
  stroke: var(--pd-color-danger);
  stroke-width: calc(var(--rail) + 1px);
}
/* A new line is laid from the hub out, once. */
.line.fresh.k-direct .track,
.line.fresh.k-relayed .track {
  stroke-dasharray: 1 1;
  animation: lay var(--pd-motion-long) var(--pd-motion-ease-enter);
}
.pulse {
  fill: none;
  stroke: var(--lit);
  stroke-width: 2;
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
  animation: pulse var(--pd-motion-long) var(--pd-motion-ease-exit);
}

/* ---------- Relay interchange ---------- */
.relay {
  display: flex;
  align-items: center;
  gap: 5px;
  border: 0;
  background: none;
  padding: 0;
  margin: -11px 0 0 -11px;
  cursor: pointer;
  z-index: 2;
  transition: opacity var(--pd-motion-short);
}
.relay::before {
  content: "";
  position: absolute;
  inset: -11px;
}
.relay.dim {
  opacity: 0.4;
}
.relay-mark {
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  background: var(--pd-color-bg);
  color: var(--ink);
  box-shadow: inset 0 0 0 2.5px var(--ink);
}
.dense .relay-mark {
  width: 20px;
  height: 20px;
}
.relay[aria-expanded="true"] .relay-mark {
  background: var(--lit);
  color: var(--on-lit);
}
.relay-word {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  padding: 1px 3px;
  background: var(--pd-color-bg);
}
.relay:focus-visible {
  outline: none;
}
.relay:focus-visible .relay-mark {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: 2px;
}
.relay-info {
  z-index: 6;
  padding: 10px 12px;
  background: var(--pd-color-surface-overlay);
  border: 2px solid var(--pd-color-border-strong);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  animation: fade-in var(--pd-motion-short) var(--pd-motion-ease-enter);
}
.relay-info p {
  margin: 0 0 6px;
}
.ok {
  border: 1.5px solid var(--ink);
  background: none;
  padding: 2px 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  cursor: pointer;
}

/* ---------- Trains ---------- */
.train {
  z-index: 3;
  width: 0;
  height: 0;
  cursor: pointer;
  /* Hops from stop to stop: the position only ever changes a whole stop at a time. */
  transition: transform var(--hop) var(--pd-motion-ease-standard), opacity var(--pd-motion-short);
}
.car {
  position: absolute;
  width: 36px;
  height: 20px;
  left: -18px;
  top: -10px;
  background: var(--lit);
  box-shadow: 0 0 0 2px var(--pd-color-bg);
}
.dense .car {
  width: 26px;
  height: 15px;
  left: -13px;
  top: -7.5px;
}
.cargo {
  position: absolute;
  left: -8px;
  top: -8px;
  width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  color: var(--on-lit);
}
/* Incoming rides hollow, so direction is a shape, not a colour. */
.dir-in .car,
.st-waiting .car,
.st-parked .car,
.st-sent .car {
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 2px var(--lit), 0 0 0 2px var(--pd-color-bg);
}
.dir-in .cargo,
.st-waiting .cargo,
.st-parked .cargo,
.st-sent .cargo {
  color: var(--lit);
}
.st-waiting .car,
.st-parked .car {
  box-shadow: inset 0 0 0 2px var(--pd-color-text-secondary), 0 0 0 2px var(--pd-color-bg);
}
.st-waiting .cargo,
.st-parked .cargo {
  color: var(--pd-color-text-secondary);
}
.st-failed .car {
  background: var(--pd-color-danger);
}
.st-failed .cargo {
  color: var(--pd-color-on-danger);
}
.st-landing .car,
.st-landing .cargo {
  opacity: 0;
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-exit);
}
.count {
  position: absolute;
  left: 10px;
  top: -24px;
  padding: 0 4px;
  font-size: 10px;
  font-weight: 800;
  line-height: 15px;
  background: var(--lit);
  color: var(--on-lit);
}

/* ---------- Stations ---------- */
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.hub,
.station {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: auto;
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-standard), opacity var(--pd-motion-short);
}
.hub:focus-visible,
.station:focus-visible {
  outline: none;
}
.hub:focus-visible,
.station:focus-visible .mark {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: 3px;
}

/* The hub: you, and the "everyone" choice. A squared interchange. */
.hub {
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 4px var(--ink);
}
.hub-you {
  font-weight: 800;
  letter-spacing: 0.2em;
  font-size: 15px;
  line-height: 1;
  padding-left: 0.2em;
}
.dense .hub-you {
  font-size: 13px;
}
.hub-to {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  white-space: nowrap;
  color: var(--pd-color-text-secondary);
}
/* Everyone chosen: inverse video, with a second frame like an interchange. */
.hub.on {
  background: var(--lit);
  color: var(--on-lit);
  box-shadow: 0 0 0 3px var(--pd-color-bg), 0 0 0 5px var(--lit);
}
.hub.on .hub-to {
  color: var(--on-lit);
}

.station {
  width: var(--label-w);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.station.up {
  flex-direction: column-reverse;
}
.mark {
  width: var(--node);
  height: var(--node);
  flex: none;
  display: grid;
  place-items: center;
  background: var(--pd-color-bg);
  color: var(--ink);
  box-shadow: inset 0 0 0 3px var(--ink);
  transition: background-color var(--pd-motion-short), color var(--pd-motion-short);
}
.station:hover .mark {
  box-shadow: inset 0 0 0 4px var(--ink);
}
.station.on .mark {
  background: var(--lit);
  color: var(--on-lit);
}
.station.dim {
  opacity: 0.5;
}
.k-connecting .mark,
.k-gone .mark {
  box-shadow: none;
  outline: 2px dashed var(--pd-color-text-secondary);
  outline-offset: -2px;
  color: var(--pd-color-text-secondary);
}
.k-cant .mark {
  box-shadow: inset 0 0 0 2px var(--pd-color-text-secondary);
  color: var(--pd-color-text-secondary);
}
.label {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 100%;
  min-height: 30px;
  justify-content: flex-start;
}
.station.up .label {
  justify-content: flex-end;
}
.name {
  max-width: 100%;
  font-size: 11px;
  line-height: 15px;
  font-weight: 800;
  letter-spacing: 0.08em;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.station.on .name {
  background: var(--lit);
  color: var(--on-lit);
}
.word {
  font-size: 10px;
  line-height: 14px;
  font-weight: 600;
  letter-spacing: 0.06em;
  white-space: nowrap;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.word.busy {
  color: var(--ink);
  font-weight: 800;
}
.word.ok {
  color: var(--pd-color-success);
  font-weight: 800;
}
.word.warn {
  color: var(--pd-color-danger);
  font-weight: 800;
}
.station.fresh .mark {
  animation: fade-in var(--pd-motion-medium) var(--pd-motion-ease-enter) 200ms backwards;
}
.station.fresh .label {
  animation: fade-in var(--pd-motion-short) var(--pd-motion-ease-enter) 400ms backwards;
}
.station.flash .mark {
  animation: invert var(--pd-motion-medium) steps(1, end);
}
.station.k-gone {
  cursor: default;
  animation: fade-out var(--pd-motion-medium) var(--pd-motion-ease-exit) 2.1s forwards;
}

/* ---------- Empty room ---------- */
.alone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  overflow: hidden;
}
.stub-you {
  fill: var(--ink);
}
.stub-line {
  stroke: var(--ink);
  stroke-width: 4;
  stroke-dasharray: 7 5;
}
.stub-next {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-text-secondary);
  stroke-width: 2;
  stroke-dasharray: 4 3;
}
.you-sign {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.you-sign b {
  color: var(--ink);
  font-weight: 800;
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 4px;
  padding-bottom: 4px;
}
.dense .alone :deep(.qr) {
  width: min(180px, 50vw);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@keyframes lay {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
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
@keyframes invert {
  0% {
    background: var(--lit);
    color: var(--on-lit);
  }
}
@keyframes pulse {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.35);
  }
}

/* Reduced motion: trains don't travel and lines aren't laid; states just change. */
@media (prefers-reduced-motion: reduce) {
  .train,
  .hub,
  .station {
    transition: opacity 150ms linear;
  }
  .line.fresh .track,
  .station.fresh .mark,
  .station.fresh .label {
    animation: none;
  }
  .pulse {
    animation: fade-out 300ms linear;
    transform: none;
  }
}
</style>
