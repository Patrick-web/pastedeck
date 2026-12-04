<template>
  <div class="stage" :class="{ dense, offline: !!room.banner, reduced }" :style="stageStyle">
    <!-- Empty room: the invitation sits where the orbit will be -->
    <Transition name="pair">
      <div v-if="alone" class="alone">
        <span class="empty-orbit" aria-hidden="true" :style="{ width: `${emptyRing}px`, height: `${emptyRing}px` }"></span>
        <span class="ripple" aria-hidden="true"></span>
        <span class="ripple late" aria-hidden="true"></span>
        <p class="you-chip"><PAvatar :device="room.me" :size="28" /> You're here as <b>{{ room.me.name }}</b></p>
        <PPairing :code="room.code" small />
      </div>
    </Transition>

    <Transition name="sky">
      <div v-if="!alone" class="sky">
        <!-- Static drawing: glow and orbit guides (no motion of their own) -->
        <div class="glow" aria-hidden="true" :style="at(orbit.cx, orbit.cy)"></div>
        <div class="guide" aria-hidden="true" :style="ellipse(orbit.rx, orbit.ry)"></div>
        <div v-if="orbit.inner" class="guide inner" aria-hidden="true" :style="ellipse(orbit.inner.rx, orbit.inner.ry)"></div>

        <!-- Spokes: one per connected device. Built from rotated bars so they move with transforms only -->
        <div v-for="l in links" :key="l.id" class="link" :class="[`link-${l.kind}`, { dim: l.dim, chosen: l.chosen }]" aria-hidden="true">
          <div v-for="(s, i) in l.segs" :key="i" class="seg" :style="segStyle(s)">
            <span class="seg-fill" :class="[`fill-${l.fillDir}`, `tone-${l.fillTone}`]" :style="{ transform: `scaleX(${l.fills[i] ?? 0})` }"></span>
          </div>
        </div>

        <!-- Relay points: tappable, they explain themselves -->
        <button v-for="l in relayed" :key="`r-${l.id}`" type="button" class="relay" :class="{ dim: l.dim, labelled: !dense }"
          :style="at(l.relay.x, l.relay.y)" :aria-expanded="relayInfo === l.id" :aria-label="`${l.device.name} is relayed. What does that mean?`"
          @click.stop="relayInfo = relayInfo === l.id ? null : l.id">
          <span class="diamond"><PIcon name="lock" :size="9" /></span>
          <span class="relay-word">Relayed</span>
        </button>

        <!-- Things in flight -->
        <div v-for="f in flights" :key="f.key" class="flight" :class="[`dir-${f.dir}`, `st-${f.state}`, { spring: f.spring }]"
          :style="at(f.x, f.y)" aria-hidden="true" @click.stop="f.pasteId && $emit('focus', f.pasteId)">
          <span class="tail" :style="{ transform: `rotate(${f.dir === 'in' ? f.angle + 180 : f.angle}deg)` }"></span>
          <span class="head"><PIcon :name="f.icon" :size="dense ? 11 : 13" /></span>
          <span v-if="f.count > 1" class="count">{{ f.count }}</span>
        </div>

        <!-- The real controls: a radio group over the drawing -->
        <div class="seats" role="radiogroup" aria-label="Send to">
          <button type="button" role="radio" class="centre" :class="{ on: everyone }" :aria-checked="everyone"
            :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`"
            :style="centreStyle" @click="pick('everyone')">
            <span class="centre-face">
              <PAvatar :device="room.me" :size="centreSize" />
              <span v-if="pulse" :key="pulse" class="pulse" aria-hidden="true"></span>
            </span>
            <span class="centre-name">You</span>
            <span class="to-pill" :class="{ on: everyone }">
              <PIcon :name="everyone ? 'users' : 'send'" :size="11" />{{ everyone ? "Everyone" : short(recipientName) }}
            </span>
          </button>

          <button v-for="s in seatViews" :key="s.id" type="button" role="radio" class="seat"
            :class="{ on: s.chosen, dim: s.dim, gone: s.gone, fresh: fresh[s.id], flash: flash[s.id], waiting: s.device.link === 'connecting' }"
            :aria-checked="s.chosen" :aria-label="s.aria" :aria-hidden="s.gone" :tabindex="s.gone ? -1 : undefined"
            :style="seatBox(s.x, s.y)" @click="!s.gone && pick(s.id)">
            <span class="seat-face">
              <PAvatar :device="s.device" :size="node" :ring="s.ring" :progress="s.progress" :selected="s.chosen" show-kind />
            </span>
            <span class="seat-label" :class="{ up: labelUp(s.angle) }">
              <span class="seat-name">{{ short(s.device.name) }}</span>
              <span v-if="s.word" class="seat-state" :class="s.wordTone">{{ s.word }}</span>
            </span>
          </button>
        </div>

        <!-- Relay explanation, said once, in plain words -->
        <div v-if="relayLink" class="relay-info" role="dialog" aria-label="Relayed connection" :style="popoverStyle(relayLink.relay)" @click.stop>
          <p><b>{{ relayLink.device.name }} is relayed.</b> A direct connection wasn't possible on this network, so pastes pass through a relay. Still private: they're encrypted end to end and the relay can't read them.</p>
          <button type="button" class="link-btn" @click="relayInfo = null">Got it</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PAvatar, { type Ring } from "../../parts/PAvatar.vue";
import PIcon from "../../parts/PIcon.vue";
import PPairing from "../../parts/PPairing.vue";
import type { IconName } from "../../parts/icons";
import { deviceById, type DeliveryState, type Device, type PasteKind, type ProtoPaste, type Room } from "../../mock";
import { layoutOrbit, pointAt, segmentFills, segments, spokePath, springEasing, type Orbit, type Point, type Segment } from "./geometry";

type FlightState = "waiting" | "moving" | "parked" | "sent" | "landing" | "failed";

interface Flight extends Point {
  key: string;
  pasteId: string | null;
  dir: "out" | "in";
  state: FlightState;
  angle: number;
  icon: IconName;
  count: number;
  spring: boolean;
}

interface LinkView {
  id: string;
  device: Device;
  kind: "direct" | "relayed";
  pts: Point[];
  segs: Segment[];
  relay: Point | null;
  fills: number[];
  fillDir: "out" | "in";
  fillTone: "accent" | "danger" | "done" | "idle";
  dim: boolean;
  chosen: boolean;
}

interface Outgoing {
  paste: ProtoPaste;
  state: DeliveryState | "landing";
  progress: number;
  count: number;
}

/** A device that just left keeps its seat for a moment, showing what was lost (M2). */
interface Ghost {
  key: string;
  device: Device;
  index: number;
}

interface Member {
  device: Device;
  gone: boolean;
}

interface Zip {
  key: string;
  deviceId: string;
  icon: IconName;
  t: number;
}

const ACTIVE: DeliveryState[] = ["waiting", "sending", "sent", "failed"];
/** At most this many things travel at once; the rest wait at the start and only their line fills (15 §3.5). */
const MAX_MOVING = 4;

export function kindIcon(kind: PasteKind): IconName {
  return ({ text: "text", otp: "text", markdown: "text", link: "link", code: "code", image: "image", file: "file" } as const)[kind];
}

export default defineComponent({
  components: { PAvatar, PIcon, PPairing },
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
    spring: { easing: "ease-out", duration: 520 },
    reduced: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    alone(): boolean {
      return this.room.devices.length === 0 && this.ghosts.length === 0;
    },
    emptyRing(): number {
      return Math.round(Math.min(this.width, this.height) * 0.94);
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
      if (!this.dense) return 60;
      return this.room.devices.length >= 6 ? 42 : 48;
    },
    centreSize(): number {
      return this.dense ? 56 : 84;
    },
    labelWidth(): number {
      if (!this.dense) return 124;
      if (this.width >= 560) return 112;
      return this.many ? 80 : 96;
    },
    members(): Member[] {
      const list: Member[] = this.room.devices.map((device) => ({ device, gone: false }));
      for (const g of [...this.ghosts].sort((x, y) => x.index - y.index)) {
        if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
      }
      return list;
    },
    orbit(): Orbit {
      return layoutOrbit(this.members.map((m) => m.device.id), this.width, this.height, this.layoutOptions());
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
    links(): LinkView[] {
      const centre = { x: this.orbit.cx, y: this.orbit.cy };
      return this.orbit.seats.flatMap((seat): LinkView[] => {
        const member = this.members.find((m) => m.device.id === seat.id);
        const device = member?.device;
        if (!member || !device || device.link === "connecting" || device.link === "cant-connect") return [];
        const relayed = device.link === "relayed";
        const pts = spokePath(centre, seat, this.centreSize / 2 + 8, this.node / 2 + 6, relayed);
        const out = this.outgoing[device.id];
        const inc = this.incoming[device.id];
        let fills = pts.slice(1).map(() => 0);
        let fillDir: "out" | "in" = "out";
        let fillTone: LinkView["fillTone"] = out || inc ? "accent" : "idle";
        if (out) {
          const t = out.state === "sent" || out.state === "landing" ? 1 : out.progress;
          fills = segmentFills(pts, t);
          fillTone = out.state === "failed" ? "danger" : out.state === "landing" ? "done" : "accent";
        } else if (inc) {
          fillDir = "in";
          fills = segmentFills([...pts].reverse(), inc.arriving ?? 0).reverse();
        }
        const chosen = this.room.recipient === device.id;
        return [{
          id: device.id, device, kind: relayed ? "relayed" : "direct", pts, segs: segments(pts),
          relay: relayed ? pts[1] ?? null : null, fills, fillDir, fillTone,
          chosen, dim: !member.gone && !this.everyone && !chosen && !out && !inc,
        }];
      });
    },
    relayed(): Array<LinkView & { relay: Point }> {
      return this.links.filter((l): l is LinkView & { relay: Point } => l.relay !== null);
    },
    relayLink(): (LinkView & { relay: Point }) | null {
      return this.relayed.find((l) => l.id === this.relayInfo) ?? null;
    },
    seatViews() {
      return this.orbit.seats.flatMap((seat) => {
        const member = this.members.find((m) => m.device.id === seat.id);
        const device = member?.device;
        if (!member || !device) return [];
        const gone = member.gone;
        const out = this.outgoing[device.id];
        const inc = this.incoming[device.id];
        let ring: Ring;
        let progress = 0;
        let word: string;
        let wordTone = "";
        let busy = true;
        if (gone) [ring, word, wordTone] = out?.state === "failed" ? ["failed", "Left early", "warn"] : ["none", "Left", ""];
        else if (device.link === "connecting") [ring, word] = ["connecting", "Connecting…"];
        else if (device.link === "cant-connect") [ring, word, wordTone] = ["failed", "Can't reach", "warn"];
        else if (out?.state === "failed") [ring, word, wordTone] = ["failed", "Didn't arrive", "warn"];
        else if (out?.state === "landing") [ring, word, wordTone] = ["arrived", "Arrived", "ok"];
        else if (out?.state === "waiting") [ring, word] = ["connecting", "Waiting"];
        else if (out && (out.state === "sending" || out.state === "sent")) {
          ring = "progress";
          progress = out.state === "sent" ? 1 : out.progress;
          word = out.state === "sent" ? "Sent" : `Sending ${Math.round(out.progress * 100)}%`;
          wordTone = "accent";
        } else if (inc) {
          ring = "progress";
          progress = inc.arriving ?? 0;
          word = `Sending you ${Math.round(progress * 100)}%`;
          wordTone = "accent";
        } else {
          busy = false;
          ring = device.link === "relayed" ? "relayed" : "none";
          word = device.link === "relayed" ? "Relayed" : "Direct";
        }
        // Crowded phone orbits only say the state while something is happening.
        if (!busy && this.dense && this.many) word = "";
        const chosen = this.room.recipient === device.id;
        const kind = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "desktop computer" }[device.kind];
        const linkWord = { connecting: "connecting", direct: "direct", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" }[device.link];
        const doing = busy && word && device.link !== "connecting" ? `, ${word}` : "";
        return [{ ...seat, device, gone, ring, progress, word, wordTone, chosen, dim: !gone && !this.everyone && !chosen, aria: `${device.name}, ${kind}, ${linkWord}${doing}` }];
      });
    },
    flights(): Flight[] {
      const list: Flight[] = [];
      let moving = 0;
      for (const l of this.links) {
        const out = this.outgoing[l.id];
        if (out) {
          const icon: IconName = out.state === "failed" ? "alert" : out.state === "sent" ? "check" : kindIcon(out.paste.kind);
          let t = out.progress;
          let state: FlightState = "moving";
          if (out.state === "waiting") [t, state] = [0, "waiting"];
          else if (out.state === "sent") [t, state] = [1, "sent"];
          else if (out.state === "landing") [t, state] = [1, "landing"];
          else if (out.state === "failed") state = "failed";
          else if (++moving > MAX_MOVING) [t, state] = [0, "parked"];
          const seat = this.orbit.seats.find((s) => s.id === l.id);
          const p = state === "landing" && seat ? { ...seat, angle: pointAt(l.pts, 1).angle } : pointAt(l.pts, t);
          const small = (out.paste.files?.reduce((s, f) => s + f.size, 0) ?? 0) < 200_000;
          list.push({ key: `o-${out.paste.id}-${l.id}`, pasteId: out.paste.id, dir: "out", state, x: p.x, y: p.y, angle: p.angle, icon, count: out.count, spring: small });
        }
        const inc = this.incoming[l.id];
        if (inc) {
          const p = pointAt([...l.pts].reverse(), inc.arriving ?? 0);
          list.push({ key: `i-${inc.id}`, pasteId: inc.id, dir: "in", state: "moving", x: p.x, y: p.y, angle: p.angle - 180, icon: kindIcon(inc.kind), count: 1, spring: false });
        }
      }
      for (const z of this.zips) {
        const l = this.links.find((x) => x.id === z.deviceId);
        if (!l) continue;
        const p = pointAt([...l.pts].reverse(), z.t);
        list.push({ key: z.key, pasteId: null, dir: "in", state: "moving", x: p.x, y: p.y, angle: p.angle - 180, icon: z.icon, count: 1, spring: true });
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
    centreStyle(): Record<string, string> {
      const w = this.labelWidth;
      return { width: `${w}px`, transform: `translate(${this.orbit.cx - w / 2}px, ${this.orbit.cy - this.centreSize / 2}px)` };
    },
    stageStyle(): Record<string, string> {
      return {
        width: `${this.width}px`,
        height: `${this.height}px`,
        "--orbit-spring": this.spring.easing,
        "--orbit-spring-ms": `${this.spring.duration}ms`,
        "--seg-base": `${this.segBase}px`,
        "--node": `${this.node}px`,
        "--label-w": `${this.labelWidth}px`,
      };
    },
    segBase(): number {
      return Math.max(40, Math.round(Math.min(this.orbit.rx, this.orbit.ry) / 2));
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
    const css = getComputedStyle(this.$el as HTMLElement);
    const spring = springEasing(Number(css.getPropertyValue("--pd-motion-spring-stiffness")), Number(css.getPropertyValue("--pd-motion-spring-damping")));
    this.spring = spring;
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
    layoutOptions() {
      return { node: this.node, label: this.dense ? 32 : 40, labelWidth: this.labelWidth, centre: this.centreSize / 2 + 26, pad: this.dense ? 10 : 24 };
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
    zip(p: ProtoPaste) {
      const z: Zip = { key: `z-${p.id}`, deviceId: p.from, icon: kindIcon(p.kind), t: 0 };
      this.zips.push(z);
      // Two frames so the start position is painted before it moves.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const live = this.zips.find((x) => x.key === z.key);
        if (live) live.t = 1;
      }));
      this.after(this.spring.duration, () => {
        this.zips = this.zips.filter((x) => x.key !== z.key);
        this.pulse++;
      });
    },
    short(name: string): string {
      const max = Math.floor(this.labelWidth / 7.4);
      return name.length > max ? `${name.slice(0, max - 1)}…` : name;
    },
    at(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
    seatBox(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x - this.node / 2}px, ${y - this.node / 2}px)` };
    },
    labelUp(angle: number): boolean {
      return Math.sin((angle * Math.PI) / 180) < -0.55;
    },
    ellipse(rx: number, ry: number): Record<string, string> {
      return { width: `${rx * 2}px`, height: `${ry * 2}px`, transform: `translate(${this.orbit.cx - rx}px, ${this.orbit.cy - ry}px)` };
    },
    segStyle(s: Segment): Record<string, string> {
      return { transform: `translate(${s.x}px, ${s.y}px) rotate(${s.angle}deg) scaleX(${s.length / this.segBase})` };
    },
    popoverStyle(p: Point): Record<string, string> {
      const w = Math.min(260, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + 18 : p.y - 18}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.stage {
  position: relative;
  overflow: visible;
  font-family: var(--pd-font-ui);
  color: var(--pd-color-text);
  --line: color-mix(in oklab, var(--pd-color-text-secondary) 42%, transparent);
  --fast: 140ms;
}
.sky,
.alone {
  position: absolute;
  inset: 0;
}
.sky > * {
  position: absolute;
  left: 0;
  top: 0;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- Drawing ---------- */
.glow {
  width: 0;
  height: 0;
}
.glow::before {
  content: "";
  position: absolute;
  width: 360px;
  height: 360px;
  left: -180px;
  top: -180px;
  border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in oklab, var(--pd-color-accent) 22%, transparent), color-mix(in oklab, var(--pd-color-accent) 6%, transparent) 55%, transparent);
}
.dense .glow::before {
  transform: scale(0.72);
}
.guide {
  border-radius: 50%;
  border: 1px solid color-mix(in oklab, var(--pd-color-text-secondary) 18%, transparent);
  transition: transform var(--orbit-spring-ms) var(--orbit-spring);
}
.guide.inner {
  border-style: dashed;
  border-color: color-mix(in oklab, var(--pd-color-text-secondary) 13%, transparent);
}

