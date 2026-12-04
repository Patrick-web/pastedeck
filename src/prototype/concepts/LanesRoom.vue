<template>
  <div ref="root" class="lanes-room" :class="[board ? 'is-board' : 'is-phone', `view-${view}`, { picked: room.recipient !== 'everyone', empty }]"
    :style="springVars">
    <!-- ============ Header ============ -->
    <header class="top">
      <div class="title">
        <h1 class="words" :aria-label="`Room ${words.join(' ')}`">
          <template v-for="(w, i) in words" :key="w"><span v-if="i" class="sep" aria-hidden="true">·</span><span>{{ w }}</span></template>
        </h1>
        <p class="sub">
          <span class="dot" :class="{ off: room.banner }"></span>{{ statusLine }}
        </p>
      </div>
      <div v-if="board && boardOverflows && view === 'lanes'" class="roster" aria-label="Jump to a device">
        <button v-for="lane in lanes" :key="lane.device.id" type="button" class="roster-btn" :class="{ gone: lane.gone }"
          :aria-label="`${lane.device.name}: ${lane.activity.text}`" :title="lane.device.name" @click="jumpTo(lane.device.id)">
          <PAvatar :device="lane.device" :size="34" :ring="rosterRing(lane.activity.state, lane.device)" :progress="lane.activity.progress" :selected="lane.selected" />
        </button>
      </div>
      <div v-if="!empty" class="seg" role="tablist" aria-label="View">
        <button type="button" role="tab" :aria-selected="view === 'lanes'" @click="view = 'lanes'">Lanes</button>
        <button type="button" role="tab" :aria-selected="view === 'all'" @click="view = 'all'">All</button>
      </div>
      <button type="button" class="icon-btn" aria-label="Add a device" @click="pairingOpen = true"><PIcon name="qr" :size="20" /></button>
    </header>

    <div v-if="room.banner" class="banner" role="status">
      <PIcon name="wifiOff" :size="18" />
      <span>Connection lost. Reconnecting in {{ room.reconnectIn }} s… Nothing you've sent is lost.</span>
    </div>

    <!-- ============ Body ============ -->
    <main ref="body" class="body">
      <div v-if="empty" class="pairing-wrap">
        <PPairing :code="room.code" />
        <p class="privacy"><PIcon name="lock" :size="14" /> Pastes go straight to the other devices, encrypted. Nothing is stored.</p>
        <div class="next-lane" aria-hidden="true">
          <span class="next-trunk"></span>
          <span class="next-rail"></span>
          <span class="next-text">The next device gets a lane here</span>
          <span class="next-seat"><PIcon name="plus" :size="16" /></span>
        </div>
      </div>

      <!-- Lanes (phone): one row per device, bottom-aligned so the trunk meets you. -->
      <ol v-else-if="view === 'lanes' && !board" ref="lanes" class="lanes" role="radiogroup" aria-label="Send to">
        <TransitionGroup name="lane">
          <LaneStrip v-for="(lane, i) in lanes" :key="lane.device.id" :room="room" :device="lane.device" :entries="lane.entries"
            :activity="lane.activity" :mode="lane.mode" :gone="lane.gone" :targeted="lane.targeted" :selected="lane.selected"
            :trunk-lit="lane.trunkLit" :first="i === 0" :flash="flashes[lane.device.id] ?? null" :now="now"
            @pick="pick" @open="openEntry" @retry="retryPaste" />
        </TransitionGroup>
      </ol>

      <!-- Board (expanded): lanes stand up as columns. -->
      <div v-else-if="view === 'lanes'" ref="board" class="board" role="radiogroup" aria-label="Send to" @scroll.passive="measureBoard">
        <TransitionGroup name="lane">
          <LaneStrip v-for="lane in lanes" :key="lane.device.id" :room="room" :device="lane.device" :entries="lane.entries"
            :activity="lane.activity" mode="column" :gone="lane.gone" :targeted="lane.targeted" :selected="lane.selected"
            :flash="flashes[lane.device.id] ?? null" :now="now" :data-lane="lane.device.id" @pick="pick" @retry="retryPaste" @view="viewing = $event" />
        </TransitionGroup>
      </div>

      <!-- All: one chronological timeline. -->
      <div v-else ref="timeline" class="timeline">
        <div v-for="p in room.pastes" :key="p.id" class="tl-item" :class="{ mine: p.from === 'me' }" :data-flight="p.from === 'me' ? p.id : undefined">
          <PCard :paste="p" :room="room" :now="now" @open="viewing = $event" @retry="retryPaste" />
        </div>
      </div>
    </main>

    <!-- ============ You: where every lane starts ============ -->
    <div ref="you" class="you" :class="{ lit: !empty && targetCount > 0 }">
      <span v-if="!board && view === 'lanes'" class="you-trunk" :class="{ dashed: empty }" aria-hidden="true"></span>
      <PAvatar :device="room.me" :size="32" />
      <span class="you-text"><b>You</b><small>{{ room.me.name }}</small></span>
      <button v-if="room.recipient === 'everyone'" type="button" class="to everyone" :disabled="empty" @click="hint">
        <PIcon name="users" :size="16" />
        <span>{{ empty ? "Nobody yet" : `Everyone · ${targetCount}` }}</span>
      </button>
      <button v-else type="button" class="to one" :aria-label="`Sending only to ${recipientName}. Send to everyone instead`" @click="pick('everyone')">
        <span>Only {{ recipientName }}</span>
        <PIcon name="x" :size="14" />
      </button>
    </div>

    <Transition name="toast">
      <div v-if="room.notice" :key="room.notice.id" class="notice" role="status">
        <span>{{ room.notice.text }}</span>
        <button v-if="room.notice.action" type="button" class="link-btn" @click="dismissNotice(room)">OK</button>
      </div>
    </Transition>
    <Transition name="toast">
      <div v-if="hintShown" class="notice hint" role="status">Tap a device's name to send only to it.</div>
    </Transition>

    <PComposer :room="room" :show-recipient="false" @sent="onSent" />

    <!-- Flight layer: copies of a sent paste rise from you into each lane (motion only, aria-hidden). -->
    <div ref="sky" class="sky" aria-hidden="true"></div>

    <!-- ============ Sheets ============ -->
    <Transition name="sheet">
      <div v-if="opened" class="scrim" @click.self="opened = null">
        <div class="sheet" role="dialog" :aria-label="`Paste with ${opened.device}`" @keydown.esc="opened = null">
          <div class="grabber"></div>
          <p class="sheet-eyebrow">{{ opened.dir === "in" ? `From ${opened.device}` : `You → ${opened.device}` }}</p>
          <PCard :paste="opened.paste" :room="room" :now="now" @open="viewing = $event" @retry="retryPaste" />
          <button type="button" class="sheet-close" @click="opened = null">Done</button>
        </div>
      </div>
    </Transition>

    <Transition name="sheet">
      <div v-if="pairingOpen" class="scrim" @click.self="pairingOpen = false">
        <div class="sheet" role="dialog" aria-label="Add a device" @keydown.esc="pairingOpen = false">
          <div class="grabber"></div>
          <PPairing :code="room.code" small />
          <button type="button" class="sheet-close" @click="pairingOpen = false">Done</button>
        </div>
      </div>
    </Transition>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img v-for="f in viewing.files" :key="f.name" :src="f.url" :alt="f.name" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PAvatar, { type Ring } from "../parts/PAvatar.vue";
