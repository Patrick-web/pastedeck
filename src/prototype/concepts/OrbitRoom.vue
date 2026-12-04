<template>
  <div ref="root" class="orbit-room" :class="[expanded ? 'expanded' : 'compact', { alone, 'feed-first': feedFirst }]">
    <!-- Layout "board" (the current one): the board leads, the timeline is a column or a sheet -->
    <template v-if="!feedFirst">
    <section class="sky-col" aria-label="Room">
      <header class="bar">
        <div class="title">
          <span class="eyebrow">Room</span>
          <h1 class="words" :title="words">{{ words }}</h1>
          <span class="status"><Led v-if="details.status" :state="roomLed" />{{ statusLine }}</span>
        </div>
        <button v-if="!alone" type="button" class="icon-btn" :aria-expanded="showKey" aria-label="What the picture means"
          @click.stop="showKey = !showKey"><span class="q">?</span></button>
        <button v-if="!alone" type="button" class="icon-btn" aria-label="Add a device" @click="showAdd = true"><PIcon name="qr" :size="20" /></button>
      </header>

      <div v-if="room.banner" class="banner" role="status">
        <PIcon name="wifiOff" :size="18" />
        <span>Offline · retry in {{ details.type ? clock(room.reconnectIn) : `${room.reconnectIn} s` }}</span>
        <button type="button" class="link-btn">Try now</button>
      </div>

      <div ref="wrap" class="wrap">
        <div class="layer" :class="{ tucked }" :style="layerStyle">
          <CircuitRoom v-if="box.w > 0" :room="room" :width="box.w" :height="box.h" :dense="!expanded"
            @pick="setRecipient(room, $event)" @focus="focusPaste" />
        </div>

        <!-- Compact, timeline pulled all the way up: the orbit becomes a rail so presence stays visible -->
        <Transition name="fade">
          <div v-if="tucked" class="rail" role="radiogroup" aria-label="Send to">
            <button type="button" role="radio" class="rail-item" :class="{ on: room.recipient === 'everyone' }"
              :aria-checked="room.recipient === 'everyone'" aria-label="Everyone" @click="setRecipient(room, 'everyone')">
              <span class="rail-all"><PIcon name="users" :size="16" /></span>
            </button>
            <button v-for="d in room.devices" :key="d.id" type="button" role="radio" class="rail-item"
              :class="{ on: room.recipient === d.id }" :aria-checked="room.recipient === d.id" :aria-label="d.name"
              @click="setRecipient(room, d.id)">
              <PAvatar :device="d" :size="36" :ring="railRing(d)" :progress="railProgress(d)" :selected="room.recipient === d.id" />
            </button>
          </div>
        </Transition>

        <!-- What the picture means: always on wide screens, on request on phones -->
        <Transition name="fade">
          <div v-if="!alone && showKey" class="key floating" @click.stop>
            <span class="key-item"><i class="k-line"></i>Direct</span>
            <span class="key-item"><i class="k-line dashed"></i><i class="k-dia"></i>Relayed</span>
            <span class="key-item"><i class="k-dot"></i>Sending</span>
            <span class="key-item"><i class="k-dot hollow"></i>Sent</span>
          </div>
        </Transition>

        <!-- Compact: the timeline is a sheet over the orbit -->
        <section v-if="!expanded && !(alone && !room.pastes.length)" class="sheet" :class="{ dragging: dragY !== null }" :style="sheetStyle" aria-label="Timeline">
          <MountHoles v-if="details.panes" />
          <div class="handle" role="button" tabindex="0" :aria-expanded="shown !== 'peek'"
            :aria-label="`Timeline, ${room.pastes.length} pastes. ${shown === 'full' ? 'Show the room' : 'Show more'}`"
            @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd"
            @keydown.up.prevent="nudge(1)" @keydown.down.prevent="nudge(-1)" @keydown.enter.prevent="cycle" @keydown.space.prevent="cycle">
            <span class="grabber" aria-hidden="true"></span>
            <span class="sheet-head">
              <b>Timeline</b>
              <span class="sheet-count">{{ count }}</span>
              <span class="latest">{{ latestLine }}</span>
            </span>
          </div>
          <div ref="list" class="list">
            <template v-if="!room.pastes.length">
              <EmptyBoard v-if="details.status" label="No pastes yet" />
              <p v-else class="empty-list">Nothing yet</p>
            </template>
            <div v-for="(p, i) in newestFirst" :key="p.id" :data-paste="p.id" class="item" :class="{ lit: lit === p.id }">
              <PCard :paste="p" :room="room" :now="now" :grouped="isGrouped(newestFirst, i)" :class="{ mine: p.from === 'me' }"
                @open="viewing = $event" @retry="retry(room, $event)" />
            </div>
          </div>
        </section>
      </div>

      <PComposer v-if="!expanded" class="composer-slot" :room="room" :show-recipient="false" @sent="onSent" />
    </section>

    <!-- Expanded: timeline beside the orbit -->
    <section v-if="expanded" class="timeline-col" aria-label="Timeline">
      <header class="tl-head">
        <b>Timeline</b><span class="sheet-count">{{ count }}</span>
      </header>
      <div ref="list" class="list" @scroll="onScroll">
        <template v-if="!room.pastes.length">
              <EmptyBoard v-if="details.status" label="No pastes yet" />
              <p v-else class="empty-list">Nothing yet</p>
            </template>
        <div v-for="(p, i) in room.pastes" :key="p.id" :data-paste="p.id" class="item" :class="{ lit: lit === p.id }">
          <PCard :paste="p" :room="room" :now="now" :grouped="isGrouped(room.pastes, i)" :class="{ mine: p.from === 'me' }"
            @open="viewing = $event" @retry="retry(room, $event)" />
        </div>
      </div>
      <PComposer class="composer-slot" :room="room" :show-recipient="false" @sent="onSent" />
    </section>
    </template>

    <!-- Layout "feed": the feed leads; the board is a strip (phone) or a rail (wide) -->
    <section v-else class="feed-room" aria-label="Room">
      <header class="bar">
        <div class="title">
          <span class="eyebrow">Room</span>
          <h1 class="words" :title="words">{{ words }}</h1>
          <span class="status"><Led v-if="details.status" :state="roomLed" />{{ statusLine }}</span>
        </div>
        <button v-if="!alone" type="button" class="icon-btn" :aria-expanded="showKey" aria-label="What the picture means"
          @click.stop="showKey = !showKey"><span class="q">?</span></button>
        <button v-if="!pairing" type="button" class="icon-btn" aria-label="Add a device" @click="showAdd = true"><PIcon name="qr" :size="20" /></button>
      </header>

      <div v-if="room.banner" class="banner" role="status">
        <PIcon name="wifiOff" :size="18" />
        <span>Offline · retry in {{ details.type ? clock(room.reconnectIn) : `${room.reconnectIn} s` }}</span>
        <button type="button" class="link-btn">Try now</button>
      </div>

      <RoomStrip v-if="!expanded" orientation="row" :room="room" @pick="setRecipient(room, $event)" @add="showAdd = true" @board="showBoard = true" />

      <div class="feed-body">
        <aside v-if="expanded" class="rail-col" aria-label="Devices">
          <RoomStrip orientation="column" :room="room" :width="RAIL_INNER" @pick="setRecipient(room, $event)" @add="showAdd = true" @board="showBoard = true" />
        </aside>
        <div class="feed-main">
          <Transition name="fade">
            <div v-if="!alone && showKey" class="key floating" @click.stop>
              <span class="key-item"><i class="k-line"></i>Direct</span>
              <span class="key-item"><i class="k-line dashed"></i><i class="k-dia"></i>Relayed</span>
              <span class="key-item"><i class="k-line lit"></i>Sending</span>
              <span class="key-item">■ direct · ▣ relay · □ joining</span>
            </div>
          </Transition>
          <!-- Empty room: the pairing card sits where the feed will be -->
          <div v-if="pairing" class="pair-slot">
            <PPairing :code="room.code" />
          </div>
          <div v-else ref="list" class="list" @scroll="onScroll">
            <template v-if="!room.pastes.length">
              <EmptyBoard v-if="details.status" label="No pastes yet" />
              <p v-else class="empty-list">Nothing yet</p>
            </template>
            <div v-for="(p, i) in room.pastes" :key="p.id" :data-paste="p.id" class="item" :class="{ lit: lit === p.id }">
              <PCard :paste="p" :room="room" :now="now" :grouped="isGrouped(room.pastes, i)" :class="{ mine: p.from === 'me' }"
                @open="viewing = $event" @retry="retry(room, $event)" />
            </div>
          </div>
          <PComposer class="composer-slot" :room="room" :show-recipient="false" @sent="onSent" />
        </div>
      </div>
    </section>

    <Transition name="toast">
      <div v-if="room.notice" :key="room.notice.id" class="notice" role="status" :style="details.status ? dock : undefined">
        <PIcon name="alert" :size="18" />
        <span>{{ room.notice.text }}</span>
        <button v-if="room.notice.action" type="button" class="link-btn" @click="noticeAction">{{ room.notice.action }}</button>
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="showAdd" class="scrim" @click.self="showAdd = false">
        <div class="add-card" role="dialog" aria-label="Add a device">
          <MountHoles v-if="details.panes" />
          <button type="button" class="icon-btn close" aria-label="Close" @click="showAdd = false"><PIcon name="x" :size="20" /></button>
          <PPairing :code="room.code" small />
        </div>
      </div>
    </Transition>

    <!-- Feed layout: the whole board, for the fun of it. A sheet on phones, a panel on wide screens. -->
    <Transition name="fade">
      <div v-if="feedFirst && showBoard" class="scrim board-scrim" @click.self="showBoard = false" @keydown.esc="showBoard = false">
        <section class="board-sheet" role="dialog" aria-label="The board">
          <header class="board-head">
            <b>Board</b>
            <button type="button" class="icon-btn" aria-label="Close" @click="showBoard = false"><PIcon name="x" :size="20" /></button>
          </header>
          <div class="board-box" :style="{ width: `${boardBox.w}px`, height: `${boardBox.h}px` }">
            <CircuitRoom :room="room" :width="boardBox.w" :height="boardBox.h" :dense="!expanded" @pick="setRecipient(room, $event)" @focus="fromBoard" />
          </div>
        </section>
      </div>
    </Transition>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null" @keydown.esc="viewing = null">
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
import CircuitRoom from "./orbit/circuit/RoomStage.vue";
import RoomStrip from "./orbit/circuit/RoomStrip.vue";
import EmptyBoard from "./orbit/board/EmptyBoard.vue";
import Led, { type LedState } from "./orbit/board/Led.vue";
import MountHoles from "./orbit/board/MountHoles.vue";
import { clock, pad } from "./orbit/board/readout";
import { details } from "../details";
import { layoutState } from "../layout";
import { deviceById, dismissNotice, relativeTime, retry, setRecipient, type Device, type ProtoPaste, type Room } from "../mock";

