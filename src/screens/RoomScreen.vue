<template>
  <div ref="root" class="room" :class="[expanded ? 'expanded' : 'compact', { alone }]" data-test="room-screen">
    <section class="feed-room" aria-label="Room">
      <!-- Just the name and the one thing people do often here: add a device -->
      <header class="bar" data-test="room-header">
        <div class="title">
          <template v-if="nearby">
            <h1 class="words" data-test="nearby-title">Nearby</h1>
          </template>
          <h1 v-else class="words" :class="{ long: longName }" data-test="room-code" :title="words.join(' ')">
            <template v-for="(w, i) in words" :key="i"><span v-if="i" class="sep">-</span><span>{{ w }}</span></template>
          </h1>
        </div>
        <!-- Nearby: Auto-allow at the right end of the header -->
        <template v-if="nearby">
            <label class="auto" aria-describedby="auto-tip">
              <input type="checkbox" data-test="auto-allow" :checked="autoAllow" @change="setAutoAllow(($event.target as HTMLInputElement).checked)" />
              Auto-allow
              <span id="auto-tip" class="auto-tip" role="tooltip">Show what every device on this Wi-Fi sends without asking first. Devices you blocked stay hidden.</span>
            </label>
        </template>
        <!-- Phone: Settings and Leave room in a small menu (wide screens have them at the bottom of the rail) -->
        <div v-if="!expanded" class="menu-wrap">
          <button ref="menuBtn" type="button" class="icon-btn" aria-label="More" aria-haspopup="menu" :aria-expanded="menuOpen ? 'true' : 'false'"
            data-test="room-menu" @click="menuOpen = !menuOpen">
            <PIcon name="more" :size="20" />
          </button>
          <div v-if="menuOpen" class="menu-catch" @click="menuOpen = false"></div>
          <div v-if="menuOpen" class="menu" role="menu" data-test="room-menu-list">
            <button v-if="!pairing" type="button" role="menuitem" class="menu-item" data-test="menu-add-device" @click="menuOpen = false; openAdd()">
              <PIcon name="qr" :size="18" />Add device
            </button>
            <button type="button" role="menuitem" class="menu-item" data-test="open-settings" @click="menuAction('settings')">
              <PIcon name="settings" :size="18" />Settings
            </button>
            <button type="button" role="menuitem" class="menu-item" data-test="leave-room" @click="menuAction('leave')">
              <PIcon name="leave" :size="18" />{{ leaveLabel }}
            </button>
          </div>
        </div>
      </header>

      <!-- Phone: the board as one row under the header -->
      <RoomStrip v-if="!expanded" orientation="row" v-bind="stripProps" @pick="pick" @add="openAdd" @board="openBoard" />

      <div class="feed-body">
        <!-- Wide: the board as a rail beside the feed -->
        <aside v-if="expanded" class="rail-col pd-grid" aria-label="Devices">
          <RoomStrip orientation="column" :width="RAIL_INNER" v-bind="stripProps" @pick="pick" @add="openAdd" @board="openBoard" />
          <!-- App settings and leaving, apart from the devices: at the bottom of the rail -->
          <div class="rail-foot" data-test="rail-foot">
            <button type="button" class="foot-btn" data-test="open-settings" @click="$emit('settings')"><PIcon name="settings" :size="18" />Settings</button>
            <button type="button" class="foot-btn" data-test="leave-room" @click="$emit('leave')"><PIcon name="leave" :size="18" />{{ leaveLabel }}</button>
          </div>
        </aside>

        <div class="feed-main">
          <!-- Empty room: the pairing card sits where the feed will be -->
          <div v-if="pairing" class="pair-slot" data-test="room-pairing">
            <div class="pair-card">
              <NearbyHelp v-if="nearby" :name="deviceName" />
              <Pairing v-else :code="code" />
            </div>
          </div>

          <div v-else class="feed-view pd-circuit">
            <div ref="list" class="list" @scroll="onScroll">
              <!-- Nothing sent yet: the board fills the feed, so you see who is here and how they're linked -->
              <div v-if="feedEmpty" :ref="observeEmptyBoard" class="empty-board" data-test="empty-board">
                <RoomStage v-if="emptyBox.w > 0 && emptyBox.h > 0" :devices="devices" :self-name="deviceName" :self-kind="selfKind" :code="code"
                  :recipient="recipient" :items="timeline.items" :arrivals="timeline.arrivals" :width="emptyBox.w" :height="emptyBox.h"
                  :dense="!expanded" :offline="offline" @pick="pick" @focus="fromBoard" />
              </div>
              <p v-if="!count && !timeline.arrivals.length" class="item empty" data-test="empty-timeline">Paste or type below to send it to your other devices.</p>
              <div v-for="(e, i) in shownItems" :key="e.id" :data-paste="e.id" class="item" :class="{ lit: lit === e.id }">
                <PasteCard :entry="e" :names="names" :grouped="isGrouped(shownItems, i)" :now="now" :number="i + 1" :devices="Object.keys(names)" quiet-sent
                  @open="viewing = $event" @retry="retry" />
              </div>
              <!-- Nearby: a device you haven't allowed yet, and what it is waiting to show you -->
              <div v-for="r in requests" :key="`r-${r.from}`" class="item">
                <div class="request" data-test="nearby-request">
                  <p class="req-text"><b>{{ r.name }}</b> <span class="code" title="This device's code: check it matches before you allow">{{ r.code }}</span> wants to send you {{ r.count }} {{ r.count === 1 ? "thing" : "things" }}<span class="req-what">{{ r.what }}</span></p>
                  <div class="req-actions">
                    <button type="button" class="btn" data-test="block-sender" @click="blockSender(r.from)">Block</button>
                    <button type="button" class="btn primary" data-test="allow-sender" @click="allowSender(r.from)">Allow</button>
                  </div>
                </div>
              </div>
              <div v-for="a in shownArrivals" :key="`a-${a.id}`" class="item">
                <div class="arrival" :class="{ failed: a.failed }" data-test="arrival">
                  <span class="arr-name" :title="a.name">{{ middleOfName(a.name, 48) }}</span>
                  <span class="arr-from">{{ names[a.from] ?? "A device that left" }}</span>
                  <BoardMeter class="arr-meter" :used="a.received" :max="a.size" :label="`Receiving ${a.name}`" :text="arrivalWord(a)" :tone="a.failed ? 'danger' : 'info'" />
                  <span class="arr-word pd-readout">{{ arrivalWord(a) }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="composer-wrap">
            <InstallNudge v-if="showNudge" class="nudge-slot" :method="installer.state.method" :busy="installer.state.busy"
              @install="installFromNudge" @dismiss="dismissInstall" />
            <StatusToast :text="notice" data-test="room-notice" />
            <!-- One composer for both layouts, so the draft survives a resize or a reconnect -->
            <Composer v-if="showComposer" global class="composer-slot" :send="sendPaste" :blocked="blocked" :show-blocked="!roomDown" :status="composerStatus"
              :status-action="composerAction" :prefill="shared" @status-action="pick('everyone')" @sent="onSent" @prefilled="$emit('shared-taken')" />
          </div>
        </div>
      </div>
    </section>

    <!-- Status strip, shared with the event host: the room's state on the left, Try now when it's down -->
    <StatusStrip status-test="room-status" :wide="expanded" data-test="status-strip">
      <Led :state="led" data-test="room-led" /> <span class="st-text" :title="statusRest">{{ statusRest }}</span>
      <button v-if="offline" type="button" class="st-action" data-test="retry-now" @click="session.retryNow()">Try now</button>
      <button v-else-if="unreachable.length" type="button" class="st-action" data-test="retry-peers" @click="retryUnreachable">Try again</button>
    </StatusStrip>

    <div v-if="showAdd" class="scrim" @click.self="closeAdd">
      <div v-trap-focus class="dialog pd-cut" role="dialog" aria-modal="true" aria-label="Add a device" data-test="add-dialog">
        <MountHoles />
        <button ref="addClose" type="button" class="icon-btn close" aria-label="Close" @click="closeAdd"><PIcon name="x" :size="20" /></button>
        <NearbyHelp v-if="nearby" small :name="deviceName" :others="devices.length" />
        <Pairing v-else :code="code" small :others="devices.length" />
      </div>
    </div>

    <!-- Safari: how to add Paste Deck to the Home Screen or the Dock -->
    <div v-if="showInstall" class="scrim" @click.self="closeInstall">
      <div v-trap-focus class="dialog install-dialog pd-cut" role="dialog" aria-modal="true" aria-labelledby="install-title" data-test="install-dialog">
        <MountHoles />
        <button ref="installClose" type="button" class="icon-btn close" aria-label="Close" @click="closeInstall"><PIcon name="x" :size="20" /></button>
        <h2 id="install-title" class="install-title">{{ installer.state.method === "mac" ? "Add to Dock" : "Add to Home Screen" }}</h2>
        <InstallSteps :method="installer.state.method === 'mac' ? 'mac' : 'ios'" :room-link="roomLink" />
      </div>
    </div>

    <!-- The whole board: a panel on wide screens, a bottom sheet on phones -->
    <div v-if="showBoard" class="scrim board-scrim" @click.self="closeBoard">
      <section v-trap-focus class="board-sheet pd-pads pd-cut" :class="{ 'pd-cut-open-bottom': !expanded }" role="dialog" aria-modal="true" aria-label="The board" data-test="board-panel">
        <header class="board-head pd-legend">
          <b>Board</b>
          <button ref="boardClose" type="button" class="icon-btn" aria-label="Close" data-test="board-close" @click="closeBoard"><PIcon name="x" :size="20" /></button>
        </header>
        <div class="board-box" :style="{ width: `${boardBox.w}px`, height: `${boardBox.h}px` }">
          <RoomStage :devices="devices" :self-name="deviceName" :self-kind="selfKind" :code="code" :recipient="recipient" :items="timeline.items"
            :arrivals="timeline.arrivals" :width="boardBox.w" :height="boardBox.h" :dense="!expanded" :offline="offline"
            @pick="pick" @focus="fromBoard" />
        </div>
      </section>
    </div>

    <div v-if="viewingFile" v-trap-focus class="viewer" role="dialog" aria-label="Image viewer" data-test="viewer" @click.self="viewing = null">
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
 * The room, feed first: header (the room's name as words and Add device; on phones a
 * small menu with Settings and Leave room), the feed on a faint circuit board (oldest
 * first, pinned to the end) with the composer under it, a status strip along the bottom
 * (shared with the event host, with Try now when the room is down), and the board shrunk beside it:
 * a rail on the left from 840 px, a one-row strip under the header below that
 * (RoomStrip: who is here, the recipient radiogroup, each link's health). The
 * whole board (RoomStage) opens as a panel (wide) or a bottom sheet (phone).
 * An empty room shows the pairing card where the feed will be.
 *
 * Props: `code`, `session` (RoomSession), `timeline` (the store; App feeds it
 * received pastes and arrivals), `deviceName`, `canPost`. Emits `leave` and `settings`.
 * Sending records your own entry (timeline.addOwn) and feeds each device's progress
 * into it (timeline.progress / failOwn).
 */
import { defineComponent, type PropType } from "vue";
import { canResend } from "../ui/delivery";
import { trapFocus } from "../ui/trapFocus";
import { middleOfName } from "../pastes/fileName";
import { phraseLink, phraseWords } from "../../shared/phrase";
import PIcon from "../ui/PIcon.vue";
import PasteCard from "../ui/PasteCard.vue";
import Composer from "../ui/Composer.vue";
import Pairing from "../ui/Pairing.vue";
import NearbyHelp from "./room/NearbyHelp.vue";
import { nearbyCode, readAutoAllow, saveAutoAllow } from "../room/nearby";
import RoomStage from "./room/RoomStage.vue";
import RoomStrip from "./room/RoomStrip.vue";
import BoardMeter from "../ui/board/BoardMeter.vue";
import Led, { type LedState } from "../ui/board/Led.vue";
import MountHoles from "../ui/board/MountHoles.vue";
import StatusToast from "../ui/board/StatusToast.vue";
import StatusStrip from "../ui/StatusStrip.vue";
import InstallNudge from "../pwa/InstallNudge.vue";
import InstallSteps from "../pwa/InstallSteps.vue";
import { appInstaller } from "../pwa/installer";
import { dismissNudge, readNudge, shouldNudge } from "../pwa/install";
import type { Shared } from "../pwa/share";
import { pad } from "../ui/board/readout";
import { relativeTime } from "../ui/delivery";
import { devicesOf, statusLine, type StageDevice } from "./room/roomModel";
import { guessDeviceKind } from "../room/device";
import type { DeviceKind } from "../../shared/signaling";
import type { ListedFilePaste, ListedPaste, Paste, SendResult } from "../pastes/types";
import type { RoomSession } from "../room/session";
import type { Timeline } from "../timeline/timeline";
import type { Arrival, TimelineEntry } from "../timeline/types";

/** The wide layout's rail column, and the width its drawing gets inside the padding. */
const RAIL_COL = 280;
const RAIL_INNER = RAIL_COL - 32;
/** Used until the layout has been measured (and in tests, where nothing is). */
const FALLBACK = { w: 1024, h: 720 };

/** Each room screen's empty-feed board slot, kept out of Vue's reactivity (it is only compared). */
const emptySlots = new WeakMap<object, HTMLElement | null>();

/** A listed paste as it goes over the wire: without this device's blob URL. */
function toPaste(p: ListedPaste): Paste {
  if (!("file_url" in p)) return p;
  const { file_url, ...rest } = p;
  void file_url;
  return rest;
}

/** "· text, a photo": what kinds of thing a device is waiting to show you. */
function whatIsWaiting(entries: TimelineEntry[]): string {
  const kinds = new Set(entries.map((e) => e.paste.paste_type));
  const words = [...kinds].map((k) => (k === "image" ? "a photo" : k === "file" ? "a file" : "text"));
  return words.length ? ` · ${words.join(", ")}` : "";
}

export default defineComponent({
  directives: { trapFocus },
  components: { BoardMeter, Composer, InstallNudge, InstallSteps, Led, MountHoles, NearbyHelp, PIcon, PasteCard, Pairing, RoomStage, RoomStrip, StatusStrip, StatusToast },
  props: {
    code: { type: String, required: true },
    /** Nearby: the devices on this network, not a named room. Their pastes wait until you allow each device. */
    nearby: { type: Boolean, default: false },
    session: { type: Object as PropType<RoomSession>, required: true },
    timeline: { type: Object as PropType<Timeline>, required: true },
    deviceName: { type: String, required: true },
    canPost: { type: Boolean, default: true },
    /** Text and files shared from another app, for the composer. */
    shared: { type: Object as PropType<Shared | null>, default: null },
  },
  emits: ["leave", "settings", "shared-taken"],
  setup: () => ({ RAIL_INNER, installer: appInstaller() }),
  data: () => ({
    width: 0,
    height: 0,
    now: Date.now(),
    showAdd: false,
    showBoard: false,
    /** The control that opened the add dialog or the board, to give focus back to. */
    opener: null as HTMLElement | null,
    viewing: null as TimelineEntry | null,
    lit: null as string | null,
    atBottom: true,
    recipient: "everyone",
    /** The picked device's name, kept in case it leaves. */
    recipientName: "",
    notice: "",
    /** Suggest installing (after the first paste), unless turned down lately or installed. */
    nudgeAllowed: shouldNudge(readNudge(), Date.now()),
    /** The suggestion may show: set only as a paste joins the feed, so it never pops in (and moves the feed) on its own. */
    nudgeReady: false,
    /** The Safari steps dialog. */
    showInstall: false,
    /** Nearby: devices whose pastes you allowed, and devices you blocked (for as long as Nearby is open). */
    trusted: [] as string[],
    refused: [] as string[],
    /** Nearby: show every device's pastes without asking (remembered on this device). */
    autoAllow: readAutoAllow(),
    /** Phone: the small menu with Settings and Leave room. */
    menuOpen: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
    clock: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
    /** Watches the empty feed's board slot, to size the board drawn in it. */
    emptyObserver: null as ResizeObserver | null,
    emptyBox: { w: 0, h: 0 },
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    words(): string[] {
      return phraseWords(this.code);
    },
    /** Past about 32 characters the name is set smaller, so even six long words fit a phone. */
    longName(): boolean {
      return this.words.join(" ").length > 32;
    },
    devices(): StageDevice[] {
      const s = this.session.state;
      return devicesOf(s.room.peers, s.connected, s.relayed, s.unreachable);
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
    /** Nothing in the feed yet, and no Nearby request waiting: the board takes its place. */
    feedEmpty(): boolean {
      return !this.count && !this.timeline.arrivals.length && !this.requests.length;
    },
    showNudge(): boolean {
      // Only once something shows: in Nearby, a paste still waiting for Allow doesn't count.
      return this.nudgeReady && this.nudgeAllowed && this.installer.state.method !== "none";
    },
    roomLink(): string {
      return phraseLink(location.origin, this.code);
    },
    /** Empty room: the pairing card takes the feed's place until a device joins or a paste lands. */
    pairing(): boolean {
      return this.alone && !this.count && !this.timeline.arrivals.length;
    },
    /** What kind of device this is, guessed from the browser as the room is told. */
    selfKind(): DeviceKind {
      return guessDeviceKind(globalThis.navigator?.userAgent ?? "");
    },
    stripProps(): { devices: StageDevice[]; selfName: string; selfKind: DeviceKind; recipient: string; items: TimelineEntry[]; arrivals: Arrival[]; offline: boolean; listening: boolean; selfCode: string} {
      // Nearby: a device you haven't allowed shows no activity on the board either.
      const items = this.nearby ? this.timeline.items.filter((e) => this.shows(e.from)) : this.timeline.items;
      return { devices: this.devices, selfName: this.deviceName, selfKind: this.selfKind, recipient: this.recipient, items, arrivals: this.shownArrivals, offline: this.offline, listening: this.nearby, selfCode: this.nearby ? this.selfCode : "" };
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
    /** Devices in the room the mesh gave up linking to. */
    unreachable(): StageDevice[] {
      return this.devices.filter((d) => d.link === "cant-connect");
    },
    offline(): boolean {
      const s = this.session.state.room.status;
      return s === "reconnecting" || s === "refused";
    },
    showComposer(): boolean {
      const s = this.session.state.room.status;
      return s !== "full" && s !== "closed";
    },
    recipientGone(): boolean {
      return this.recipient !== "everyone" && !this.devices.some((d) => d.id === this.recipient);
    },
    /** The room connection itself is down: the status strip at the bottom already says so, not the composer. */
    roomDown(): boolean {
      return this.session.state.room.status !== "connected";
    },
    blocked(): string | null {
      const room = this.session.state.room;
      if (room.status === "connecting") return "Connecting";
      // Direct links don't need the room once they are up: keep sending over them meanwhile.
      if (room.status === "reconnecting" && !this.session.state.connected.length) return "Reconnecting";
      if (room.status !== "connected" && room.status !== "reconnecting") return "Not connected";
      if (!this.canPost) return "Not connected";
      if (this.alone) return "No one else here";
      if (this.recipientGone) return `${this.recipientName || "That device"} left`;
      const connected = this.session.state.connected;
      if (this.recipient !== "everyone") {
        if (connected.includes(this.recipient)) return null;
        const cant = this.unreachable.some((d) => d.id === this.recipient);
        return `${cant ? "Can't reach" : "Connecting to"} ${this.recipientName}`;
      }
      if (!this.devices.some((d) => connected.includes(d.id))) {
        const linking = this.devices.filter((d) => d.link === "connecting");
        const [verb, list] = linking.length ? ["Connecting to", linking] : ["Can't reach", this.devices];
        return list.length === 1 ? `${verb} ${list[0]!.name}` : `${verb} ${list.length} devices`;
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
    oldestFirst(): TimelineEntry[] {
      return [...this.timeline.items].reverse();
    },
    /** What the feed shows: in Nearby, only your own pastes and those from devices you allowed. */
    shownItems(): TimelineEntry[] {
      return this.nearby ? this.oldestFirst.filter((e) => this.shows(e.from)) : this.oldestFirst;
    },
    shownArrivals(): Arrival[] {
      return this.nearby ? this.timeline.arrivals.filter((a) => this.shows(a.from)) : this.timeline.arrivals;
    },
    /** Nearby: one request per device that sent something you haven't allowed or blocked yet. */
    /** Nearby: this device's code, to compare with what the others see. */
    selfCode(): string {
      const id = this.session.state.room.selfId;
      return this.nearby && id ? nearbyCode(id) : "";
    },
    requests(): Array<{ from: string; name: string; code: string; count: number; what: string }> {
      if (!this.nearby) return [];
      const waiting = new Map<string, TimelineEntry[]>();
      for (const e of this.oldestFirst) {
        if (this.autoAllow || e.from === "me" || this.trusted.includes(e.from) || this.refused.includes(e.from)) continue;
        waiting.set(e.from, [...(waiting.get(e.from) ?? []), e]);
      }
      return [...waiting].map(([from, entries]) => ({
        from,
        name: this.names[from] ?? entries[0]?.fromName ?? "A device",
        // Anyone can pick any name; the id comes from a key only that device holds.
        code: nearbyCode(from),
        count: entries.length,
        what: whatIsWaiting(entries),
      }));
    },
    leaveLabel(): string {
      return this.nearby ? "Leave Nearby" : "Leave room";
    },
    viewingFile(): ListedFilePaste | null {
      const p = this.viewing?.paste;
      return p && p.paste_type === "image" ? p : null;
    },
    viewingTime(): string {
      return this.viewing ? relativeTime(this.viewing.at, this.now) : "";
    },
    /** The whole board's drawing: a panel up to 820 × 540 (wide), or a sheet two thirds of the screen tall (phone). */
    boardBox(): { w: number; h: number } {
      const w = this.width || FALLBACK.w;
      const h = this.height || FALLBACK.h;
      if (this.expanded) return { w: Math.max(0, Math.min(w - 64, 820)), h: Math.max(0, Math.min(h - 140, 540)) };
      return { w, h: Math.max(0, Math.round(Math.min(h * 0.66, 560)) - 52) };
    },
  },
  watch: {
    "shownItems.length"(count: number, before: number) {
      if (count > before && this.installer.state.method !== "none") this.nudgeReady = true;
    },
    "installer.state.outcome"(outcome: string | null) {
      if (outcome === "installed") {
        this.nudgeAllowed = false;
        this.say("Installed. Open Paste Deck from your home screen or apps.");
      } else if (outcome === "failed") this.say("Couldn't install. Try from the browser's menu.");
    },
    count() {
      if (this.atBottom) this.$nextTick(() => this.toEnd());
    },
    pairing(now: boolean) {
      if (!now) this.$nextTick(() => this.toEnd());
    },
    expanded(now: boolean) {
      if (now) this.menuOpen = false;
      this.$nextTick(() => this.toEnd());
    },
  },
  mounted() {
    // Measure now, before the first paint, so a wide screen never shows the phone layout first.
    const box = (this.$refs.root as HTMLElement | undefined)?.getBoundingClientRect();
    if (box?.width) {
      this.width = box.width;
      this.height = box.height;
    }
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          this.width = entry.contentRect.width;
          this.height = entry.contentRect.height;
        }
      });
      const root = this.$refs.root as HTMLElement | undefined;
      if (root) this.observer.observe(root);
    } else {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
    }
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    document.addEventListener("keydown", this.onKey);
    this.$nextTick(() => this.toEnd());
  },
  beforeUnmount() {
    this.observer?.disconnect();
    this.emptyObserver?.disconnect();
    if (this.clock) clearInterval(this.clock);
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener("keydown", this.onKey);
  },
  methods: {
    middleOfName,
    /** The empty feed's board slot came or went: size the board to it (a phone-sized guess where it can't be measured). */
    observeEmptyBoard(el: unknown) {
      // Called on every render: act only when the slot itself comes or goes.
      const slot = el instanceof HTMLElement ? el : null;
      if (slot === emptySlots.get(this)) return;
      emptySlots.set(this, slot);
      this.emptyObserver?.disconnect();
      this.emptyObserver = null;
      if (!slot) return;
      if (typeof ResizeObserver === "undefined") {
        this.emptyBox = { w: 360, h: 280 };
        return;
      }
      this.emptyObserver = new ResizeObserver((entries) => {
        for (const entry of entries) this.emptyBox = { w: Math.floor(entry.contentRect.width), h: Math.floor(entry.contentRect.height) };
      });
      this.emptyObserver.observe(slot);
    },
    /** Nearby: whether to show what this device sent (always, outside Nearby). */
    shows(from: string): boolean {
      if (!this.nearby || from === "me") return true;
      return this.autoAllow ? !this.refused.includes(from) : this.trusted.includes(from);
    },
    setAutoAllow(on: boolean) {
      this.autoAllow = on;
      saveAutoAllow(on);
    },
    allowSender(from: string) {
      if (!this.trusted.includes(from)) this.trusted.push(from);
    },
    blockSender(from: string) {
      if (!this.refused.includes(from)) this.refused.push(from);
    },
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    /** Escape closes the top-most thing that is open, from anywhere. */
    onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (this.viewing) this.viewing = null;
      else if (this.showInstall) this.closeInstall();
      else if (this.showBoard) this.closeBoard();
      else if (this.showAdd) this.closeAdd();
      else if (this.menuOpen) {
        this.menuOpen = false;
        (this.$refs.menuBtn as HTMLElement | undefined)?.focus();
      }
    },
    /** Phone menu: close it, then do what was picked. */
    menuAction(what: "settings" | "leave") {
      this.menuOpen = false;
      if (what === "settings") this.$emit("settings");
      else this.$emit("leave");
    },
    remember() {
      this.opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    },
    /** Give focus back to whatever opened the dialog (or the same control, if the layout swapped it). */
    restore(fallback: string) {
      const opener = this.opener;
      this.opener = null;
      this.$nextTick(() => {
        if (opener?.isConnected) opener.focus();
        else (this.$el as HTMLElement).querySelector<HTMLElement>(fallback)?.focus();
      });
    },
    openAdd() {
      this.remember();
      this.showAdd = true;
      this.$nextTick(() => (this.$refs.addClose as HTMLElement | undefined)?.focus());
    },
    closeAdd() {
      this.showAdd = false;
      this.restore("[data-test=add-device]");
    },
    /** Straight from the click: the browser's install dialog needs it. */
    async installFromNudge() {
      const result = await this.installer.install();
      if (result === "steps") {
        this.remember();
        this.showInstall = true;
        this.$nextTick(() => (this.$refs.installClose as HTMLElement | undefined)?.focus());
      } else if (result === "dismissed") this.dismissInstall();
    },
    dismissInstall() {
      dismissNudge();
      this.nudgeAllowed = false;
    },
    closeInstall() {
      this.showInstall = false;
      this.restore("[data-test=composer-text]");
    },
    openBoard() {
      this.remember();
      this.showBoard = true;
      this.$nextTick(() => (this.$refs.boardClose as HTMLElement | undefined)?.focus());
    },
    closeBoard() {
      this.showBoard = false;
      this.restore("[data-test=open-board]");
    },
    /** A marker on the full board was tapped: close it and show that paste in the feed. */
    fromBoard(id: string) {
      this.closeBoard();
      this.focusPaste(id);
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
        onPeerProgress: (peerId, bytes, state, reason) => this.timeline.progress(paste.id, peerId, bytes, state, reason),
      });
      if (result !== "sent") this.timeline.failOwn(paste.id);
      return result;
    },
    /** Send again to the devices that didn't get it and are still connected. */
    /** Try again to link to every device the mesh gave up on. */
    retryUnreachable() {
      for (const d of this.unreachable) this.session.retryPeer(d.id);
    },
    async retry(entry: TimelineEntry) {
      const connected = this.session.state.connected;
      const failed = Object.entries(entry.delivery ?? {}).filter(([, d]) => canResend(d)).map(([id]) => id);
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
            onPeerProgress: (peerId, bytes, state, reason) => this.timeline.progress(entry.id, peerId, bytes, state, reason),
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
    /** Name the sender only when it changes (for your own pastes: or where they went). */
    isGrouped(list: TimelineEntry[], i: number): boolean {
      const e = list[i];
      const prev = list[i - 1];
      if (!e || !prev) return false;
      return e.from === prev.from && (e.from !== "me" || e.to === prev.to);
    },
    onSent() {
      this.$nextTick(() => this.toEnd());
    },
    onScroll() {
      const el = this.$refs.list as HTMLElement | undefined;
      if (el) this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    },
    toEnd() {
      const el = this.$refs.list as HTMLElement | undefined;
      el?.scrollTo?.({ top: el.scrollHeight });
    },
    focusPaste(id: string) {
      this.lit = id;
      this.$nextTick(() => {
        const el = (this.$refs.list as HTMLElement | undefined)?.querySelector(`[data-paste="${CSS.escape(id)}"]`);
        el?.scrollIntoView?.({ block: "nearest" });
      });
      this.after(1600, () => {
        if (this.lit === id) this.lit = null;
      });
    },
  },
});
</script>

<style scoped>
.room {
  height: 100%;
  display: flex;
  /* The room above, the status strip along the bottom */
  flex-direction: column;
  position: relative;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
}
.feed-room {
  flex: 1;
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
/* Nearby: a device waiting for you to allow it */
.request {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px dashed var(--pd-color-border-strong);
  background: var(--pd-color-surface);
}
.req-text {
  margin: 0;
  min-width: 0;
}
.auto {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  font-family: var(--pd-font-display);
  font-size: 12px;
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  cursor: pointer;
}
.code {
  font-family: var(--pd-font-mono);
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
.req-what {
  color: var(--pd-color-text-secondary);
}
.req-actions {
  display: flex;
  gap: 8px;
}
/* Allow isn't what Enter does here, so it doesn't show the ↵ hint primary keys carry. */
.req-actions .btn.btn.primary::after {
  content: none;
}
.req-actions .btn {
  min-height: 40px;
  padding: 0 16px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
/* The name wraps (up to two lines) rather than losing its last words */
.words {
  margin: 0;
  font-size: 21px;
  line-height: 26px;
  font-weight: 700;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
}
/* Long names (up to six words, 80 characters): smaller, and three lines on a phone */
.words.long {
  font-size: 17px;
  line-height: 22px;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}
/* The words are joined by hyphens (copying gives the code), drawn as spaces. The hyphen takes no
   width and the gap sits after the word before it, so a wrapped line starts flush, not indented. */
.sep {
  font-size: 0;
  color: transparent;
  user-select: all;
}
.words > span:has(+ .sep) {
  margin-right: 0.3em;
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
/* Phone: the small menu under the ⋯ button */
.menu-wrap {
  position: relative;
  flex: none;
}
.menu-catch {
  position: fixed;
  inset: 0;
  z-index: 9;
}
.menu {
  position: absolute;
  top: 100%;
  right: 4px;
  z-index: 10;
  min-width: 180px;
  display: flex;
  flex-direction: column;
  padding: 4px;
  background: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}
.menu-item:focus-visible {
  background: var(--pd-color-surface-sunken);
}
/* Pressed: the same feedback for a finger, the moment it lands */
.menu-item:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .menu-item:hover {
    background: var(--pd-color-surface-sunken);
  }
}
@media (hover: hover) and (pointer: fine) {
  .icon-btn:hover {
    outline: 1px solid var(--pd-color-border);
    outline-offset: -1px;
  }
}

/* ---------- Feed first ---------- */
.feed-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.rail-col {
  width: 280px;
  flex: none;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 16px 24px;
  border-right: 1px solid var(--pd-color-border-strong);
  scrollbar-width: thin;
}
/* Settings and Leave room, at the bottom of the rail */
.rail-foot {
  margin-top: auto;
  padding-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.foot-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 10px;
  border: 1px solid transparent;
  background: none;
  color: var(--pd-color-text-secondary);
  font-family: var(--pd-font-display);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.foot-btn:active {
  color: var(--pd-color-text);
  border-color: var(--pd-color-border);
}
@media (hover: hover) and (pointer: fine) {
  .foot-btn:hover {
    color: var(--pd-color-text);
    border-color: var(--pd-color-border);
  }
}
.feed-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
.feed-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.pair-slot {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  padding: 16px var(--pd-size-margin, 16px);
}
.pair-card {
  position: relative;
  margin: auto;
  width: 100%;
  max-width: 720px;
  padding-top: 20px;
}
.pair-ref {
  position: absolute;
  top: 8px;
  left: 28px;
  font-family: var(--pd-font-mono);
  font-size: 9px;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-muted);
}
.composer-wrap {
  flex: none;
  position: relative;
  width: 100%;
}
/* The toast sits on the composer's top edge, over the end of the feed. */
.composer-wrap :deep(.toast-host) {
  bottom: 100%;
}
/* The composer spans the whole feed area, edge to edge, on every screen; the strip below takes the home indicator. */
.composer-wrap :deep(.composer) {
  padding-bottom: 8px;
}
.expanded .composer-wrap :deep(.composer) {
  padding-left: 24px;
  padding-right: 24px;
}
/* The board in an empty feed: fills the space above the hint, never so small it can't be read. */
.empty-board {
  flex: 1;
  min-height: 240px;
  width: 100%;
  max-width: 820px;
  margin-inline: auto;
  overflow: hidden;
}
.empty-board + .empty {
  margin-top: 0;
}
.empty {
  margin-block: auto 8px;
  text-align: center;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  /* Room between pastes; PasteCard pulls a run from the same device closer (12px) */
  gap: 24px;
  padding: 16px var(--pd-size-margin, 16px) 24px;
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
  grid-template-columns: minmax(0, 1fr) minmax(0, max-content);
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
  max-width: 40vw;
  color: var(--pd-color-text-secondary);
  text-align: right;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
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
.list > :first-child {
  margin-top: auto;
}
.expanded .bar {
  padding: 20px 24px 14px 32px;
  border-bottom: 1px solid var(--pd-color-border-strong);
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
  background-color: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
}
.install-dialog {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 24px 20px 20px;
}
.install-title {
  margin: 0;
  padding-right: 40px;
  font-family: var(--pd-font-display);
  font-size: 18px;
}
.nudge-slot {
  margin: 0 var(--pd-size-margin, 16px) 8px;
}
.dialog .close {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 1;
}
.board-scrim {
  padding: 24px;
}
.compact .board-scrim {
  place-items: end stretch;
  padding: 0;
}
.board-sheet {
  --legend-bg: var(--pd-color-bg);
  position: relative;
  display: flex;
  flex-direction: column;
  background-color: var(--pd-color-bg);
  border: 1px solid var(--pd-color-border-strong);
  animation: drop-in var(--pd-motion-medium, 200ms) var(--pd-motion-ease-enter, ease-out);
}
.compact .board-sheet {
  border-width: 1px 0 0;
  padding-bottom: env(safe-area-inset-bottom);
  animation-name: rise;
}
.board-head {
  height: 52px;
  padding: 0 4px 0 0;
  justify-content: space-between;
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.board-head::before {
  right: 52px;
}
.board-box {
  position: relative;
  overflow: hidden;
}
@keyframes drop-in {
  from {
    transform: translateY(-8px);
    opacity: 0;
  }
}
@keyframes rise {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  /* Clear of the bar, the notch and the home indicator */
  padding: calc(64px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) calc(16px + env(safe-area-inset-bottom, 0px))
    calc(16px + env(safe-area-inset-left, 0px));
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

@media (prefers-reduced-motion: reduce) {
  .board-sheet {
    animation: none;
  }
}
/* Room names show each word capitalised; links and storage keep them lower case */
.words {
  text-transform: capitalize;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.auto:active {
  border-color: var(--pd-color-text-secondary);
}
@media (hover: hover) and (pointer: fine) {
  .auto:hover {
    border-color: var(--pd-color-text-secondary);
  }
}
/* What Auto-allow does: shown on hover or keyboard focus */
.auto-tip {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 10;
  width: 240px;
  padding: 10px 12px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-raised, var(--pd-color-surface));
  color: var(--pd-color-text);
  font-family: var(--pd-font-body, inherit);
  font-size: 13px;
  font-weight: 400;
  line-height: 18px;
  visibility: hidden;
}
.auto:focus-within .auto-tip {
  visibility: visible;
}
@media (hover: hover) and (pointer: fine) {
  .auto:hover .auto-tip {
    visibility: visible;
  }
}
</style>
