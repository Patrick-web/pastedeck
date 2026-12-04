<template>
  <div ref="root" class="table-room" :class="[expanded ? 'expanded' : 'compact', { empty, 'sheet-open': sheetOpen && !expanded }]"
    :style="motionVars" @keydown.esc="onEscape">
    <!-- Expanded: the table takes the sidebar slot, widened (§3.2) -->
    <aside v-if="expanded" class="panel" aria-label="Room">
      <header class="panel-head">
        <div class="titles">
          <p class="eyebrow">Room</p>
          <h1 class="room-words">{{ words }}</h1>
          <p class="sub">{{ statusLine }}</p>
        </div>
        <button type="button" class="icon-btn" aria-label="Add a device" @click="showPairing = true"><PIcon name="qr" :size="20" /></button>
      </header>
      <div v-if="room.banner" class="banner" role="status">
        <PIcon name="wifiOff" :size="18" />
        <span>Connection lost. Trying again in {{ room.reconnectIn }} s.</span>
        <button type="button" class="link-btn">Try now</button>
      </div>
      <div class="table-area">
        <TableStage :room="room" expanded :highlight="filter" @pile="openPile" />
      </div>
      <footer class="panel-foot">
        <p v-if="full">Room full: 8 devices, the most a room can hold.</p>
        <template v-else>
          <p>Only devices with these four words can join.</p>
          <button type="button" class="link-btn" @click="showPairing = true"><PIcon name="plus" :size="16" /> Add a device</button>
        </template>
      </footer>
    </aside>

    <main class="main">
      <!-- Compact header -->
      <header v-if="!expanded" class="bar">
        <div class="titles">
          <h1 class="room-words">{{ words }}</h1>
          <p class="sub">{{ statusLine }}</p>
        </div>
        <button type="button" class="icon-btn" aria-label="Add a device" @click="showPairing = true"><PIcon name="qr" :size="20" /></button>
      </header>
      <div v-if="room.banner && !expanded" class="banner" role="status">
        <PIcon name="wifiOff" :size="18" />
        <span>Connection lost. Trying again in {{ room.reconnectIn }} s.</span>
        <button type="button" class="link-btn">Try now</button>
      </div>

      <div ref="body" class="body">
        <!-- Compact: the table, with the timeline as a sheet over it -->
        <template v-if="!expanded">
          <div class="table-area" :style="{ paddingBottom: empty ? '0px' : `${peekH}px` }" :aria-hidden="sheetOpen ? 'true' : undefined">
            <TableStage :room="room" :highlight="filter" @pile="openPile" />
          </div>

          <!-- Table collapsed to a rail while the timeline is open -->
          <div v-if="!empty" class="rail" role="radiogroup" aria-label="Send to" :aria-hidden="sheetOpen ? undefined : 'true'"
            :inert="!sheetOpen">
            <button type="button" role="radio" class="rail-seat" :class="{ on: room.recipient === 'everyone' }"
              :aria-checked="room.recipient === 'everyone'" @click="setRecipient(room, 'everyone')">
              <span class="rail-everyone"><PIcon name="users" :size="18" /></span>
              <span class="rail-name">Everyone</span>
            </button>
            <button v-for="d in room.devices" :key="d.id" type="button" role="radio" class="rail-seat"
              :class="{ on: room.recipient === d.id }" :aria-checked="room.recipient === d.id" @click="setRecipient(room, d.id)">
              <PAvatar :device="d" :size="36" :ring="railRing(d).ring" :progress="railRing(d).progress" :selected="room.recipient === d.id" />
              <span class="rail-name">{{ d.name }}</span>
            </button>
          </div>

          <section v-if="!empty" class="sheet" :class="{ open: sheetOpen, dragging: dragY !== null }" :style="sheetStyle"
            aria-label="Timeline">
            <button type="button" class="handle" :aria-expanded="sheetOpen" @click="onHandleClick"
              @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd">
              <span class="grip" aria-hidden="true"></span>
              <span class="handle-row">
                <span class="handle-title">{{ sheetOpen ? "Timeline" : latestLabel }}</span>
                <span class="handle-count">{{ shown.length }} {{ shown.length === 1 ? "paste" : "pastes" }}</span>
                <PIcon name="chevronDown" :size="18" class="chev" />
              </span>
            </button>
            <div v-show="!sheetOpen" ref="peek" class="peek" :style="{ maxHeight: `${peekRoom}px` }">
              <PCard v-if="latest" :paste="latest" :room="room" :now="now" @open="viewing = $event" @retry="retry(room, $event)" />
            </div>
            <div v-if="filter && sheetOpen" class="filter-bar">
              <span>{{ filterLabel }} · {{ shown.length }}</span>
              <button type="button" class="link-btn" @click="filter = null">Show all</button>
            </div>
            <div v-show="sheetOpen" ref="scroller" class="timeline" @scroll="onScroll">
              <PCard v-for="(p, i) in shown" :key="p.id" :paste="p" :room="room" :now="now" :grouped="isGrouped(i)"
                :class="{ mine: p.from === 'me' }" @open="viewing = $event" @retry="retry(room, $event)" />
            </div>
          </section>
        </template>

        <!-- Expanded: the timeline beside the table -->
        <div v-else class="wide-wrap">
        <div v-if="filter" class="filter-bar wide">
          <span>{{ filterLabel }} · {{ shown.length }}</span>
          <button type="button" class="link-btn" @click="filter = null">Show all</button>
        </div>
        <div ref="scroller" class="timeline wide" @scroll="onScroll">
          <p v-if="!shown.length" class="empty-note">Nothing here yet. What you send and receive shows up here, newest at the bottom.</p>
          <PCard v-for="(p, i) in shown" :key="p.id" :paste="p" :room="room" :now="now" :grouped="isGrouped(i)"
            :class="{ mine: p.from === 'me' }" @open="viewing = $event" @retry="retry(room, $event)" />
        </div>
        </div>
      </div>

      <!-- Your hand -->
      <div class="hand">
        <Transition name="toast">
          <div v-if="room.notice" :key="room.notice.id" class="notice" role="status">
            <span>{{ room.notice.text }}</span>
            <button v-if="room.notice.action" type="button" class="link-btn" @click="noticeAction">{{ room.notice.action }}</button>
          </div>
        </Transition>
        <PComposer :room="room" :show-recipient="false" @sent="onSent" />
      </div>
    </main>

    <!-- Add a device -->
    <Transition name="overlay">
      <div v-if="showPairing" class="overlay" @click.self="showPairing = false">
        <div class="pair-sheet" role="dialog" aria-label="Add a device">
          <button type="button" class="close" aria-label="Close" @click="showPairing = false"><PIcon name="x" :size="20" /></button>
          <p v-if="full" class="full">Room full: 8 devices, the most a room can hold.</p>
          <PPairing v-else :code="room.code" small />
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
import TableStage from "./table/TableStage.vue";
import { springEasing } from "./table/geometry";
import { deviceById, dismissNotice, retry, setRecipient, type Device, type ProtoPaste, type Room } from "../mock";