/* Spokes */
.link {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
  /* A link opens: its spoke fades in where it will stay. */
  animation: fade-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.link.dim {
  opacity: 0.35;
}
.seg {
  position: absolute;
  left: 0;
  top: -1px;
  width: var(--seg-base);
  height: 2px;
  transform-origin: 0 50%;
  background: var(--line);
  transition: transform var(--orbit-spring-ms) var(--orbit-spring);
}
.link-relayed .seg {
  background: repeating-linear-gradient(90deg, var(--line) 0 5px, transparent 5px 9px);
}
.link.chosen .seg {
  background-color: color-mix(in oklab, var(--pd-color-accent) 45%, transparent);
}
.link-relayed.chosen .seg {
  background: repeating-linear-gradient(90deg, color-mix(in oklab, var(--pd-color-accent) 60%, transparent) 0 5px, transparent 5px 9px);
}
.seg-fill {
  position: absolute;
  inset: -1px 0;
  border-radius: 2px;
  transform-origin: 0 50%;
  background: var(--pd-color-accent);
  /* The fill tracks bytes, not design: fixed 100 ms linear (13 M8). */
  transition: transform 100ms linear, opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.seg-fill.fill-in {
  transform-origin: 100% 50%;
}
.seg-fill.tone-danger {
  background: var(--pd-color-danger);
  transition: none;
}
.seg-fill.tone-idle {
  opacity: 0;
  transition: none;
}
.seg-fill.tone-done {
  background: var(--pd-color-success);
  opacity: 0;
}

/* Relay points */
.relay {
  display: flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  margin: -11px 0 0 -11px;
  min-height: 22px;
  transition: transform var(--orbit-spring-ms) var(--orbit-spring), opacity var(--pd-motion-short);
}
.relay::before {
  /* A 44 px hit area around a small mark. */
  content: "";
  position: absolute;
  inset: -11px;
}
.relay.dim {
  opacity: 0.45;
}
.diamond {
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  color: var(--pd-color-text-secondary);
  position: relative;
}
.diamond::before {
  content: "";
  position: absolute;
  inset: 4px;
  transform: rotate(45deg);
  border-radius: 3px;
  background: var(--pd-color-surface-raised);
  border: 1.5px solid var(--pd-color-text-secondary);
}
.diamond :deep(svg) {
  position: relative;
}
.relay-word {
  display: none;
  font-size: 11px;
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  background: var(--pd-color-surface-raised);
  padding: 1px 6px;
  border-radius: 999px;
  box-shadow: 0 0 0 1px var(--pd-color-border);
  white-space: nowrap;
}
.relay.labelled .relay-word {
  display: inline;
}
.relay-info {
  z-index: 6;
  padding: 12px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 10px 30px color-mix(in oklab, var(--pd-color-text) 18%, transparent), 0 0 0 1px var(--pd-color-border);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  animation: pop-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.relay-info p {
  margin: 0 0 6px;
}
.link-btn {
  border: 0;
  background: none;
  color: var(--pd-color-accent-text);
  font-weight: 600;
  padding: 4px 0;
  cursor: pointer;
}

/* ---------- Flights ---------- */
.flight {
  z-index: 3;
  width: 0;
  height: 0;
  cursor: pointer;
  transition: transform var(--fast) linear, opacity var(--pd-motion-short);
}
.flight.spring {
  transition: transform var(--orbit-spring-ms) var(--orbit-spring);
}
.head {
  position: absolute;
  width: 24px;
  height: 24px;
  left: -12px;
  top: -12px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pd-color-accent) 22%, transparent), 0 4px 12px color-mix(in oklab, var(--pd-color-accent) 40%, transparent);
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard), background-color var(--pd-motion-short), color var(--pd-motion-short), opacity var(--pd-motion-short);
}
.dense .head {
  width: 20px;
  height: 20px;
  left: -10px;
  top: -10px;
  border-radius: 7px;
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--pd-color-accent) 22%, transparent), 0 3px 8px color-mix(in oklab, var(--pd-color-accent) 35%, transparent);
}
.tail {
  position: absolute;
  right: 0;
  top: -2px;
  width: 38px;
  height: 4px;
  border-radius: 2px;
  transform-origin: 100% 50%;
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--pd-color-accent) 70%, transparent));
  transition: opacity var(--pd-motion-short);
}
/* Incoming: an outlined card with the arrow on the other side, so direction is shape, not only colour. */
.dir-in .head {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-accent-text);
  box-shadow: inset 0 0 0 2px var(--pd-color-accent), 0 4px 12px color-mix(in oklab, var(--pd-color-accent) 30%, transparent);
  border-radius: 50%;
}
.dir-in .tail {
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--pd-color-accent) 45%, transparent));
}
/* Still states lose their tail: nothing is moving. */
.st-waiting .tail,
.st-parked .tail,
.st-sent .tail,
.st-failed .tail,
.st-landing .tail {
  opacity: 0;
}
.st-waiting .head,
.st-parked .head {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text-secondary);
  box-shadow: inset 0 0 0 1.5px var(--pd-color-text-secondary);
}
/* Handed over, not confirmed: hollow, at the edge of the seat, still. */
.st-sent .head {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-accent-text);
  box-shadow: inset 0 0 0 2px var(--pd-color-accent);
}
.st-failed .head {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pd-color-danger) 22%, transparent);
}
/* Arrived: the card drops into the seat. */
.st-landing {
  transition: transform var(--orbit-spring-ms) var(--orbit-spring);
}
.st-landing .head {
  transform: scale(0.3);
  opacity: 0;
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-exit), opacity var(--pd-motion-medium) var(--pd-motion-ease-exit);
}
.count {
  position: absolute;
  left: 6px;
  top: -18px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
}