import PCard from "../parts/PCard.vue";
import PComposer from "../parts/PComposer.vue";
import PIcon from "../parts/PIcon.vue";
import PPairing from "../parts/PPairing.vue";
import { deviceById, dismissNotice, retry, setRecipient, type Device, type ProtoPaste, type Room } from "../mock";
import LaneStrip, { type LaneMode } from "./lanes/LaneStrip.vue";
import { KIND_ICON, laneActivity, laneEntries, springEasing, type LaneActivity, type LaneEntry, type RailState } from "./lanes/model";
import { ICONS } from "../parts/icons";

interface LaneModel {
  device: Device;
  gone: boolean;
  entries: LaneEntry[];
  activity: LaneActivity;
  mode: LaneMode;
  targeted: boolean;
  selected: boolean;
  trunkLit: boolean;
}

const SVG = "http://www.w3.org/2000/svg";
function iconSvg(d: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({ width: "18", height: "18", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" })) svg.setAttribute(k, v);
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  svg.appendChild(path);
  return svg;
}

/** How long a device that left keeps its lane, so what was lost stays visible. */
const GONE_MS = 7000;
/** Height a roomy lane needs; when they don't all fit, lanes go slim except the one you picked. */
const ROOMY_LANE = 150;

export default defineComponent({
  components: { LaneStrip, PAvatar, PCard, PComposer, PIcon, PPairing },
  props: { room: { type: Object as PropType<Room>, required: true } },
  data: () => ({
    width: 0,
    bodyHeight: 0,
    boardOverflows: false,
    now: Date.now(),
    view: "lanes" as "lanes" | "all",
    /** Device ids in join order, including devices that just left. */
    order: [] as string[],
    ghosts: {} as Record<string, Device>,
    /** Last known copy of each device, for the lanes of devices that left. */
    lastSeen: {} as Record<string, Device>,
    flashes: {} as Record<string, "incoming" | "arrived">,
    opened: null as { paste: ProtoPaste; device: string; dir: "in" | "out" } | null,
    viewing: null as ProtoPaste | null,
    pairingOpen: false,
    hintShown: false,
    spring: { easing: "cubic-bezier(0.2, 0, 0, 1)", duration: 320 },
    reduced: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
    clock: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    board(): boolean {
      return this.width >= 840;
    },
    empty(): boolean {
      return this.room.devices.length === 0 && this.order.length === 0;
    },
    words(): string[] {
      return this.room.code.split("-");
    },
    targetCount(): number {
      return this.room.recipient === "everyone" ? this.room.devices.length : 1;
    },
    recipientName(): string {
      return deviceById(this.room, this.room.recipient)?.name ?? "one device";
    },
    statusLine(): string {
      if (this.room.banner) return "Reconnecting…";
      const n = this.room.devices.length;
      if (!n) return "Just you so far";
      const connecting = this.room.devices.filter((d) => d.link === "connecting").length;
      const base = `You + ${n} ${n === 1 ? "device" : "devices"}`;
      return connecting ? `${base} · ${connecting} connecting` : base;
    },
    springVars(): Record<string, string> {
      return { "--lanes-spring": this.spring.easing };
    },
    rawActivity(): Record<string, LaneActivity> {
      const out: Record<string, LaneActivity> = {};
      for (const id of this.order) {
        const device = this.room.devices.find((d) => d.id === id) ?? this.ghosts[id];
        if (device) out[id] = laneActivity(device, laneEntries(this.room.pastes, id), !this.room.devices.some((d) => d.id === id));
      }
      return out;
    },
    railStates(): Record<string, RailState> {
      return Object.fromEntries(Object.entries(this.rawActivity).map(([id, a]) => [id, a.state]));
    },
    lanes(): LaneModel[] {
      // Roomy when every lane fits as a roomy lane; otherwise slim, except the lane you picked.
      const many = this.order.length * ROOMY_LANE > this.bodyHeight;
      const models: LaneModel[] = [];
      for (const id of this.order) {
        const live = this.room.devices.find((d) => d.id === id);
        const device = live ?? this.ghosts[id];
        const raw = this.rawActivity[id];
        if (!device || !raw) continue;
        const entries = laneEntries(this.room.pastes, id);
        let activity = raw;
        if (this.flashes[id] === "arrived" && raw.state === "idle") {
          const last = [...entries].reverse().find((e) => e.dir === "out");
          activity = { state: "arrived", progress: 1, text: `Arrived on ${device.name}`, kind: last?.paste.kind ?? null };
        }
        const selected = this.room.recipient === id;
        const targeted = Boolean(live) && (this.room.recipient === "everyone" || selected);
        models.push({ device, gone: !live, entries, activity, targeted, selected, trunkLit: false, mode: many && !selected ? "slim" : "roomy" });
      }
      let lit = false;
      for (const m of models) {
        lit = lit || m.targeted;
        m.trunkLit = lit;
      }
      return models;
    },
  },
  watch: {
    "room.devices": {
      handler(devices: Device[]) {
        const live = new Set(devices.map((d) => d.id));
        const known = this.order.filter((id) => !this.ghosts[id]);
        // A whole new room (scenario switch): start again, no ghosts.
        if (known.length && !known.some((id) => live.has(id))) {
          this.order = [];
          this.ghosts = {};
        }
        for (const id of this.order) {
          if (live.has(id) || this.ghosts[id]) continue;
          const last = this.lastSeen[id];
          if (!last) continue;
          this.ghosts = { ...this.ghosts, [id]: last };
          this.later(GONE_MS, () => {
            if (this.room.devices.some((d) => d.id === id)) return;
            this.order = this.order.filter((x) => x !== id);
            const rest = { ...this.ghosts };
            delete rest[id];
            this.ghosts = rest;
          });
        }
        for (const d of devices) {
          if (!this.order.includes(d.id)) this.order.push(d.id);
          this.lastSeen[d.id] = { ...d };
        }
      },
      deep: true,
      immediate: true,
    },
    "room.pastes.length"(n: number, o: number) {
      if (n <= o) return;
      const fresh = this.room.pastes.slice(o);
      for (const p of fresh) {
        if (Date.now() - p.at > 3000) continue;
        if (p.from === "me") void this.$nextTick(() => this.fly(p));
        else this.flash(p.from, "incoming", 900);
      }
      if (this.view === "all") void this.$nextTick(this.toBottom);
    },
    railStates(n: Record<string, RailState>, o: Record<string, RailState>) {
      for (const [id, state] of Object.entries(n)) {
        const before = o[id];
        if ((before === "sent" || before === "sending") && state === "idle") this.flash(id, "arrived", 1800);
      }
    },
    view() {
      void this.$nextTick(() => this.toBottom(false));
    },
    width() {
      void this.$nextTick(this.measureBoard);
    },
    "order.length"() {
      void this.$nextTick(this.measureBoard);
      // Lanes hug you at the bottom: keep the nearest lanes in view when the room changes.
      void this.$nextTick(() => this.toBottom(false));
    },
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === root) this.width = entry.contentRect.width;
        else this.bodyHeight = entry.contentRect.height;
      }
    });
    this.observer.observe(root);
    this.observer.observe(this.$refs.body as HTMLElement);
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    const style = getComputedStyle(root);
    this.spring = springEasing(Number(style.getPropertyValue("--pd-motion-spring-stiffness")), Number(style.getPropertyValue("--pd-motion-spring-damping")));
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
    void this.$nextTick(() => {
      this.toBottom(false);
      this.measureBoard();
    });
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.clock) clearInterval(this.clock);
    for (const t of this.timers) clearTimeout(t);
  },
  methods: {
    dismissNotice,
    later(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    flash(id: string, kind: "incoming" | "arrived", ms: number) {
      this.flashes = { ...this.flashes, [id]: kind };
      this.later(ms, () => {
        if (this.flashes[id] !== kind) return;
        const rest = { ...this.flashes };
        delete rest[id];
        this.flashes = rest;
      });
    },
    measureBoard() {
      const el = this.$refs.board as HTMLElement | undefined;
      this.boardOverflows = Boolean(el && el.scrollWidth > el.clientWidth + 4);
    },
    jumpTo(id: string) {
      const col = (this.$refs.root as HTMLElement).querySelector(`[data-lane="${id}"]`);
      col?.scrollIntoView({ behavior: this.reduced ? "auto" : "smooth", inline: "center", block: "nearest" });
    },
    rosterRing(state: RailState, device: Device): Ring {
      if (state === "gone" || state === "failed" || state === "unreachable") return "failed";
      if (state === "connecting" || state === "waiting") return "connecting";
      if (state === "sending" || state === "receiving") return "progress";
      if (state === "arrived") return "arrived";
      return device.link === "relayed" ? "relayed" : "none";
    },
    pick(id: string) {
      setRecipient(this.room, id === this.room.recipient ? "everyone" : id);
    },
    hint() {
      this.hintShown = true;
      this.later(2600, () => (this.hintShown = false));
    },
    openEntry(entry: LaneEntry) {
      const otherId = entry.dir === "in" ? entry.paste.from : Object.keys(entry.paste.delivery ?? {}).find((id) => entry.key.endsWith(id)) ?? "";
      const device = deviceById(this.room, otherId) ?? this.ghosts[otherId];
      this.opened = { paste: entry.paste, device: device?.name ?? "a device that left", dir: entry.dir };
    },
    retryPaste(paste: ProtoPaste) {
      retry(this.room, paste);
    },
    onSent() {
      if (this.view === "all") void this.$nextTick(this.toBottom);
    },
    toBottom(smooth = true) {
      const el = this.$refs.body as HTMLElement | undefined;
      el?.scrollTo({ top: el.scrollHeight, behavior: smooth && !this.reduced ? "smooth" : "auto" });
    },
    /**
     * M7 for lanes: one copy of the paste leaves your strip and lands in each lane it was sent
     * to, so the picture says where it went. It runs alongside the send and never gates it.
     */
    fly(paste: ProtoPaste) {
      const root = this.$refs.root as HTMLElement | undefined;
      const sky = this.$refs.sky as HTMLElement | undefined;
      const you = this.$refs.you as HTMLElement | undefined;
      if (!root || !sky || !you) return;
      const targets = [...root.querySelectorAll<HTMLElement>(`[data-flight="${paste.id}"]`)];
      if (this.reduced) {
        for (const el of targets) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: "linear" });
        return;
      }
      const base = root.getBoundingClientRect();
      const start = you.getBoundingClientRect();
      const fromX = start.left - base.left + 28;
      const fromY = start.top - base.top + 4;
      targets.forEach((el, i) => {
        let to = el.getBoundingClientRect();
        // Clipped by a scrolled lane or off screen: aim at the lane's device instead.
        const clip = el.parentElement?.getBoundingClientRect();
        if (clip && (to.right > clip.right + 1 || to.left < clip.left - 1)) {
          to = el.closest(".lane")?.querySelector(".dock-avatar")?.getBoundingClientRect() ?? to;
        }
        if (to.bottom < base.top || to.top > base.bottom) return;
        const ghost = document.createElement("div");
        ghost.className = "flyer";
        ghost.appendChild(iconSvg(ICONS[KIND_ICON[paste.kind]]));
        const w = Math.max(30, to.width);
        const h = Math.max(30, to.height);
        Object.assign(ghost.style, { width: `${w}px`, height: `${h}px`, left: `${to.left - base.left}px`, top: `${to.top - base.top}px` });
        sky.appendChild(ghost);
        const dx = fromX - (to.left - base.left);
        const dy = fromY - (to.top - base.top);
        const s = Math.min(1, 30 / w);
        const delay = i * 50;
        const flight = ghost.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0 },
            { opacity: 1, offset: 0.15 },
            { transform: "translate(0, 0) scale(1)", opacity: 1, offset: 0.85 },
            { transform: "translate(0, 0) scale(1)", opacity: 0 },
          ],
          { duration: Math.max(this.spring.duration, 420), easing: this.spring.easing, delay, fill: "backwards" },
        );
        el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: Math.max(this.spring.duration, 420) + delay, easing: "linear" });
        flight.onfinish = () => ghost.remove();
        flight.oncancel = () => ghost.remove();
      });
    },
  },
});
</script>

