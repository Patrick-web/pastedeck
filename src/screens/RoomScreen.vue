<template>
  <div ref="root" class="room" :class="[expanded ? 'expanded' : 'compact', { alone }]" data-test="room-screen">
    <section class="board-col" aria-label="Room">
      <header class="bar">
        <div class="title">
          <span class="eyebrow">Room</span>
          <h1 class="words" data-test="room-code" :title="words.join(' ')">
            <template v-for="(w, i) in words" :key="i"><span v-if="i" class="sep">-</span><span>{{ w }}</span></template>
          </h1>
          <span class="status pd-caps" role="status" data-test="room-status"><Led :state="led" data-test="room-led" /> {{ statusRest }}</span>
        </div>
        <button v-if="!alone" type="button" class="icon-btn" aria-label="Add a device" data-test="add-device" @click="showAdd = true">
          <PIcon name="qr" :size="20" />
        </button>
        <button type="button" class="icon-btn" aria-label="Settings" data-test="open-settings" @click="$emit('settings')">
          <PIcon name="settings" :size="20" />
        </button>
        <button type="button" class="leave" data-test="leave-room" @click="$emit('leave')">Leave</button>
      </header>

      <div v-if="banner" class="banner" role="status" data-test="room-banner">
        <PIcon :name="banner.icon" :size="18" />
        <span class="pd-caps pd-readout">{{ banner.text }}</span>
        <button v-if="banner.retry" type="button" class="link-btn" data-test="retry-now" @click="session.retryNow()">Try now</button>
      </div>

      <div ref="wrap" class="wrap pd-grid">
        <div class="layer" :class="{ tucked }" :style="layerStyle">
          <RoomStage :devices="devices" :self-name="deviceName" :code="code" :recipient="recipient" :items="timeline.items"
            :arrivals="timeline.arrivals" :width="box.w" :height="box.h" :dense="!expanded" :offline="offline"
            @pick="pick" @focus="focusPaste" />
        </div>

        <!-- Compact, timeline pulled all the way up: the board becomes a rail so presence stays visible -->
        <div v-if="tucked" class="rail" role="radiogroup" aria-label="Send to">
          <button type="button" role="radio" class="tile" :class="{ on: recipient === 'everyone' }" :aria-checked="recipient === 'everyone'"
            aria-label="Everyone" @click="pick('everyone')">
            <PIcon name="users" :size="18" />
          </button>
          <button v-for="d in devices" :key="d.id" type="button" role="radio" class="tile"
            :class="{ on: recipient === d.id, waiting: d.link === 'connecting', bad: d.link === 'cant-connect' }"
            :aria-checked="recipient === d.id" :aria-label="d.name" @click="pick(recipient === d.id ? 'everyone' : d.id)">
            <span class="initial">{{ initial(d.name) }}</span>
            <span v-if="railSteps[d.id] !== undefined" class="tile-steps" aria-hidden="true">
              <i v-for="i in 4" :key="i" :class="{ on: i <= (railSteps[d.id] ?? 0) }"></i>
            </span>
          </button>
        </div>

        <!-- Compact: the timeline is a sheet over the board -->
        <section v-if="!expanded && !(alone && !count)" class="sheet pd-pads" :class="{ dragging: dragY !== null }" :style="sheetStyle"
          aria-label="Timeline">
          <MountHoles />
          <div class="handle" role="button" tabindex="0" :aria-expanded="shown !== 'peek'"
            :aria-label="`Timeline, ${count} pastes. ${shown === 'full' ? 'Show the room' : 'Show more'}`"
            @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd"
            @keydown.up.prevent="nudge(1)" @keydown.down.prevent="nudge(-1)" @keydown.enter.prevent="cycle" @keydown.space.prevent="cycle">
            <span class="grabber" aria-hidden="true"></span>
            <span class="sheet-head pd-legend">
              <b>Timeline</b>
              <span class="count pd-readout" data-test="timeline-count">{{ countText }}</span>
              <span class="latest">{{ latestLine }}</span>
            </span>
          </div>
          <div ref="list" class="list">
            <EmptyBoard v-if="!count && !timeline.arrivals.length" label="No pastes yet" data-test="empty-timeline" />
            <div v-for="a in arrivalsShown" :key="`a-${a.id}`" class="item">
              <div class="arrival" :class="{ failed: a.failed }" data-test="arrival">
                <span class="arr-name">{{ a.name }}</span>
                <span class="arr-from">{{ names[a.from] ?? "A device that left" }}</span>
                <BoardMeter class="arr-meter" :used="a.received" :max="a.size" :label="`Receiving ${a.name}`" :text="arrivalWord(a)" :tone="a.failed ? 'danger' : 'default'" />
                <span class="arr-word pd-readout">{{ arrivalWord(a) }}</span>
              </div>
            </div>
            <div v-for="(e, i) in newestFirst" :key="e.id" :data-paste="e.id" class="item" :class="{ lit: lit === e.id }">
              <PasteCard :entry="e" :now="now" :names="names" :grouped="isGrouped(newestFirst, i)" :number="count - i" :devices="Object.keys(names)" @open="viewing = $event" @retry="retry" />
            </div>
          </div>
        </section>
      </div>

      <StatusToast :text="notice" data-test="room-notice" />
    </section>

    <!-- Expanded: the timeline beside the board, oldest first, pinned to the end -->
    <section v-if="expanded" class="timeline-col" aria-label="Timeline">
      <header class="tl-head pd-legend pd-via-start"><b>Timeline</b><span class="count pd-readout" data-test="timeline-count">{{ countText }}</span></header>
      <div ref="list" class="list" @scroll="onScroll">
        <EmptyBoard v-if="!count && !timeline.arrivals.length" label="No pastes yet" data-test="empty-timeline" />
        <div v-for="(e, i) in oldestFirst" :key="e.id" :data-paste="e.id" class="item" :class="{ lit: lit === e.id }">
          <PasteCard :entry="e" :now="now" :names="names" :grouped="isGrouped(oldestFirst, i)" :number="i + 1" :devices="Object.keys(names)" @open="viewing = $event" @retry="retry" />
        </div>
        <div v-for="a in arrivalsShown" :key="`a-${a.id}`" class="item">
          <div class="arrival" :class="{ failed: a.failed }" data-test="arrival">
            <span class="arr-name">{{ a.name }}</span>
            <span class="arr-from">{{ names[a.from] ?? "A device that left" }}</span>
            <BoardMeter class="arr-meter" :used="a.received" :max="a.size" :label="`Receiving ${a.name}`" :text="arrivalWord(a)" :tone="a.failed ? 'danger' : 'default'" />
            <span class="arr-word pd-readout">{{ arrivalWord(a) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- One composer for both layouts (placed by the grid), so the draft survives a resize or a reconnect -->
    <Composer v-if="showComposer" class="composer-slot" :send="sendPaste" :blocked="blocked" :status="composerStatus"
      :status-action="composerAction" @status-action="pick('everyone')" @sent="onSent" />


    <div v-if="showAdd" class="scrim" @click.self="showAdd = false">
      <div class="dialog" role="dialog" aria-label="Add a device" data-test="add-dialog">
        <MountHoles />
        <button type="button" class="icon-btn close" aria-label="Close" @click="showAdd = false"><PIcon name="x" :size="20" /></button>
        <Pairing :code="code" small />
      </div>
    </div>

    <div v-if="viewingFile" class="viewer" role="dialog" aria-label="Image viewer" data-test="viewer" @click.self="viewing = null">
      <div class="viewer-bar">
        <button type="button" class="viewer-btn" aria-label="Close" data-test="viewer-close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
        <span class="viewer-title">{{ viewing?.fromName }} · {{ viewingTime }}</span>
        <a class="viewer-btn" :href="viewingFile.file_url" :download="viewingFile.file_name" :aria-label="`Save ${viewingFile.file_name}`">
          <PIcon name="save" :size="20" />
        </a>
      </div>
      <img :src="viewingFile.file_url" :alt="viewingFile.file_name" />
    </div>
  </div>
</template>

<script lang="ts">
/**
 * The room: header (the four words, a status line, add a device, settings, leave),
 * the circuit board (who is here, how each is linked, what is moving, and the
 * recipient radiogroup), the timeline (a bottom sheet on compact, a column from
 * 840 px), the composer, the add-a-device dialog, the image viewer, and the
 * connection banner with Try now.
 *
 * Props: `code`, `session` (RoomSession), `timeline` (the store; App feeds it
 * received pastes and arrivals), `deviceName`, `canPost`. Emits `leave` and `settings`.
 * Sending records your own entry (timeline.addOwn) and feeds each device's progress
 * into it (timeline.progress / failOwn).
 */
import { defineComponent, type PropType } from "vue";
import PIcon from "../ui/PIcon.vue";
import PasteCard from "../ui/PasteCard.vue";
import Composer from "../ui/Composer.vue";
import Pairing from "../ui/Pairing.vue";
import RoomStage from "./room/RoomStage.vue";
import BoardMeter from "../ui/board/BoardMeter.vue";
import EmptyBoard from "../ui/board/EmptyBoard.vue";
import Led, { type LedState } from "../ui/board/Led.vue";
import MountHoles from "../ui/board/MountHoles.vue";
import StatusToast from "../ui/board/StatusToast.vue";
import { pad } from "../ui/board/readout";
import type { IconName } from "../ui/icons";
import { relativeTime } from "../ui/delivery";
import { devicesOf, outgoingFor, statusLine, type StageDevice } from "./room/roomModel";
import type { ListedFilePaste, ListedPaste, Paste, SendResult } from "../pastes/types";
import type { RoomSession } from "../room/session";
import type { Timeline } from "../timeline/timeline";
import type { Arrival, TimelineEntry } from "../timeline/types";

type Detent = "peek" | "mid" | "full";
const DETENTS: Detent[] = ["peek", "mid", "full"];
const PEEK = 68;
const RAIL = 64;
/** Used until the layout has been measured (and in tests, where nothing is). */
const FALLBACK = { w: 360, h: 420 };
const KIND_WORD = { text: "text", code: "code", image: "a photo", file: "a file" } as const;

/** A listed paste as it goes over the wire: without this device's blob URL. */
function toPaste(p: ListedPaste): Paste {
  if (!("file_url" in p)) return p;
  const { file_url, ...rest } = p;
  void file_url;
  return rest;
}

export default defineComponent({
  components: { BoardMeter, Composer, EmptyBoard, Led, MountHoles, PIcon, PasteCard, Pairing, RoomStage, StatusToast },
  props: {
    code: { type: String, required: true },
    session: { type: Object as PropType<RoomSession>, required: true },
    timeline: { type: Object as PropType<Timeline>, required: true },
    deviceName: { type: String, required: true },
    canPost: { type: Boolean, default: true },
  },
  emits: ["leave", "settings"],
  data: () => ({
    width: 0,
    wrapW: 0,
    wrapH: 0,
    now: Date.now(),
    detent: "mid" as Detent,
    dragY: null as number | null,
    drag: { y0: 0, off0: 0, lastY: 0, lastT: 0, v: 0, moved: 0 },
    showAdd: false,
    viewing: null as TimelineEntry | null,
    lit: null as string | null,
    atBottom: true,
    recipient: "everyone",
    /** The picked device's name, kept in case it leaves. */
    recipientName: "",
    notice: "",
    slowConnect: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
    clock: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    words(): string[] {
      return this.code.split("-");
    },
    devices(): StageDevice[] {
      const s = this.session.state;
      return devicesOf(s.room.peers, s.connected, s.relayed);
    },
    names(): Record<string, string> {
      return Object.fromEntries(this.devices.map((d) => [d.id, d.name]));
    },
    alone(): boolean {
      return this.devices.length === 0;
    },
    count(): number {
      return this.timeline.items.length;
    },
    countText(): string {
      return pad(this.count);
    },
    /** The header LED: the room's connection, then how the devices are linked. */
    led(): LedState {
      const s = this.session.state.room.status;
      if (s === "connecting") return "connecting";
      if (s === "closed") return "ended";
      if (s !== "connected") return "offline";
      if (this.devices.some((d) => d.link === "connecting")) return "connecting";
      if (this.devices.some((d) => d.link === "relayed")) return "relay";
      return "live";
    },
    /** The status words the LED doesn't already say. */
    statusRest(): string {
      return this.session.state.room.status === "connecting" ? "" : statusLine(this.session.state.room, this.devices, pad);
    },
    offline(): boolean {
      const s = this.session.state.room.status;
      return s === "reconnecting" || s === "refused";
    },
    banner(): { icon: IconName; text: string; retry: boolean } | null {
      const room = this.session.state.room;
      switch (room.status) {
        case "reconnecting":
          return { icon: "wifiOff", text: room.attempt > 4 ? `Offline · try ${room.attempt}` : "Offline · reconnecting", retry: true };
        case "refused":
          return { icon: "alert", text: room.refusal === "not-allowed" ? "Not allowed here" : "Too many attempts", retry: true };
        case "full":
          return { icon: "alert", text: "Room full", retry: false };
        case "connecting":
          return this.slowConnect ? { icon: "wifiOff", text: "Connecting…", retry: false } : null;
        default:
          return null;
      }
    },
    showComposer(): boolean {
      const s = this.session.state.room.status;
      return s !== "full" && s !== "closed";
    },
    recipientGone(): boolean {
      return this.recipient !== "everyone" && !this.devices.some((d) => d.id === this.recipient);
    },
    blocked(): string | null {
      const room = this.session.state.room;
      if (room.status === "connecting") return "Connecting";
      if (room.status === "reconnecting") return "Reconnecting";
      if (room.status !== "connected") return "Not connected";
      if (!this.canPost) return "Not connected";
      if (this.alone) return "No one else here";
      if (this.recipientGone) return `${this.recipientName || "That device"} left`;
      const connected = this.session.state.connected;
      if (this.recipient !== "everyone") {
        return connected.includes(this.recipient) ? null : `Connecting to ${this.recipientName}`;
      }
      if (!this.devices.some((d) => connected.includes(d.id))) {
        return this.devices.length === 1 ? `Connecting to ${this.devices[0]!.name}` : `Connecting to ${this.devices.length} devices`;
      }
      return null;
    },
    composerStatus(): string {
      if (this.blocked) return "";
      const linking = this.devices.filter((d) => d.link === "connecting");
      if (this.recipient !== "everyone" || !linking.length) return "";
      return linking.length === 1 ? `Connecting to ${linking[0]!.name}` : `Connecting to ${linking.length} devices`;
    },
    composerAction(): string {
      return this.recipientGone ? "Send to everyone" : "";
    },
    newestFirst(): TimelineEntry[] {
      return this.timeline.items;
    },
    oldestFirst(): TimelineEntry[] {
      return [...this.timeline.items].reverse();
    },
    arrivalsShown(): Arrival[] {
      return this.timeline.arrivals;
    },
    latestLine(): string {
      const e = this.timeline.items[0];
      if (!e) return "Nothing yet";
      const who = e.from === "me" ? "You" : e.fromName;
      return `${who} sent ${KIND_WORD[e.paste.paste_type]} · ${relativeTime(e.at, this.now)}`;
    },
    /** Per device on the rail: 0–4 lit steps of your newest paste still going to it. */
    railSteps(): Record<string, number> {
      const out: Record<string, number> = {};
      for (const [id, o] of Object.entries(outgoingFor(this.timeline.items, {}))) {
        out[id] = o.state === "failed" ? 0 : Math.min(3, Math.floor(o.progress * 4));
      }
      return out;
    },
    viewingFile(): ListedFilePaste | null {
      const p = this.viewing?.paste;
      return p && p.paste_type === "image" ? p : null;
    },
    viewingTime(): string {
      return this.viewing ? relativeTime(this.viewing.at, this.now) : "";
    },
    detentHeights(): Record<Detent, number> {
      const h = this.wrapH || FALLBACK.h;
      const mid = Math.round(Math.min(Math.max(h * 0.36, 190), 380, h - 340));
      return { peek: PEEK, mid: Math.max(PEEK + 40, mid), full: Math.max(PEEK, h - RAIL) };
    },
    /** The box the board is laid out in. Compact: the space above the sheet at its middle stop. */
    box(): { w: number; h: number } {
      const w = this.wrapW || FALLBACK.w;
      const h = this.wrapH || FALLBACK.h;
      if (this.expanded) return { w, h: Math.max(0, h - 52) };
      const base = this.alone ? (this.count ? PEEK : 0) : this.detentHeights.mid;
      return { w, h: Math.max(0, h - base) };
    },
    shown(): Detent {
      return this.alone || !this.count ? "peek" : this.detent;
    },
    tucked(): boolean {
      return !this.expanded && !this.alone && this.shown === "full";
    },
    layerStyle(): Record<string, string> {
      if (this.expanded || this.alone) return {};
      if (this.shown === "peek") return { transform: `translateY(${Math.round(((this.wrapH || FALLBACK.h) - PEEK - this.box.h) / 2)}px)` };
      return {};
    },
    sheetOffset(): number {
      if (this.dragY !== null) return this.dragY;
      return this.detentHeights.full - this.detentHeights[this.shown];
    },
    sheetStyle(): Record<string, string> {
      return { height: `${this.detentHeights.full}px`, transform: `translateY(${this.sheetOffset}px)` };
    },
  },
  watch: {
    count() {
      if (this.expanded && this.atBottom) this.$nextTick(() => this.toEnd());
      if (!this.expanded) this.$nextTick(() => (this.$refs.list as HTMLElement | undefined)?.scrollTo?.({ top: 0 }));
    },
    expanded() {
      this.$nextTick(() => {
        this.observe();
        this.toEnd();
      });
    },
    "session.state.room.status": {
      handler(status: string) {
        this.slowConnect = false;
        if (status === "connecting") this.after(1500, () => (this.slowConnect = this.session.state.room.status === "connecting"));
      },
      immediate: true,
    },
  },
  mounted() {
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === this.$refs.root) this.width = entry.contentRect.width;
          if (entry.target === this.$refs.wrap) {
            this.wrapW = entry.contentRect.width;
            this.wrapH = entry.contentRect.height;
          }
        }
      });
    } else {
      this.width = window.innerWidth;
    }
    this.observe();
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    document.addEventListener("keydown", this.onKey);
    this.$nextTick(() => this.toEnd());
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.clock) clearInterval(this.clock);
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener("keydown", this.onKey);
  },
  methods: {
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    observe() {
      this.observer?.disconnect();
      const root = this.$refs.root as HTMLElement | undefined;
      const wrap = this.$refs.wrap as HTMLElement | undefined;
      if (root) this.observer?.observe(root);
      if (wrap) this.observer?.observe(wrap);
    },
    onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (this.viewing) this.viewing = null;
      else if (this.showAdd) this.showAdd = false;
    },
    initial(name: string): string {
      return [...new Intl.Segmenter().segment(name.trim())][0]?.segment.toLocaleUpperCase() ?? "?";
    },
    pick(id: string) {
      this.recipient = id;
      this.recipientName = id === "everyone" ? "" : (this.names[id] ?? "");
    },
    say(text: string) {
      this.notice = text;
      this.after(4000, () => {
        if (this.notice === text) this.notice = "";
      });
    },
    /** The composer's `send`: one paste to the picked recipient, recorded in the timeline. */
    async sendPaste(paste: Paste): Promise<SendResult> {
      const connected = this.session.state.connected;
      const to = this.recipient;
      const peers = to === "everyone" ? this.devices.filter((d) => connected.includes(d.id)).map((d) => d.id) : [to];
      if (to !== "everyone" && !connected.includes(to)) return "no-peers";
      if (!peers.length) return "no-peers";
      this.timeline.addOwn(paste, to, peers);
      const result = await this.session.send(paste, undefined, {
        ...(to === "everyone" ? {} : { to }),
        onPeerProgress: (peerId, bytes, state) => this.timeline.progress(paste.id, peerId, bytes, state),
      });
      if (result !== "sent") this.timeline.failOwn(paste.id);
      return result;
    },
    /** Send again to the devices that didn't get it and are still connected. */
    async retry(entry: TimelineEntry) {
      const connected = this.session.state.connected;
      const failed = Object.entries(entry.delivery ?? {}).filter(([, d]) => d.state === "failed").map(([id]) => id);
      const targets = failed.filter((id) => connected.includes(id));
      if (!targets.length) {
        this.say(failed.some((id) => this.names[id]) ? "Not connected" : "Left the room");
        return;
      }
      const paste = toPaste(entry.paste);
      await Promise.all(
        targets.map(async (to) => {
          this.timeline.progress(entry.id, to, 0, "sending");
          const result = await this.session.send(paste, undefined, {
            to,
            onPeerProgress: (peerId, bytes, state) => this.timeline.progress(entry.id, peerId, bytes, state),
          });
          if (result !== "sent") this.timeline.progress(entry.id, to, 0, "failed");
        }),
      );
    },
    arrivalWord(a: Arrival): string {
      if (a.failed) return "FAILED";
      const p = a.size > 0 ? a.received / a.size : 0;
      return `RECEIVING ${Math.min(99, Math.floor(p * 100))}%`;
    },
    isGrouped(list: TimelineEntry[], i: number): boolean {
      const e = list[i];
      const prev = list[i - 1];
      if (!e || !prev) return false;
      return e.from === prev.from && Math.abs(e.at - prev.at) < 5 * 60_000;
    },
    onSent() {
      if (!this.expanded && this.detent === "full") this.detent = "mid";
      if (this.expanded) this.$nextTick(() => this.toEnd());
    },
    onScroll() {
      const el = this.$refs.list as HTMLElement | undefined;
      if (el) this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    },
    toEnd() {
      const el = this.$refs.list as HTMLElement | undefined;
      if (!el?.scrollTo) return;
      el.scrollTo({ top: this.expanded ? el.scrollHeight : 0 });
    },
    focusPaste(id: string) {
      if (!this.expanded && this.detent === "peek") this.detent = "mid";
      this.lit = id;
      this.$nextTick(() => {
        const el = (this.$refs.list as HTMLElement | undefined)?.querySelector(`[data-paste="${CSS.escape(id)}"]`);
        el?.scrollIntoView?.({ block: "nearest" });
      });
      this.after(1600, () => {
        if (this.lit === id) this.lit = null;
      });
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
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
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
.room {
  container: room / inline-size;
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  position: relative;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
}
.board-col {
  grid-column: 1;
  grid-row: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

/* ---------- Header ---------- */
.bar {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: var(--pd-size-bar, 56px);
  padding: calc(env(safe-area-inset-top) + 12px) calc(var(--pd-size-margin, 16px) - 8px) 4px var(--pd-size-margin, 16px);
  position: relative;
  z-index: 4;
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.eyebrow {
  font-family: var(--pd-font-display);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.words {
  margin: 0;
  font-size: 21px;
  line-height: 26px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* The words are joined by hyphens (copying gives the code), drawn as spaces. */
.sep {
  display: inline-block;
  width: 0.3em;
  color: transparent;
  user-select: all;
}
.status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  font-size: 11px;
  line-height: 18px;
  font-weight: 700;
  color: var(--pd-color-text-secondary);
}
.icon-btn {
  width: 44px;
  height: 44px;
  border: 0;
  background: none;
  display: grid;
  place-items: center;
  color: var(--pd-color-text);
  cursor: pointer;
  flex: none;
}
.icon-btn:hover {
  outline: 1px solid var(--pd-color-border);
  outline-offset: -1px;
}
.leave {
  min-height: 44px;
  padding: 0 12px;
  margin-left: 4px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-weight: 600;
  cursor: pointer;
}
.leave:hover {
  border-color: var(--pd-color-text);
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 var(--pd-size-margin, 16px) 4px;
  padding: 4px 12px;
  min-height: 44px;
  background: var(--pd-color-surface-sunken);
  border: 1px solid var(--pd-color-border);
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  position: relative;
  z-index: 4;
}
.link-btn {
  margin-left: auto;
  min-height: 36px;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  padding: 0 4px;
  white-space: nowrap;
}

/* ---------- Board area ---------- */
.wrap {
  flex: 1;
  min-height: 0;
  position: relative;
}
.layer {
  position: absolute;
  inset: 0;
  transform-origin: 50% 0;
  transition: transform var(--pd-motion-long, 300ms) var(--pd-motion-ease-standard, ease);
}
.layer.tucked {
  visibility: hidden;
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
  padding: 0 var(--pd-size-margin, 16px);
  overflow-x: auto;
  scrollbar-width: none;
  z-index: 2;
}
.tile {
  position: relative;
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-weight: 700;
  cursor: pointer;
}
.tile.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.tile.waiting {
  border-style: dashed;
}
.tile.bad {
  border-color: var(--pd-color-danger);
}
.tile-steps {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 3px;
  display: flex;
  gap: 2px;
}
.tile-steps i {
  flex: 1;
  height: 3px;
  background: var(--pd-color-border);
}
.tile-steps i.on {
  background: currentColor;
}

/* ---------- Sheet (compact) ---------- */
.sheet {
  --legend-bg: var(--pd-color-surface-overlay);
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-overlay);
  border-top: 1px solid var(--pd-color-border-strong);
  transition: transform var(--pd-motion-long, 300ms) var(--pd-motion-ease-enter, ease-out);
}
.sheet.dragging {
  transition: none;
}
.handle {
  flex: none;
  height: 68px;
  padding: 8px var(--pd-size-margin, 16px) 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.handle:focus-visible {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: -2px;
}
/* The grabber is a strip of edge pads (15). */
.grabber {
  align-self: center;
  width: 46px;
  height: 6px;
  margin-top: 4px;
  background: repeating-linear-gradient(90deg, var(--pd-color-text-muted) 0 6px, transparent 6px 10px);
}
.sheet-head {
  min-width: 0;
}
.count {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-weight: 700;
  padding: 0 6px;
  border: 1px solid var(--pd-color-border);
  color: var(--pd-color-text-secondary);
}
.latest {
  margin-left: auto;
  padding-left: 6px;
  font-size: var(--pd-type-footnote-size, 13px);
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
  gap: 8px;
  padding: 8px var(--pd-size-margin, 16px) 16px;
}
.item {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
.item.lit {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
.arrival {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  padding: 10px 14px;
  background: var(--pd-color-surface);
  border: 1px dashed var(--pd-color-border-strong);
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
}
.arr-name {
  font-weight: 600;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.arr-from {
  color: var(--pd-color-text-secondary);
  text-align: right;
}
.arr-meter {
  align-self: center;
}
.arr-word {
  letter-spacing: 0.04em;
  text-align: right;
}
.arrival.failed {
  border-color: var(--pd-color-danger);
}
.arrival.failed .arr-word {
  color: var(--pd-color-danger);
}
.composer-slot {
  grid-column: 1;
  grid-row: 2;
  position: relative;
  z-index: 6;
}
.expanded {
  grid-template-columns: minmax(0, 1fr) clamp(380px, 38%, 520px);
}
.expanded .board-col {
  grid-row: 1 / span 2;
}
.expanded .composer-slot {
  grid-column: 2;
  border-left: 1px solid var(--pd-color-border-strong);
}

/* ---------- Expanded ---------- */
.timeline-col {
  grid-column: 2;
  grid-row: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-bg);
  border-left: 1px solid var(--pd-color-border-strong);
}
.tl-head {
  padding: 16px var(--pd-size-margin, 16px);
}
.timeline-col .list > :first-child {
  margin-top: auto;
}
.expanded .bar {
  padding: 24px 24px 0 32px;
}
.expanded .words {
  font-size: calc(var(--pd-type-title-size, 22px) * 1.25);
  line-height: 1.2;
}

/* ---------- Overlays ---------- */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 15;
  background: var(--pd-color-scrim);
  display: grid;
  place-items: center;
  padding: 16px;
}
.dialog {
  position: relative;
  max-width: 420px;
  width: 100%;
  background: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
}
.dialog .close {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 1;
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 64px 16px 16px;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
}
.viewer-bar {
  position: absolute;
  top: env(safe-area-inset-top);
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  color: #fff;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.viewer-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.viewer-btn {
  width: 44px;
  height: 44px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  background: transparent;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}

@container room (max-width: 360px) {
  .latest {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .layer,
  .sheet {
    transition: none;
  }
}
</style>