/* ---------- Seats ---------- */
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.seat {
  width: var(--node);
  height: var(--node);
}
.seat-label {
  position: absolute;
  left: 50%;
  top: 100%;
  width: var(--label-w);
  margin-left: calc(var(--label-w) / -2);
  display: flex;
  flex-direction: column;
  align-items: center;
}
.seat-label.up {
  top: auto;
  bottom: 100%;
  padding-bottom: 4px;
}
.seat-label.up .seat-name {
  margin-top: 0;
}
.seat,
.centre {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  border: 0;
  background: none;
  padding: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: transform var(--orbit-spring-ms) var(--orbit-spring), opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.seat:focus-visible,
.centre:focus-visible {
  outline: none;
}
.seat:focus-visible .seat-face,
.centre:focus-visible .centre-face {
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--pd-color-focus);
}
.seat-face {
  border-radius: 50%;
  background: var(--pd-color-bg);
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.seat:hover .seat-face {
  transform: scale(1.05);
}
.seat:active .seat-face {
  transform: scale(0.95);
}
.seat.dim {
  opacity: 0.55;
}
.seat.waiting .seat-face {
  opacity: 0.6;
}
.seat-name {
  margin-top: 4px;
  max-width: 100%;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.seat.on .seat-name {
  color: var(--pd-color-accent-text);
}
.seat-state {
  font-size: 11px;
  line-height: 14px;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.seat-state.accent {
  color: var(--pd-color-accent-text);
  font-weight: 600;
}
.seat-state.ok {
  color: var(--pd-color-success);
  font-weight: 600;
}
.seat-state.warn {
  color: var(--pd-color-danger);
  font-weight: 600;
}
/* A device joins: one spring in (M1). */
.seat.fresh .seat-face {
  animation: land var(--orbit-spring-ms) var(--orbit-spring);
}
.seat.fresh .seat-name,
.seat.fresh .seat-state {
  animation: fade-in var(--pd-motion-short) var(--pd-motion-ease-enter) calc(var(--pd-motion-short) / 2) backwards;
}
/* It sent something: one ring flash, starting from who sent it (M11). */
.seat.flash .seat-face {
  animation: flash var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.seat.gone {
  cursor: default;
  animation: fade-out var(--pd-motion-medium) var(--pd-motion-ease-exit) 2.1s forwards;
}
.seat.gone .seat-face {
  animation: shrink var(--pd-motion-medium) var(--pd-motion-ease-exit) 2.1s forwards;
}

/* Centre: you, and the target for "everyone" */
.centre {
  z-index: 2;
  width: var(--label-w);
}
.centre-face {
  position: relative;
  border-radius: 50%;
  background: var(--pd-color-bg);
  box-shadow: 0 0 0 6px color-mix(in oklab, var(--pd-color-accent) 10%, transparent), 0 8px 24px color-mix(in oklab, var(--pd-color-accent) 25%, transparent);
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.centre:active .centre-face {
  transform: scale(0.96);
}
.centre-face::after {
  /* "Everyone" is chosen: a ring around you that every spoke starts from. */
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 2px var(--pd-color-accent);
  opacity: 0;
  transform: scale(1.08);
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard), transform var(--pd-motion-medium) var(--orbit-spring);
}
.centre.on .centre-face::after {
  opacity: 1;
  transform: scale(1.2);
}
.pulse {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--pd-color-accent);
  opacity: 0;
  pointer-events: none;
  animation: pulse var(--pd-motion-long) var(--pd-motion-ease-exit);
}
.to-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
  transition: background-color var(--pd-motion-short), color var(--pd-motion-short);
}
.centre-name {
  margin-top: 9px;
  font-family: var(--pd-font-display);
  font-weight: 700;
  font-size: var(--pd-type-footnote-size);
  line-height: 1.1;
}
.to-pill.on {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}

/* Reconnecting: the whole picture dims at once (M2, socket drop). */
.offline .sky {
  opacity: 0.55;
  transition: opacity var(--pd-motion-short);
}

/* ---------- Empty room ---------- */
.alone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 8px;
  padding-bottom: 8px;
  position: relative;
}
.dense .alone :deep(.qr) {
  width: min(190px, 52vw);
}
.dense .alone :deep(.pairing) {
  gap: 12px;
}
.dense .alone :deep(.words) {
  margin: 10px 0;
}
.dense .alone :deep(.waiting) {
  margin-bottom: 10px;
}
.empty-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  border-radius: 50%;
  border: 1px dashed color-mix(in oklab, var(--pd-color-text-secondary) 22%, transparent);
  pointer-events: none;
}
.you-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 4px 12px 4px 4px;
  border-radius: 999px;
  background: var(--pd-color-surface);
  box-shadow: 0 0 0 1px var(--pd-color-border);
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  position: relative;
}
.you-chip b {
  color: var(--pd-color-text);
}
/* Two soft rings from the middle, then still (M4). */
.ripple {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 300px;
  height: 300px;
  margin: -150px;
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px color-mix(in oklab, var(--pd-color-accent) 55%, transparent);
  opacity: 0;
  animation: ripple 2.4s var(--pd-motion-ease-exit) 1;
  pointer-events: none;
}
.ripple.late {
  animation-delay: 1.2s;
}