const RAIL_H = 72;
const HANDLE_H = 52;
const PEEK_MAX = 132;

export default defineComponent({
  components: { PAvatar, PCard, PComposer, PIcon, PPairing, TableStage },
  props: { room: { type: Object as PropType<Room>, required: true } },
  data: () => ({
    width: 0,
    bodyH: 600,
    peekContentH: 120,
    now: Date.now(),
    sheetOpen: false,
    filter: null as string | null,
    showPairing: false,
    viewing: null as ProtoPaste | null,
    atBottom: true,
    dragY: null as number | null,
    dragFrom: 0,
    dragged: false,
    spring: { easing: "cubic-bezier(0.2, 0, 0, 1)", ms: 594 },
    timer: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    empty(): boolean {
      return this.room.devices.length === 0;
    },
    full(): boolean {
      return this.room.devices.length >= 7;
    },
    words(): string {
      return this.room.code.replace(/-/g, " ");
    },
    motionVars(): Record<string, string> {
      return { "--spring": this.spring.easing, "--spring-ms": `${this.spring.ms}ms` };
    },
    statusLine(): string {
      if (this.room.banner) return "Reconnecting…";
      const n = this.room.devices.length;
      if (!n) return "Just you at the table";
      if (n >= 7) return "8 at the table · room full";
      const relayed = this.room.devices.filter((d) => d.link === "relayed").length;
      return `${n + 1} at the table${relayed ? ` · ${relayed} relayed` : ""}`;
    },
    latest(): ProtoPaste | null {
      return this.room.pastes[this.room.pastes.length - 1] ?? null;
    },
    latestLabel(): string {
      const p = this.latest;
      if (!p) return "Timeline";
      if (p.from === "me") return "Latest: you sent";
      return `Latest from ${deviceById(this.room, p.from)?.name ?? "a device that left"}`;
    },
    /** The latest paste peeks out under the table, but the table keeps at least ~60 % of the height. */
    peekRoom(): number {
      return Math.max(0, Math.min(PEEK_MAX, this.bodyH * 0.34 - HANDLE_H - 10));
    },
    peekH(): number {
      const content = Math.min(this.peekContentH, this.peekRoom);
      return HANDLE_H + (content > 40 ? content + 10 : 0);
    },
    closedY(): number {
      return Math.max(0, this.bodyH - RAIL_H - this.peekH);
    },
    sheetStyle(): Record<string, string> {
      const base = this.sheetOpen ? 0 : this.closedY;
      const y = this.dragY === null ? base : Math.min(this.closedY, Math.max(0, base + this.dragY));
      return { transform: `translateY(${y}px)` };
    },
    shown(): ProtoPaste[] {
      const f = this.filter;
      if (!f) return this.room.pastes;
      if (f === "everyone") return this.room.pastes.filter((p) => p.from === "me" && p.to === "everyone");
      return this.room.pastes.filter((p) => p.from === f || (p.from === "me" && p.delivery?.[f] !== undefined));
    },
    filterLabel(): string {
      if (this.filter === "everyone") return "Sent to everyone";
      return `With ${deviceById(this.room, this.filter ?? "")?.name ?? "a device that left"}`;
    },
  },
  watch: {
    "room.pastes.length"() {
      if (this.atBottom) this.$nextTick(this.toBottom);
    },
    expanded() {
      this.$nextTick(() => {
        this.observePeek();
        this.toBottom();
      });
    },
    empty(value: boolean) {
      if (value) this.sheetOpen = false;
      this.$nextTick(this.observePeek);
    },
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    const css = getComputedStyle(root);
    this.spring = springEasing(Number(css.getPropertyValue("--pd-motion-spring-stiffness")), Number(css.getPropertyValue("--pd-motion-spring-damping")));
    this.observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === root) this.width = entry.contentRect.width;
        else if (entry.target === this.$refs.body) this.bodyH = entry.contentRect.height;
        else this.peekContentH = entry.contentRect.height;
      }
    });
    this.observer.observe(root);
    this.observer.observe(this.$refs.body as HTMLElement);
    this.observePeek();
    this.timer = setInterval(() => (this.now = Date.now()), 15_000);
    this.$nextTick(this.toBottom);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timer) clearInterval(this.timer);
  },
  methods: {
    retry,
    setRecipient,
    observePeek() {
      const peek = this.$refs.peek as HTMLElement | undefined;
      if (peek && this.observer) this.observer.observe(peek);
    },
    railRing(d: Device): { ring: Ring; progress: number } {
      if (d.link === "connecting") return { ring: "connecting", progress: 0 };
      const active = this.room.pastes.flatMap((p) => {
        const x = p.delivery?.[d.id];
        return x && (x.state === "sending" || x.state === "sent") ? [x] : [];
      });
      if (active.length) return { ring: "progress", progress: active.reduce((s, x) => s + (x.state === "sent" ? 1 : x.progress), 0) / active.length };
      if (this.room.pastes.some((p) => p.delivery?.[d.id]?.state === "failed")) return { ring: "failed", progress: 0 };
      if (d.link === "relayed") return { ring: "relayed", progress: 0 };
      return { ring: "none", progress: 0 };
    },
    isGrouped(i: number): boolean {
      const p = this.shown[i];
      const prev = this.shown[i - 1];
      return Boolean(p && prev && p.from === prev.from && p.at - prev.at < 5 * 60_000);
    },
    openPile(id: string) {
      this.filter = this.filter === id ? null : id;
      if (!this.expanded) this.sheetOpen = true;
      this.$nextTick(() => requestAnimationFrame(this.toBottom));
    },
    onSent() {
      this.$nextTick(this.toBottom);
    },
    onEscape() {
      if (this.viewing) this.viewing = null;
      else if (this.showPairing) this.showPairing = false;
      else if (this.sheetOpen) this.sheetOpen = false;
    },
    noticeAction() {
      for (const p of this.room.pastes) {
        if (Object.values(p.delivery ?? {}).some((d) => d.state === "failed")) retry(this.room, p);
      }
      dismissNotice(this.room);
    },
    // ---------- Sheet ----------
    onHandleClick() {
      if (this.dragged) {
        this.dragged = false;
        return;
      }
      this.sheetOpen = !this.sheetOpen;
      if (this.sheetOpen) this.$nextTick(() => requestAnimationFrame(this.toBottom));
    },
    dragStart(e: PointerEvent) {
      this.dragFrom = e.clientY;
      this.dragY = 0;
      this.dragged = false;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    dragMove(e: PointerEvent) {
      if (this.dragY === null) return;
      this.dragY = e.clientY - this.dragFrom;
      if (Math.abs(this.dragY) > 6) this.dragged = true;
    },
    dragEnd() {
      if (this.dragY === null) return;
      const dy = this.dragY;
      this.dragY = null;
      if (!this.dragged) return;
      if (dy < -40) this.sheetOpen = true;
      else if (dy > 40) this.sheetOpen = false;
      if (this.sheetOpen) this.$nextTick(this.toBottom);
    },
    // ---------- Timeline scroll ----------
    onScroll() {
      const el = this.$refs.scroller as HTMLElement | undefined;
      if (el) this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    },
    toBottom() {
      const el = this.$refs.scroller as HTMLElement | undefined;
      if (el) el.scrollTop = el.scrollHeight;
      this.atBottom = true;
    },
  },
});
</script>