<style scoped>
.lanes-room {
  --gutter: 34px;
  --wash-l: 0.8;
  container: room / inline-size;
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
  --composer-bg: var(--pd-color-bg);
  --composer-border: 0;
}
[data-scheme="dark"] .lanes-room {
  --wash-l: 0.5;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- Header ---------- */
.top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  padding: calc(10px + env(safe-area-inset-top)) 8px 10px var(--pd-size-margin);
}
.title {
  flex: 1;
  min-width: 0;
  order: 0;
}
.words {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 22px;
  line-height: 28px;
  font-weight: 750;
  letter-spacing: -0.3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sep {
  margin: 0 0.22em;
  color: var(--pd-color-accent);
}
.sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 0 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pd-color-success);
}
.dot.off {
  background: var(--pd-color-warning);
}
.seg {
  order: 2;
  display: flex;
  padding: 3px;
  gap: 2px;
  border-radius: 999px;
  background: var(--pd-color-surface-sunken);
}
.seg button {
  min-width: 64px;
  min-height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
  font-weight: 650;
  cursor: pointer;
  transition: background-color var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.seg button[aria-selected="true"] {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--pd-color-text) 14%, transparent);
}
.icon-btn {
  order: 1;
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.banner {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 var(--pd-size-margin) 6px;
  padding: 10px 12px;
  border-radius: var(--pd-radius-field);
  background: color-mix(in srgb, var(--pd-color-warning) 18%, var(--pd-color-surface));
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}

/* ---------- Body ---------- */
.body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
}
.pairing-wrap {
  margin: auto 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.pairing-wrap :deep(.pairing) {
  gap: 12px;
  padding-bottom: 8px;
}
.next-lane {
  position: relative;
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  height: 52px;
  padding: 0 var(--pd-size-margin) 0 calc(12px + var(--gutter));
}
.next-trunk {
  position: absolute;
  left: calc(12px + 16px);
  top: 26px;
  bottom: 0;
  width: 14px;
  border: 0 dashed var(--pd-color-text-secondary);
  border-width: 2px 0 0 2px;
  border-top-left-radius: 12px;
  opacity: 0.55;
}
.next-rail {
  position: absolute;
  left: calc(12px + 30px);
  right: calc(var(--pd-size-margin) + 48px);
  top: 26px;
  border-top: 2px dashed var(--pd-color-text-secondary);
  opacity: 0.55;
}
.next-text {
  position: relative;
  margin-right: auto;
  margin-top: 22px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.next-seat {
  position: relative;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 2px dashed color-mix(in srgb, var(--pd-color-text-secondary) 60%, transparent);
  background: var(--pd-color-bg);
  color: var(--pd-color-text-secondary);
}
.privacy {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 var(--pd-size-margin) 4px;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
  text-align: center;
}
.lanes {
  flex: 1 0 auto;
  margin: 0;
  padding: 0 0 0 12px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.board {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
  padding: 4px var(--pd-size-margin) 12px;
  overflow-x: auto;
}
.timeline {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px var(--pd-size-margin) 12px;
}
.tl-item {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
.tl-item.mine :deep(.card) {
  background: color-mix(in srgb, var(--pd-color-accent) 7%, var(--pd-color-surface));
}

/* ---------- You ---------- */
.you {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px var(--pd-size-margin) 4px 12px;
  background: var(--pd-color-bg);
}
.is-board .you {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
}
.is-board :deep(.composer) {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
}
.you-trunk {
  position: absolute;
  left: calc(12px + 16px);
  top: 0;
  height: 12px;
  border-left: 2.5px solid var(--pd-color-border);
  transition: border-color var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.you-trunk.dashed {
  border-left-style: dashed;
  border-color: color-mix(in srgb, var(--pd-color-text-secondary) 55%, transparent);
}
.you.lit .you-trunk {
  border-color: color-mix(in oklch, var(--pd-color-accent) 35%, var(--pd-color-border));
}
.you :deep(.avatar) {
  position: relative;
  border-radius: 50%;
  box-shadow: 0 0 0 3px var(--pd-color-bg);
}
.you-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.15;
}
.you-text b {
  font-size: var(--pd-type-subhead-size);
}
.you-text small {
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.to {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  font-size: var(--pd-type-footnote-size);
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  max-width: 60%;
  overflow: hidden;
}
.to.everyone {
  background: color-mix(in srgb, var(--pd-color-accent) 14%, var(--pd-color-surface));
  color: var(--pd-color-accent-text);
}
.to.everyone:disabled {
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text-secondary);
  cursor: default;
}
.to.one {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.to span {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- Toasts ---------- */
.notice {
  position: absolute;
  z-index: 6;
  left: 50%;
  bottom: 132px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: calc(100% - 2 * var(--pd-size-margin));
  padding: 10px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
}
.notice.hint {
  bottom: 176px;
}
.link-btn {
  border: 0;
  background: none;
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  padding: 4px 0;
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity var(--pd-motion-short) var(--pd-motion-ease-standard),
    transform var(--pd-motion-short) var(--pd-motion-ease-enter);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

/* ---------- Flight ---------- */
.sky {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  overflow: hidden;
}
.sky :deep(.flyer) {
  position: absolute;
  display: grid;
  place-items: center;
  border-radius: calc(var(--pd-radius-card) * 0.62);
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 10px 26px color-mix(in srgb, var(--pd-color-accent) 45%, transparent);
  transform-origin: 0 0;
  will-change: transform, opacity;
}

/* ---------- Lanes entering and leaving ---------- */
.lane-enter-active {
  transition:
    opacity var(--pd-motion-medium) var(--pd-motion-ease-enter),
    transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-enter));
}
.lane-enter-from {
  opacity: 0;
  transform: translateY(12px);
}
.lane-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-exit);
}
.lane-leave-to {
  opacity: 0;
}
.lane-move {
  transition: transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-standard));
}

/* ---------- Sheets ---------- */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--pd-color-scrim);
}
.sheet {
  width: 100%;
  max-width: 560px;
  max-height: 88%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px var(--pd-size-margin) calc(16px + env(safe-area-inset-bottom));
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  background: var(--pd-color-bg);
}
.is-board .scrim {
  align-items: center;
}
.is-board .sheet {
  border-radius: var(--pd-radius-sheet);
}
.grabber {
  align-self: center;
  width: 36px;
  height: 5px;
  border-radius: 3px;
  background: var(--pd-color-border);
}
.sheet-eyebrow {
  margin: 4px 0 0;
  font-size: var(--pd-type-footnote-size);
  font-weight: 650;
  color: var(--pd-color-text-secondary);
}
.sheet-close {
  min-height: var(--pd-size-control);
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 700;
  cursor: pointer;
}
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.sheet-enter-active .sheet {
  transition: transform var(--pd-motion-medium) var(--lanes-spring, var(--pd-motion-ease-enter));
}
.sheet-leave-active .sheet {
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(40%);
}