type Detent = "peek" | "mid" | "full";
const DETENTS: Detent[] = ["peek", "mid", "full"];
const PEEK = 68;
const RAIL = 64;
/** Feed layout, wide: the rail column and the width the drawing gets inside its padding. */
const RAIL_COL = 280;
const RAIL_INNER = RAIL_COL - 32;

export default defineComponent({
  components: { CircuitRoom, EmptyBoard, Led, MountHoles, PAvatar, PCard, PComposer, PIcon, PPairing, RoomStrip },
  props: { room: { type: Object as PropType<Room>, required: true } },
  setup: () => ({ details, layoutState, RAIL_INNER }),
  data: () => ({
    width: 0,
    height: 0,
    showBoard: false,
    wrapW: 0,
    wrapH: 0,
    now: Date.now(),
    detent: "mid" as Detent,
    dragY: null as number | null,
    drag: { y0: 0, off0: 0, lastY: 0, lastT: 0, v: 0, moved: 0 },
    showKey: false,
    showAdd: false,
    viewing: null as ProtoPaste | null,
    lit: null as string | null,
    atBottom: true,
    timer: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
    /** Where the status-line toast (25) docks: above the composer, or along the room's bottom. */
    dock: {} as Record<string, string>,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    alone(): boolean {
      return this.room.devices.length === 0;
    },
    feedFirst(): boolean {
      return layoutState.layout === "feed";
    },
    /** The feed reads oldest first with the composer under it (wide board layout, and the feed layout). */
    chat(): boolean {
      return this.expanded || this.feedFirst;
    },
    /** Feed layout, empty room: the pairing card takes the feed's place until a device joins or a paste lands. */
    pairing(): boolean {
      return this.feedFirst && this.alone && !this.room.pastes.length;
    },
    /** Feed layout: the full board in its sheet (phone) or panel (wide). */
    boardBox(): { w: number; h: number } {
      if (this.expanded) return { w: Math.max(0, Math.min(this.width - 64, 820)), h: Math.max(0, Math.min(this.height - 140, 540)) };
      return { w: this.width, h: Math.max(0, Math.round(Math.min(this.height * 0.66, 560)) - 52) };
    },
    words(): string {
      return this.room.code.replace(/-/g, " ");
    },
    statusLine(): string {
      if (this.room.banner) return "Reconnecting…";
      const n = this.room.devices.length;
      if (!n) return "Just you so far";
      const relayed = this.room.devices.filter((d) => d.link === "relayed").length;
      const connecting = this.room.devices.filter((d) => d.link === "connecting").length;
      const num = (k: number) => (details.type ? pad(k) : String(k));
      const parts = [`${num(n + 1)} devices`];
      if (relayed) parts.push(`${num(relayed)} relayed`);
      if (connecting) parts.push(`${num(connecting)} connecting`);
      if (n >= 7) parts.push("room full");
      return parts.join(" · ");
    },
    roomLed(): LedState {
      if (this.room.banner) return "offline";
      if (this.room.devices.some((d) => d.link === "connecting")) return "connecting";
      if (this.room.devices.some((d) => d.link === "relayed")) return "relay";
      return "live";
    },
    count(): string {
      return details.type ? pad(this.room.pastes.length) : String(this.room.pastes.length);
    },
    newestFirst(): ProtoPaste[] {
      return [...this.room.pastes].reverse();
    },
    latestLine(): string {
      const p = this.room.pastes[this.room.pastes.length - 1];
      if (!p) return "Nothing yet";
      const who = p.from === "me" ? "You" : deviceById(this.room, p.from)?.name ?? "A device";
      const what = { text: "text", otp: "a code", link: "a link", code: "code", markdown: "notes", image: "a photo", file: "a file" }[p.kind];
      return `${who} sent ${what} · ${relativeTime(p.at, this.now).toLowerCase()}`;
    },
    detentHeights(): Record<Detent, number> {
      const h = this.wrapH;
      const mid = Math.round(Math.min(Math.max(h * 0.36, 190), 380, h - 340));
      return { peek: PEEK, mid: Math.max(PEEK + 40, mid), full: Math.max(PEEK, h - RAIL) };
    },
    /** The box the orbit is laid out in. On phones it's the space above the sheet at its middle stop. */
    box(): { w: number; h: number } {
      if (this.expanded) return { w: this.wrapW, h: Math.max(0, this.wrapH - 52) };
      const base = this.alone ? (this.room.pastes.length ? PEEK : 0) : this.detentHeights.mid;
      return { w: this.wrapW, h: Math.max(0, this.wrapH - base) };
    },
    /** The stop the sheet is really at: an empty timeline stays low. */
    shown(): Detent {
      return this.alone || !this.room.pastes.length ? "peek" : this.detent;
    },
    tucked(): boolean {
      return !this.expanded && !this.alone && this.shown === "full";
    },
    layerStyle(): Record<string, string> {
      if (this.expanded || this.alone) return {};
      if (this.shown === "peek") return { transform: `translateY(${Math.round((this.wrapH - PEEK - this.box.h) / 2)}px)` };
      if (this.shown === "full") return { transform: "translateY(-24px) scale(0.92)" };
      return {};
    },
    sheetOffset(): number {
      if (this.dragY !== null) return this.dragY;
      const full = this.detentHeights.full;
      return full - this.detentHeights[this.shown];
    },
    sheetStyle(): Record<string, string> {
      return { height: `${this.detentHeights.full}px`, transform: `translateY(${this.sheetOffset}px)` };
    },
  },
  watch: {
    "room.notice"() {
      this.$nextTick(this.measureDock);
    },
    "room.pastes.length"() {
      if (this.chat && this.atBottom) this.$nextTick(() => this.toEnd("smooth"));
      if (!this.chat) this.$nextTick(() => (this.$refs.list as HTMLElement | undefined)?.scrollTo({ top: 0, behavior: "smooth" }));
    },
    expanded() {
      this.$nextTick(() => {
        this.observe();
        this.toEnd("auto");
      });
    },
    feedFirst() {
      this.showBoard = false;
      this.$nextTick(() => {
        this.observe();
        this.toEnd("auto");
      });
    },
    pairing(now: boolean) {
      if (!now) this.$nextTick(() => this.toEnd("auto"));
    },
  },
  mounted() {
    this.observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === this.$refs.root) {
          this.width = entry.contentRect.width;
          this.height = entry.contentRect.height;
        }
        if (entry.target === this.$refs.wrap) {
          this.wrapW = entry.contentRect.width;
          this.wrapH = entry.contentRect.height;
        }
      }
    });
    this.observe();
    this.timer = setInterval(() => (this.now = Date.now()), 15_000);
    document.addEventListener("click", this.closeKey);
    this.$nextTick(() => this.toEnd("auto"));
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timer) clearInterval(this.timer);
    document.removeEventListener("click", this.closeKey);
  },
  methods: {
    retry,
    clock,
    measureDock() {
      const root = this.$refs.root as HTMLElement | undefined;
      if (!root) return;
      if (this.feedFirst) {
        const composer = root.querySelector<HTMLElement>(".feed-main > .composer-slot")?.offsetHeight ?? 0;
        this.dock = { bottom: `${composer}px`, ...(this.expanded ? { left: `${root.querySelector<HTMLElement>(".rail-col")?.offsetWidth ?? 0}px` } : {}) };
      } else if (this.expanded) this.dock = { right: `${root.querySelector<HTMLElement>(".timeline-col")?.offsetWidth ?? 0}px` };
      else this.dock = { bottom: `${root.querySelector<HTMLElement>(".sky-col > .composer-slot")?.offsetHeight ?? 0}px` };
    },
    setRecipient,
    observe() {
      this.observer?.disconnect();
      const root = this.$refs.root as HTMLElement | undefined;
      const wrap = this.$refs.wrap as HTMLElement | undefined;
      if (root) this.observer?.observe(root);
      if (wrap) this.observer?.observe(wrap);
    },
    closeKey() {
      this.showKey = false;
    },
    railRing(d: Device): Ring {
      if (d.link === "connecting") return "connecting";
      const active = this.room.pastes.map((p) => p.delivery?.[d.id]).filter((x) => x && x.state !== "arrived");
      if (active.some((x) => x?.state === "failed")) return "failed";
      if (active.length) return "progress";
      return d.link === "relayed" ? "relayed" : "none";
    },
    railProgress(d: Device): number {
      const active = this.room.pastes.map((p) => p.delivery?.[d.id]).filter((x) => x && x.state !== "arrived");
      return active[active.length - 1]?.progress ?? 0;
    },
    isGrouped(list: ProtoPaste[], i: number): boolean {
      // Either order: the header shows on the first card of a run from one sender.
      const p = list[i];
      const prev = list[i - 1];
      if (!p || !prev) return false;
      return p.from === prev.from && Math.abs(p.at - prev.at) < 5 * 60_000;
    },
    onSent() {
      if (!this.expanded && this.detent === "full") this.detent = "mid";
      if (this.chat) this.$nextTick(() => this.toEnd("smooth"));
    },
    onScroll() {
      const el = this.$refs.list as HTMLElement | undefined;
      if (el) this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    },
    toEnd(behavior: ScrollBehavior) {
      const el = this.$refs.list as HTMLElement | undefined;
      if (!el) return;
      if (this.chat) el.scrollTo({ top: el.scrollHeight, behavior });
      else el.scrollTo({ top: 0, behavior });
    },
    focusPaste(id: string) {
      if (!this.expanded && this.detent === "peek") this.detent = "mid";
      this.lit = id;
      this.$nextTick(() => {
        const el = (this.$refs.list as HTMLElement | undefined)?.querySelector(`[data-paste="${id}"]`);
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
      setTimeout(() => {
        if (this.lit === id) this.lit = null;
      }, 1600);
    },
    /** A marker on the full board was tapped: close it and show that paste in the feed. */
    fromBoard(id: string) {
      this.showBoard = false;
      this.focusPaste(id);
    },
    noticeAction() {
      const failed = [...this.room.pastes].reverse().find((p) => Object.values(p.delivery ?? {}).some((d) => d.state === "failed"));
      if (failed) retry(this.room, failed);
      dismissNotice(this.room);
    },
    // ---------- Sheet ----------
    cycle() {
      if (this.alone) return;
      this.detent = this.detent === "mid" ? "full" : "mid";
    },
    nudge(by: number) {
      if (this.alone) return;
      const i = DETENTS.indexOf(this.detent) + by;
      this.detent = DETENTS[Math.min(2, Math.max(0, i))]!;
    },
    dragStart(e: PointerEvent) {
      if (this.alone) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      this.drag = { y0: e.clientY, off0: this.sheetOffset, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: 0 };
      this.dragY = this.sheetOffset;
    },
    dragMove(e: PointerEvent) {
      if (this.dragY === null) return;
      const dy = e.clientY - this.drag.y0;
      const max = this.detentHeights.full - PEEK;
      let off = this.drag.off0 + dy;
      // Rubber band past the ends (direct manipulation, not decoration).
      if (off < 0) off = off / 3;
      if (off > max) off = max + (off - max) / 3;
      const dt = Math.max(1, e.timeStamp - this.drag.lastT);
      this.drag.v = (e.clientY - this.drag.lastY) / dt;
      this.drag.lastY = e.clientY;
      this.drag.lastT = e.timeStamp;
      this.drag.moved = Math.max(this.drag.moved, Math.abs(dy));
      this.dragY = off;
    },
    dragEnd() {
      if (this.dragY === null) return;
      const off = this.dragY;
      this.dragY = null;
      if (this.drag.moved < 6) {
        this.cycle();
        return;
      }
      // Project where a flick would come to rest, then pick the nearest stop.
      const shown = this.detentHeights.full - (off + this.drag.v * 180);
      let best: Detent = "mid";
      for (const d of DETENTS) if (Math.abs(this.detentHeights[d] - shown) < Math.abs(this.detentHeights[best] - shown)) best = d;
      this.detent = best;
    },
  },
});
</script>