<style scoped>
.table-room {
  container: room / inline-size;
  height: 100%;
  display: flex;
  position: relative;
  overflow: hidden;
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
  background:
    radial-gradient(120% 60% at 50% 0%, color-mix(in oklab, var(--pd-color-accent) 10%, transparent), transparent 70%),
    var(--pd-color-bg);
  /* The hand: the composer, raised like a tray of cards */
  --composer-bg: var(--pd-color-surface);
  --composer-border: 0;
  --field-bg: var(--pd-color-surface-sunken);
  --field-border: 0;
  --field-radius: 20px;
  --mine-bg: color-mix(in oklab, var(--pd-color-accent) 7%, var(--pd-color-surface-raised));
}
button {
  font: inherit;
  color: inherit;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

/* ---------- Titles ---------- */
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--pd-size-bar);
  padding: calc(env(safe-area-inset-top) + 10px) calc(var(--pd-size-margin) - 6px) 2px var(--pd-size-margin);
}
.titles {
  flex: 1;
  min-width: 0;
}
.room-words {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: 750;
  letter-spacing: -0.4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.compact .room-words {
  font-size: 21px;
  line-height: 26px;
}
.sub {
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.eyebrow {
  margin: 0 0 2px;
  font-size: var(--pd-type-caption-size);
  font-weight: 650;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--pd-color-accent-text);
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  background: var(--pd-color-surface);
  box-shadow: 0 0 0 1px var(--pd-color-border);
  cursor: pointer;
  flex: none;
}
.link-btn {
  border: 0;
  background: none;
  color: var(--pd-color-accent-text);
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px var(--pd-size-margin) 0;
  padding: 8px 12px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-raised);
  box-shadow: inset 3px 0 0 var(--pd-color-warning), 0 0 0 1px var(--pd-color-border);
  font-size: var(--pd-type-footnote-size);
  animation: drop-in var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.banner .link-btn {
  margin-left: auto;
}
@keyframes drop-in {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}

/* ---------- Body ---------- */
.body {
  flex: 1;
  min-height: 0;
  position: relative;
}
.compact .table-area {
  position: absolute;
  inset: 0;
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard), scale var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.compact.sheet-open .table-area {
  opacity: 0;
  scale: 0.94;
}

/* Rail: the table collapsed to a row of seats (§3.2) */
.rail {
  position: absolute;
  inset: 0 0 auto;
  height: 72px;
  display: flex;
  gap: 2px;
  align-items: center;
  padding: 0 var(--pd-size-margin);
  overflow-x: auto;
  scrollbar-width: none;
  opacity: 0;
  translate: 0 -8px;
  pointer-events: none;
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard), translate var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.sheet-open .rail {
  opacity: 1;
  translate: 0 0;
  pointer-events: auto;
}
.rail-seat {
  flex: none;
  width: 64px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 2px;
  border: 0;
  border-radius: 14px;
  background: none;
  cursor: pointer;
}
.rail-seat.on {
  background: color-mix(in oklab, var(--pd-color-accent) 14%, transparent);
}
.rail-everyone {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  background: var(--pd-color-surface);
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--pd-color-accent) 45%, transparent);
}
.rail-seat.on .rail-everyone {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.rail-name {
  max-width: 100%;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Timeline sheet */
.sheet {
  position: absolute;
  inset: 72px 0 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-raised);
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  box-shadow: 0 -1px 0 var(--pd-color-border), 0 -18px 40px -24px color-mix(in oklab, var(--pd-color-text) 45%, transparent);
  transition: transform var(--spring-ms) var(--spring);
  will-change: transform;
}
[data-scheme="dark"] .sheet {
  background: var(--pd-color-surface);
}
.sheet.dragging {
  transition: none;
}
.handle {
  flex: none;
  height: 52px;
  border: 0;
  background: none;
  padding: 8px var(--pd-size-margin) 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  cursor: grab;
  touch-action: none;
}
.grip {
  align-self: center;
  width: 36px;
  height: 5px;
  border-radius: 3px;
  background: var(--pd-color-border);
}
.handle-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.handle-title {
  flex: 1;
  text-align: left;
  font-weight: 650;
  font-size: var(--pd-type-subhead-size);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.handle-count {
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.chev {
  color: var(--pd-color-text-secondary);
  rotate: 180deg;
  transition: rotate var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.sheet.open .chev {
  rotate: 0deg;
}
.peek {
  padding: 4px var(--pd-size-margin) 0;
  max-height: 168px;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, #000 calc(100% - 28px), transparent);
}
.peek :deep(.card) {
  background: var(--pd-color-surface);
}
[data-scheme="dark"] .peek :deep(.card) {
  background: var(--pd-color-surface-raised);
}
.timeline {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px var(--pd-size-margin) 16px;
}
.timeline > :first-child {
  margin-top: auto;
}
.sheet .timeline :deep(.card) {
  background: var(--pd-color-surface);
}
[data-scheme="dark"] .sheet .timeline :deep(.card) {
  background: var(--pd-color-surface-raised);
}
.sheet .timeline :deep(.card.mine) {
  background: var(--mine-bg);
}
.timeline.wide {
  padding: 20px 24px 16px;
}
.timeline.wide > * {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
.card.mine {
  background: var(--mine-bg);
}
.filter-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 var(--pd-size-margin) 6px;
  padding: 2px 6px 2px 14px;
  border-radius: 999px;
  font-size: var(--pd-type-footnote-size);
  font-weight: 600;
  background: color-mix(in oklab, var(--pd-color-accent) 12%, transparent);
}
.filter-bar .link-btn {
  margin-left: auto;
}
.filter-bar.wide {
  width: calc(100% - 48px);
  max-width: 720px;
  margin: 16px auto 0;
}
.wide-wrap {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
}
.timeline > .empty-note {
  margin-block: auto;
  color: var(--pd-color-text-secondary);
  text-align: center;
  font-size: var(--pd-type-footnote-size);
}

/* ---------- The hand ---------- */
.hand {
  position: relative;
  z-index: 6;
  border-radius: 22px 22px 0 0;
  box-shadow: 0 -10px 30px -18px color-mix(in oklab, var(--pd-color-text) 55%, transparent), 0 -1px 0 var(--pd-color-border);
  background: var(--pd-color-surface);
}
.hand :deep(.composer) {
  border-radius: inherit;
  padding-top: 10px;
}
.expanded .hand {
  border-radius: 0;
  box-shadow: 0 -1px 0 var(--pd-color-border);
}
.notice {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 10px);
  translate: -50% 0;
  width: max-content;
  max-width: calc(100% - 32px);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 8px 8px 16px;
  border-radius: 999px;
  font-size: var(--pd-type-footnote-size);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.45);
}
.notice .link-btn {
  color: color-mix(in oklab, var(--pd-color-accent) 55%, var(--pd-color-bg));
  padding: 6px 10px;
}
.toast-enter-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-enter), translate var(--spring-ms) var(--spring);
}
.toast-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.toast-enter-from {
  opacity: 0;
  translate: -50% 12px;
}
.toast-leave-to {
  opacity: 0;
}