/* ---------- Viewer ---------- */
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
  overflow-x: auto;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 8px;
}
.viewer-close {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top));
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

/* ---------- Expanded: one header row ---------- */
.is-board .top {
  flex-wrap: nowrap;
  padding: 16px var(--pd-size-margin) 12px;
  gap: 12px;
}
.is-board .title {
  display: flex;
  align-items: baseline;
  gap: 14px;
}
.is-board .words {
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
}
.is-board .seg {
  order: 0;
}
.roster {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--pd-color-surface-sunken);
  overflow-x: auto;
  scrollbar-width: none;
  max-width: 50%;
}
.roster-btn {
  border: 0;
  padding: 0;
  background: none;
  border-radius: 50%;
  display: grid;
  cursor: pointer;
}
.roster-btn.gone {
  opacity: 0.5;
}

/* ---------- Phone: name + add on one row; status + view switch on the next ---------- */
.is-phone .title {
  display: contents;
}
.is-phone .words {
  order: 0;
  flex: 1 1 calc(100% - var(--pd-size-target) - 16px);
  min-width: 0;
}
.is-phone .sub {
  order: 2;
  flex: 1;
  margin: 0;
}
.is-phone .seg {
  order: 3;
}
.is-phone .top {
  padding-top: calc(18px + env(safe-area-inset-top));
}

@media (prefers-reduced-motion: reduce) {
  .lane-enter-from {
    transform: none;
  }
  .lane-enter-active,
  .lane-leave-active,
  .sheet-enter-active,
  .sheet-leave-active,
  .toast-enter-active,
  .toast-leave-active {
    transition: opacity 150ms linear;
  }
  .sheet-enter-active .sheet,
  .sheet-leave-active .sheet,
  .lane-move {
    transition: none;
  }
  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet,
  .toast-enter-from,
  .toast-leave-to {
    transform: translateX(-50%);
  }
  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet {
    transform: none;
  }
}
</style>