<style scoped>
.orbit-room {
  container: room / inline-size;
  height: 100%;
  display: flex;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(120% 70% at 50% 0%, color-mix(in oklab, var(--pd-color-accent) 9%, transparent), transparent 70%),
    var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
}
button {
  font: inherit;
  color: inherit;
}
.sky-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

/* ---------- Header ---------- */
.bar {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: var(--pd-size-bar);
  padding: calc(env(safe-area-inset-top) + 10px) calc(var(--pd-size-margin) - 8px) 4px var(--pd-size-margin);
  position: relative;
  z-index: 4;
}
.compact .bar {
  padding-top: calc(env(safe-area-inset-top) + 12px);
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-accent-text);
}
.words {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: var(--pd-type-title-weight);
  letter-spacing: var(--pd-type-title-tracking);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.compact .words {
  font-size: 21px;
  line-height: 26px;
}
.status {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  border-radius: 50%;
  background: none;
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  cursor: pointer;
  flex: none;
}
.q {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 0 1.75px currentColor;
  font-family: var(--pd-font-display);
  font-weight: 750;
  font-size: 14px;
  line-height: 1;
}
.icon-btn:hover {
  background: color-mix(in oklab, var(--pd-color-accent) 10%, transparent);
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 var(--pd-size-margin) 4px;
  padding: 8px 12px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
  position: relative;
  z-index: 4;
  animation: drop-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.banner .link-btn {
  margin-left: auto;
}
.link-btn {
  border: 0;
  background: none;
  color: var(--pd-color-accent-text);
  font-weight: 600;
  cursor: pointer;
  padding: 6px 0;
  white-space: nowrap;
}

/* ---------- Stage area ---------- */
.wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}
.layer {
  position: absolute;
  inset: 0;
  transform-origin: 50% 0;
  transition: transform var(--pd-motion-long) var(--pd-motion-ease-standard), opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.layer.tucked {
  opacity: 0;
  pointer-events: none;
}
.rail {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 64px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 var(--pd-size-margin);
  overflow-x: auto;
  scrollbar-width: none;
  z-index: 2;
}
.rail-item {
  border: 0;
  background: none;
  padding: 2px;
  border-radius: 50%;
  cursor: pointer;
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
}
.rail-all {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.rail-item.on .rail-all {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}

/* Key */
.key {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px 16px;
  padding: 12px 20px 16px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.key.floating {
  top: 0;
  bottom: auto;
  left: auto;
  right: 10px;
  width: 220px;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 14px 16px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 12px 32px color-mix(in oklab, var(--pd-color-text) 16%, transparent), 0 0 0 1px var(--pd-color-border);
  z-index: 8;
}
.key-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  position: relative;
}
.key-note {
  flex-basis: 100%;
  text-align: center;
}
.key.floating .key-note {
  text-align: left;
  padding-top: 6px;
  border-top: 1px solid var(--pd-color-border);
  align-self: stretch;
}
.k-line {
  width: 22px;
  height: 2px;
  background: color-mix(in oklab, var(--pd-color-text-secondary) 60%, transparent);
}
.k-line.dashed {
  background: repeating-linear-gradient(90deg, var(--pd-color-text-secondary) 0 4px, transparent 4px 7px);
}
.k-dia {
  position: absolute;
  left: 7px;
  width: 8px;
  height: 8px;
  transform: rotate(45deg);
  border: 1.5px solid var(--pd-color-text-secondary);
  background: var(--pd-color-surface-raised);
  border-radius: 2px;
}
.k-dot {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  background: var(--pd-color-accent);
}
.k-dot.hollow {
  background: none;
  box-shadow: inset 0 0 0 2px var(--pd-color-accent);
}

/* ---------- Sheet (compact) ---------- */
.sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-sunken);
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  box-shadow: 0 -1px 0 var(--pd-color-border), 0 -12px 40px color-mix(in oklab, var(--pd-color-text) 10%, transparent);
  transition: transform var(--pd-motion-long) var(--pd-motion-ease-enter);
  will-change: transform;
}
.sheet.dragging {
  transition: none;
}
.handle {
  flex: none;
  height: 68px;
  padding: 8px var(--pd-size-margin) 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  border-radius: inherit;
}
.handle:focus-visible {
  outline: 3px solid var(--pd-color-focus);
  outline-offset: -3px;
}
.grabber {
  align-self: center;
  width: 40px;
  height: 5px;
  border-radius: 3px;
  background: color-mix(in oklab, var(--pd-color-text-secondary) 45%, transparent);
}
.sheet-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.sheet-head b,
.tl-head b {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
}
.sheet-count {
  font-size: var(--pd-type-caption-size);
  font-weight: 700;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--pd-color-surface);
  color: var(--pd-color-text-secondary);
}
.latest {
  margin-left: auto;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 var(--pd-size-margin) 16px;
}
.item {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
  border-radius: var(--pd-radius-card);
  transition: box-shadow var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.item.lit {
  box-shadow: 0 0 0 3px var(--pd-color-accent);
}
.empty-list {
  margin: 8px 0;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
  text-align: center;
}
.card.mine {
  background: color-mix(in oklab, var(--pd-color-accent) 8%, var(--pd-color-surface));
}
.composer-slot {
  position: relative;
  z-index: 6;
}
.compact .composer-slot {
  --composer-bg: var(--pd-color-surface-sunken);
  --composer-border: 1px solid color-mix(in oklab, var(--pd-color-border) 60%, transparent);
}

/* ---------- Expanded ---------- */
.timeline-col {
  width: clamp(380px, 38%, 520px);
  flex: none;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-sunken);
  border-left: 1px solid var(--pd-color-border);
}
.tl-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 22px var(--pd-size-margin) 12px;
}
.timeline-col .list {
  padding-top: 4px;
}
.timeline-col .list > :first-child {
  margin-top: auto;
}
.expanded .bar {
  padding: 24px 24px 0 32px;
}
.expanded .words {
  font-size: calc(var(--pd-type-title-size) * 1.25);
  line-height: 1.2;
}