/* ---------- Expanded ---------- */
.panel {
  width: clamp(400px, 42%, 560px);
  flex: none;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--pd-color-border);
  background: color-mix(in oklab, var(--pd-color-accent) 4%, var(--pd-color-bg));
}
.panel-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 22px 20px 4px 24px;
}
.panel .table-area {
  flex: 1;
  min-height: 0;
  position: relative;
}
.panel-foot {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 24px 16px;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.panel-foot p {
  margin: 0;
  flex: 1;
}
.expanded .main {
  background: var(--pd-color-bg);
}

/* ---------- Overlays ---------- */
.overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: end center;
  background: var(--pd-color-scrim);
}
.expanded .overlay {
  place-items: center;
}
.pair-sheet {
  position: relative;
  width: 100%;
  max-width: 560px;
  max-height: 92%;
  overflow-y: auto;
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  background: var(--pd-color-surface-raised);
  padding: 12px 0 calc(12px + env(safe-area-inset-bottom));
}
.expanded .pair-sheet {
  border-radius: var(--pd-radius-sheet);
}
.close {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  cursor: pointer;
}
.full {
  padding: 40px 24px;
  text-align: center;
}
.overlay-enter-active,
.overlay-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.overlay-enter-active .pair-sheet {
  transition: translate var(--spring-ms) var(--spring);
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}
.overlay-enter-from .pair-sheet {
  translate: 0 40px;
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 30;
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
  top: 12px;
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

@media (prefers-reduced-motion: reduce) {
  .sheet,
  .compact .table-area,
  .rail,
  .chev,
  .toast-enter-active,
  .overlay-enter-active .pair-sheet {
    transition: opacity 150ms linear;
  }
  .banner {
    animation: none;
  }
}
</style>