/* Transitions between pairing and the orbit (M3) */
.pair-leave-active {
  transition: opacity var(--pd-motion-long) var(--pd-motion-ease-exit), transform var(--pd-motion-long) var(--orbit-spring);
}
.pair-leave-to {
  opacity: 0;
  transform: scale(0.5);
}
.pair-enter-active,
.sky-enter-active {
  transition: opacity var(--pd-motion-long) var(--pd-motion-ease-enter), transform var(--pd-motion-long) var(--orbit-spring);
}
.pair-enter-from,
.sky-enter-from {
  opacity: 0;
  transform: scale(0.92);
}
.sky-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.sky-leave-to {
  opacity: 0;
}

@keyframes land {
  from {
    transform: scale(0.6);
    opacity: 0;
  }
}
@keyframes fade-in {
  from {
    opacity: 0;
  }
}
@keyframes pop-in {
  from {
    opacity: 0;
    scale: 0.96;
  }
}
@keyframes flash {
  40% {
    box-shadow: 0 0 0 4px var(--pd-color-accent);
  }
}
@keyframes pulse {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.6);
  }
}
@keyframes ripple {
  from {
    opacity: 0.8;
    transform: scale(0.55);
  }
  to {
    opacity: 0;
    transform: scale(1.25);
  }
}
@keyframes shrink {
  to {
    transform: scale(0.8);
  }
}

/* Reduced motion: nothing travels; things fade where they are. Progress and state stay. */
@media (prefers-reduced-motion: reduce) {
  .seg,
  .guide,
  .seat,
  .centre,
  .relay,
  .flight,
  .flight.spring,
  .st-landing {
    transition: opacity 150ms linear;
  }
  .st-landing .head {
    transform: none;
    transition: opacity 150ms linear;
  }
  .seat.fresh .seat-face,
  .seat.flash .seat-face,
  .ripple {
    animation: none;
  }
  .seat.flash .seat-face {
    box-shadow: 0 0 0 3px var(--pd-color-accent);
  }
  .pulse {
    animation: fade-out 150ms linear;
  }
  .pair-leave-active,
  .pair-enter-active,
  .sky-enter-active {
    transition: opacity 150ms linear;
  }
  .pair-leave-to,
  .pair-enter-from,
  .sky-enter-from {
    transform: none;
  }
}
@keyframes fade-out {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
</style>