/* ---------- Feed first (layout "feed") ---------- */
.feed-room {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
.feed-first.expanded .bar {
  border-bottom: 1px solid var(--pd-color-border-strong);
  padding-bottom: 14px;
}
.feed-first .banner {
  margin-top: 4px;
}
.feed-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.rail-col {
  width: 280px;
  flex: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 16px 24px;
  border-right: 1px solid var(--pd-color-border-strong);
  scrollbar-width: thin;
}
.feed-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
.feed-main .list {
  padding-top: 16px;
}
.feed-main .list > :first-child {
  margin-top: auto;
}
.expanded .feed-main .composer-slot {
  width: 100%;
  max-width: calc(720px + 2 * var(--pd-size-margin));
  margin-inline: auto;
  border-top: 0;
  --composer-border: 0;
}
.pair-slot {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  padding: 8px 0;
}
.feed-main .key.floating {
  top: 8px;
}
.k-line.lit {
  height: 4px;
  background: var(--pd-color-accent);
}
.board-scrim {
  padding: 24px;
}
.compact .board-scrim {
  place-items: end stretch;
  padding: 0;
}
.board-sheet {
  display: flex;
  flex-direction: column;
  background: var(--pd-color-bg);
  border: 1px solid var(--pd-color-border-strong);
  animation: drop-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.compact .board-sheet {
  border-width: 1px 0 0;
  animation-name: rise;
}
.board-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 52px;
  padding: 0 4px 0 var(--pd-size-margin);
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.board-head b {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
}
.board-box {
  position: relative;
  overflow: hidden;
}
@keyframes rise {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
}

/* ---------- Overlays ---------- */
.notice {
  position: absolute;
  left: 50%;
  bottom: 96px;
  z-index: 12;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: calc(100% - 32px);
  padding: 10px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: var(--pd-type-footnote-size);
  box-shadow: 0 10px 30px color-mix(in oklab, var(--pd-color-text) 25%, transparent);
}
.notice .link-btn {
  color: color-mix(in oklab, var(--pd-color-accent) 55%, var(--pd-color-bg));
}
.toast-enter-active {
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-enter), opacity var(--pd-motion-medium);
}
.toast-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.toast-enter-from {
  transform: translateY(8px);
  opacity: 0;
}
.toast-leave-to {
  opacity: 0;
}
.scrim {
  position: absolute;
  inset: 0;
  z-index: 15;
  background: var(--pd-color-scrim);
  display: grid;
  place-items: center;
  padding: 16px;
}
.add-card {
  position: relative;
  max-width: 420px;
  width: 100%;
  background: var(--pd-color-surface-raised);
  border-radius: var(--pd-radius-sheet);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  animation: drop-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.add-card .close {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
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
@keyframes drop-in {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}

@container room (max-width: 360px) {
  .latest {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .layer,
  .sheet,
  .toast-enter-active {
    transition: opacity 150ms linear;
  }
  .toast-enter-from {
    transform: none;
  }
  .banner,
  .add-card,
  .board-sheet {
    animation: none;
  }
}
</style>
