<template>
  <div ref="stage" class="stage" :class="{ expanded, empty, offline: !!room.banner, crowded }" :style="stageVars"
    @keydown.esc="relayOpen = null">
    <!-- The table top: drawn once, only seats, lines and cards change on it -->
    <div class="felt" :style="feltStyle" aria-hidden="true">
      <span class="felt-line"></span>
    </div>
    <span v-if="spot" class="spot" :style="spot" aria-hidden="true"></span>

    <svg class="lines" :viewBox="`0 0 ${w} ${h}`" :width="w" :height="h" aria-hidden="true">
      <path v-for="l in idleLines" :key="l.key" :d="l.d" class="idle" :class="{ aim: l.aim, unknown: l.unknown }" />
      <g v-for="l in activeLines" :key="l.key" class="active" :class="[`is-${l.tone}`, { fading: l.fading }]">
        <path :d="l.d" class="track" pathLength="1" />
        <path :d="l.d" class="glow" pathLength="1" :style="{ strokeDasharray: `${l.progress} 1` }" />
        <path :d="l.d" class="fill" pathLength="1" :style="{ strokeDasharray: `${l.progress} 1` }" />
      </g>
      <rect v-for="r in relayMarks" :key="r.key" class="diamond" :x="r.x - 5" :y="r.y - 5" width="10" height="10" rx="1.5"
        :transform="`rotate(45 ${r.x} ${r.y})`" />
    </svg>

    <!-- Relay points: tapping one says what a relay is -->
    <button v-for="r in relayLabels" :key="r.key" type="button" class="relay" :style="at(r.x, r.y)"
      :aria-label="`${r.name}: relayed, still encrypted end to end. What does this mean?`" @click="relayOpen = r.deviceId">
      <span class="relay-hit"></span>
      <span v-if="!crowded" class="relay-tag"><PIcon name="lock" :size="11" /> Relayed</span>
    </button>

    <!-- Empty table: the pairing view lies in the centre (§3.7) -->
    <div v-if="empty" class="pairing" :style="{ ...at(centre.x, centre.y), '--qr': `${qrSize}px` }">
      <div class="qr-wrap">
        <span class="ripple" aria-hidden="true"></span>
        <span class="ripple r2" aria-hidden="true"></span>
        <div class="qr" role="img" :aria-label="`QR code to join ${words.join(' ')}`" v-html="qrSvg"></div>
      </div>
      <p class="words" :aria-label="words.join(' ')">
        <span v-for="word in words" :key="word">{{ word }}</span>
      </p>
      <p class="wait-title" role="status">Waiting for another device</p>
      <p class="wait-body">Scan this code with the other device's camera, or type these four words in Paste Deck there.</p>
      <div class="pair-actions">
        <button type="button" class="pill-btn" @click="copyWords">{{ copied ? "Copied" : "Copy words" }}</button>
        <button type="button" class="pill-btn quiet">Share link</button>
      </div>
    </div>

    <!-- Piles: what was exchanged with each seat -->
    <button v-for="p in piles" :key="p.key" type="button" class="pile" :class="{ on: highlight === p.id }"
      :style="at(p.x, p.y)" :aria-label="p.aria" @click="$emit('pile', p.id)">
      <span v-for="(c, i) in p.cards" :key="c.id" class="back" :class="c.tone"
        :style="{ '--hue': String(c.hue), rotate: `${c.rot}deg`, translate: `${(i - (p.cards.length - 1) / 2) * 5}px ${-i * 2}px` }"></span>
      <b class="count" :class="{ bump: p.bump }">{{ p.count }}</b>
    </button>

    <!-- Seats: the drawing is a picture of this list -->
    <TransitionGroup tag="div" name="seat" class="seats" role="radiogroup" aria-label="Send to">
      <button v-if="!empty" key="everyone" type="button" role="radio" class="centre" :aria-checked="room.recipient === 'everyone'"
        :class="{ on: room.recipient === 'everyone', over: dragOver === 'everyone' }" :style="at(centre.x, centre.y)"
        :aria-label="centreLabel" @click="pick('everyone')" @dragover.prevent="dragOver = 'everyone'"
        @dragleave="dragOver = null" @drop.prevent="dropOn('everyone', $event)">
        <span class="medallion"><PIcon name="users" :size="expanded ? 22 : 18" /></span>
        <span class="centre-label">Everyone</span>
      </button>
      <button v-for="s in seats" :key="s.device.id" type="button" role="radio" class="seat"
        :class="[`link-${s.device.link}`, { on: s.selected, over: dragOver === s.device.id, above: s.above }]"
        :aria-checked="s.selected" :aria-label="s.aria" :style="at(s.x, s.y)" @click="pick(s.device.id)"
        @dragover.prevent="dragOver = s.device.id" @dragleave="dragOver = null" @drop.prevent="dropOn(s.device.id, $event)">
        <span v-if="s.selected" class="halo" aria-hidden="true"></span>
        <span v-if="s.flash" :key="s.flash" class="flash-ring" aria-hidden="true"></span>
        <PAvatar :device="s.device" :size="seatSize" :ring="s.ring" :progress="s.progress" :selected="s.selected" show-kind />
        <span v-if="s.name || s.state" class="seat-text">
          <span v-if="s.name" class="seat-name">{{ s.name }}</span>
          <span v-if="s.state" class="seat-state" :class="`tone-${s.tone}`">{{ s.state }}</span>
        </span>
      </button>
    </TransitionGroup>

    <!-- Your seat, the hand's stand-in -->
    <div class="seat me" :style="at(mePos.x, mePos.y)" :aria-label="`${room.me.name}, this device`" role="img">
      <PAvatar :device="room.me" :size="seatSize" :ring="meRing" :progress="meProgress" />
      <span class="seat-text"><span class="seat-name">You</span></span>
    </div>

    <!-- Cards in flight -->
    <TransitionGroup tag="div" name="card" class="cards">
      <component :is="c.failed ? 'button' : 'span'" v-for="c in flights" :key="c.key" class="card"
        :type="c.failed ? 'button' : undefined" :class="[`tone-${c.tone}`, `phase-${c.phase}`]"
        :style="cardStyle(c)" :aria-hidden="c.failed ? undefined : 'true'"
        :aria-label="c.failed ? c.label : undefined" :title="c.failed ? c.label : undefined" @click="c.failed && retryCard(c)">
        <PIcon :name="c.icon" :size="expanded ? 18 : 14" />
        <b v-if="c.count > 1" class="card-count">{{ c.count }}</b>
      </component>
    </TransitionGroup>


    <!-- What a relay means -->
    <template v-if="relayOpen">
      <button type="button" class="scrim" aria-label="Close" @click="relayOpen = null"></button>
      <div class="pop" role="dialog" aria-labelledby="relay-title">
        <p id="relay-title" class="pop-title"><PIcon name="lock" :size="16" /> {{ relayName }} is relayed</p>
        <p class="pop-body">Connected through a relay because a direct connection wasn't possible on this network. Still private: it's encrypted end to end.</p>
        <button type="button" class="pill-btn" @click="relayOpen = null">OK</button>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import QRCode from "qrcode";
import PAvatar, { type Ring } from "../../parts/PAvatar.vue";
import PIcon from "../../parts/PIcon.vue";
import type { IconName } from "../../parts/icons";
import { retry, send, setRecipient, type Delivery, type Device, type PasteKind, type ProtoFile, type ProtoPaste, type Room } from "../../mock";
import { onRim, route, seatAngles, tableBox, tilt, toward, truncate, type Pt, type Route, type TableBox } from "./geometry";

/** How long an arrived card stays visible while it drops into a pile. */
const LAND_MS = 950;
/** How long a seat shows the "arrived" ring afterwards. */
const ARRIVED_MS = 2200;
/** A dealt card springs for this long before it follows the bytes. */
const DEAL_MS = 650;

const KIND_ICON: Record<PasteKind, IconName> = {
  text: "text",
  otp: "text",
  link: "link",
  code: "code",
  markdown: "text",
  image: "image",
  file: "file",
};
const KIND_WORD: Record<Device["kind"], string> = { phone: "phone", tablet: "tablet", laptop: "laptop", desktop: "computer" };

type Tone = "out" | "in" | "failed";
type Phase = "deal" | "travel" | "wait" | "land" | "fail" | "home";

interface Flight {
  key: string;
  x: number;
  y: number;
  rot: number;
  scale: number;
  opacity: number;
  tone: Tone;
  phase: Phase;
  icon: IconName;
  count: number;
  hue: number;
  label: string;
  failed: ProtoPaste | null;
}

interface Line {
  key: string;
  d: string;
  progress: number;
  tone: Tone;
  fading: boolean;
}

interface Seat {
  device: Device;
  x: number;
  y: number;
  ring: Ring;
  progress: number;
  name: string;
  state: string;
  tone: "idle" | "busy" | "good" | "bad";
  selected: boolean;
  flash: number;
  aria: string;
  /** Upper seats put their name outside the table, above the avatar. */
  above: boolean;
}

interface Pile {
  key: string;
  id: string;
  x: number;
  y: number;
  count: number;
  bump: boolean;
  aria: string;
  cards: Array<{ id: string; tone: "in" | "out"; hue: number; rot: number }>;
}

const effective = (d: Delivery) => (d.state === "sent" || d.state === "arrived" ? 1 : d.progress);

export default defineComponent({
  components: { PAvatar, PIcon },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    expanded: { type: Boolean, default: false },
    /** The pile whose pastes the timeline is showing. */
    highlight: { type: String as PropType<string | null>, default: null },
  },
  emits: ["pile"],
  data: () => ({
    w: 360,
    h: 360,
    now: Date.now(),
    reduced: false,
    qrSvg: "",
    copied: false,
    relayOpen: null as string | null,
    dragOver: null as string | null,
    /** pasteId:deviceId → when that delivery was first seen arrived (0 = before we looked). */
    landedAt: {} as Record<string, number>,
    /** Incoming paste id → when it first appeared / finished arriving. */
    inSeen: {} as Record<string, number>,
    inDone: {} as Record<string, number>,
    /** Card key → when it left the hand. */
    dealtAt: {} as Record<string, number>,
    flashAt: {} as Record<string, number>,
    pileBumpAt: {} as Record<string, number>,
    tickTimer: 0 as ReturnType<typeof setTimeout> | 0,
    observer: null as ResizeObserver | null,
    motionQuery: null as MediaQueryList | null,
  }),
  computed: {
    empty(): boolean {
      return this.room.devices.length === 0;
    },
    full(): boolean {
      return this.room.devices.length >= 7;
    },
    crowded(): boolean {
      return !this.expanded && this.room.devices.length >= 5;
    },
    words(): string[] {
      return this.room.code.split("-");
    },
    qrSize(): number {
      return Math.round(Math.max(104, Math.min(176, this.box.rx * 0.72, this.box.ry * 0.5)));
    },
    seatSize(): number {
      return this.expanded ? 48 : 40;
    },
    seatR(): number {
      return this.seatSize / 2 + 3;
    },
    centreR(): number {
      return this.expanded ? 34 : 27;
    },
    box(): TableBox {
      const half = this.seatSize / 2;
      const pads = this.empty
        ? { top: 18, side: 14, bottom: half + 30 }
        : { top: half + (this.room.devices.length <= 4 || this.expanded ? 40 : 26), side: half + (this.expanded ? 56 : 26), bottom: half + 28 };
      return tableBox(this.w, this.h, pads);
    },
    centre(): Pt {
      return { x: this.box.cx, y: this.box.cy };
    },
    mePos(): Pt {
      return onRim(this.box, 90);
    },
    seatPos(): Record<string, Pt> {
      const angles = seatAngles(this.room.devices.length);
      return Object.fromEntries(this.room.devices.map((d, i) => [d.id, onRim(this.box, angles[i] ?? 270)]));
    },
    stageVars(): Record<string, string> {
      return { "--seat": `${this.seatSize}px` };
    },
    feltStyle(): Record<string, string> {
      const b = this.box;
      return { width: `${b.rx * 2}px`, height: `${b.ry * 2}px`, translate: `${b.cx - b.rx}px ${b.cy - b.ry}px` };
    },
    /** A soft pool of light under whoever the next card goes to. */
    spot(): Record<string, string> | null {
      if (this.empty) return null;
      const p = this.room.recipient === "everyone" ? this.centre : this.seatPos[this.room.recipient];
      if (!p) return null;
      return { translate: `${p.x}px ${p.y}px` };
    },

    // ---------- Deliveries, grouped per seat ----------
    outgoing(): {
      active: Record<string, Array<{ paste: ProtoPaste; d: Delivery }>>;
      landing: Array<{ paste: ProtoPaste; deviceId: string; age: number }>;
      failed: Array<{ paste: ProtoPaste; deviceId: string; d: Delivery }>;
    } {
      const active: Record<string, Array<{ paste: ProtoPaste; d: Delivery }>> = {};
      const landing: Array<{ paste: ProtoPaste; deviceId: string; age: number }> = [];
      const failed: Array<{ paste: ProtoPaste; deviceId: string; d: Delivery }> = [];
      for (const paste of this.room.pastes) {
        if (paste.from !== "me" || !paste.delivery) continue;
        for (const [deviceId, d] of Object.entries(paste.delivery)) {
          if (d.state === "failed") failed.push({ paste, deviceId, d });
          else if (d.state === "arrived") {
            const at = this.landedAt[`${paste.id}:${deviceId}`] ?? 0;
            const age = this.now - at;
            if (at && age < LAND_MS) landing.push({ paste, deviceId, age });
          } else (active[deviceId] ??= []).push({ paste, d });
        }
      }
      return { active, landing, failed };
    },
    incoming(): Array<{ paste: ProtoPaste; device: Device; progress: number; doneAge: number | null }> {
      const list: Array<{ paste: ProtoPaste; device: Device; progress: number; doneAge: number | null }> = [];
      for (const paste of this.room.pastes) {
        if (paste.from === "me" || !this.inSeen[paste.id]) continue;
        const device = this.room.devices.find((d) => d.id === paste.from);
        if (!device) continue;
        const done = this.inDone[paste.id];
        const doneAge = done ? this.now - done : null;
        if (doneAge !== null && doneAge > LAND_MS + 300) continue;
        list.push({ paste, device, progress: paste.arriving ?? 1, doneAge });
      }
      return list;
    },

    // ---------- Lines ----------
    idleLines(): Array<{ key: string; d: string; aim: boolean; unknown: boolean }> {
      if (this.empty) return [];
      const lines = this.room.devices
        .filter((d) => d.link !== "connecting" && d.link !== "cant-connect" && this.seatPos[d.id])
        .map((d) => ({
          key: `idle:${d.id}`,
          d: this.routeFor(this.mePos, d, this.seatR).d,
          aim: this.room.recipient === d.id,
          unknown: false,
        }));
      if (this.room.recipient === "everyone") {
        lines.push({ key: "idle:centre", d: route(this.mePos, this.centre, this.centre, false, this.seatR, this.centreR + 2).d, aim: true, unknown: false });
      }
      return lines;
    },
    activeLines(): Line[] {
      const lines: Line[] = [];
      let viaCentre = false;
      const { active, landing, failed } = this.outgoing;
      for (const [deviceId, entries] of Object.entries(active)) {
        const device = this.room.devices.find((d) => d.id === deviceId);
        if (!device || device.link === "connecting") continue;
        const centre = entries.some((e) => e.paste.to === "everyone");
        viaCentre ||= centre;
        const progress = entries.reduce((s, e) => s + effective(e.d), 0) / entries.length;
        lines.push({ key: `out:${deviceId}`, d: this.outRoute(device, centre).d, progress, tone: "out", fading: false });
      }
      for (const l of landing) {
        if (active[l.deviceId]) continue;
        const device = this.room.devices.find((d) => d.id === l.deviceId);
        if (!device) continue;
        const centre = l.paste.to === "everyone";
        viaCentre ||= centre && l.age < LAND_MS / 2;
        lines.push({ key: `out:${l.deviceId}`, d: this.outRoute(device, centre).d, progress: 1, tone: "out", fading: true });
      }
      for (const f of failed) {
        if (active[f.deviceId]) continue;
        const device = this.room.devices.find((d) => d.id === f.deviceId);
        if (!device) continue;
        lines.push({ key: `out:${f.deviceId}`, d: this.outRoute(device, f.paste.to === "everyone").d, progress: f.d.progress, tone: "failed", fading: false });
      }
      if (viaCentre) {
        lines.unshift({ key: "out:centre", d: route(this.mePos, this.centre, this.centre, false, this.seatR, this.centreR + 2).d, progress: 1, tone: "out", fading: false });
      }
      for (const i of this.incoming) {
        if (!this.seatPos[i.device.id]) continue;
        lines.push({
          key: `in:${i.paste.id}`,
          d: this.routeFor(this.mePos, i.device, this.seatR, true).d,
          progress: i.progress,
          tone: "in",
          fading: i.doneAge !== null,
        });
      }
      return lines;
    },
    relayMarks(): Array<{ key: string; x: number; y: number }> {
      const marks: Array<{ key: string; x: number; y: number }> = [];
      for (const d of this.room.devices) {
        if (d.link !== "relayed" || !this.seatPos[d.id]) continue;
        const r = this.routeFor(this.mePos, d, this.seatR).relay;
        if (r) marks.push({ key: `idle:${d.id}`, ...r });
        const viaCentre = (this.outgoing.active[d.id] ?? []).some((e) => e.paste.to === "everyone");
        const c = viaCentre ? this.outRoute(d, true).relay : null;
        if (c) marks.push({ key: `centre:${d.id}`, ...c });
      }
      return marks;
    },
    relayLabels(): Array<{ key: string; x: number; y: number; deviceId: string; name: string }> {
      return this.room.devices.flatMap((d) => {
        if (d.link !== "relayed" || !this.seatPos[d.id]) return [];
        const r = this.routeFor(this.mePos, d, this.seatR).relay;
        return r ? [{ key: `relay:${d.id}`, x: r.x, y: r.y, deviceId: d.id, name: d.name }] : [];
      });
    },
    relayName(): string {
      return this.room.devices.find((d) => d.id === this.relayOpen)?.name ?? "This device";
    },

    // ---------- Cards ----------
    flights(): Flight[] {
      const cards: Flight[] = [];
      const cardH = this.expanded ? 44 : 32;
      const { active, landing, failed } = this.outgoing;
      for (const [deviceId, entries] of Object.entries(active)) {
        const device = this.room.devices.find((d) => d.id === deviceId);
        const first = entries[0];
        if (!device || !first || !this.seatPos[deviceId]) continue;
        const key = `o:${first.paste.id}:${deviceId}`;
        const waiting = entries.every((e) => e.d.state === "waiting");
        const progress = entries.reduce((s, e) => s + effective(e.d), 0) / entries.length;
        const centre = entries.some((e) => e.paste.to === "everyone");
        const r = this.outRoute(device, centre, cardH * 0.2);
        const dealt = this.dealtAt[key];
        const p = !dealt ? { ...this.mePos, angle: -90 } : waiting && !centre ? { ...toward(this.mePos, this.seatPos[deviceId]!, this.seatR + cardH / 2), angle: 0 } : r.at(progress);
        const dealing = dealt !== undefined && this.now - dealt < DEAL_MS;
        cards.push({
          key,
          x: p.x,
          y: p.y,
          rot: tilt(key, 7),
          scale: 1,
          opacity: 1,
          tone: "out",
          phase: !dealt || dealing ? "deal" : progress >= 1 || waiting ? "wait" : "travel",
          icon: entries.length > 1 ? "file" : KIND_ICON[first.paste.kind],
          count: entries.length,
          hue: device.hue,
          label: "",
          failed: null,
        });
      }
      for (const l of landing) {
        const pile = this.pileSpot(l.deviceId);
        if (!pile) continue;
        cards.push({
          key: `o:${l.paste.id}:${l.deviceId}`,
          x: pile.x,
          y: pile.y,
          rot: tilt(l.paste.id + l.deviceId, 14),
          scale: 0.62,
          opacity: l.age < LAND_MS * 0.6 ? 1 : 0,
          tone: "out",
          phase: "land",
          icon: KIND_ICON[l.paste.kind],
          count: 1,
          hue: 0,
          label: "",
          failed: null,
        });
      }
      failed.forEach((f, i) => {
        const device = this.room.devices.find((d) => d.id === f.deviceId);
        const target = (device && this.seatPos[device.id]) ?? { x: this.mePos.x, y: this.mePos.y - 100 };
        const base = toward(this.mePos, target, this.seatR + cardH / 2 + 6);
        const name = device?.name ?? "a device that left";
        cards.push({
          key: `o:${f.paste.id}:${f.deviceId}`,
          x: base.x + (i % 3) * 10 - 10,
          y: base.y - Math.floor(i / 3) * 6,
          rot: tilt(f.paste.id, 10),
          scale: 1,
          opacity: 1,
          tone: "failed",
          phase: "fail",
          icon: "alert",
          count: 1,
          hue: 0,
          label: `Didn't arrive on ${name}. Send again`,
          failed: f.paste,
        });
      });
      for (const i of this.incoming) {
        const seat = this.seatPos[i.device.id];
        if (!seat) continue;
        const key = `i:${i.paste.id}`;
        const r = this.routeFor(this.mePos, i.device, this.seatR, true, cardH / 2);
        const dealt = this.dealtAt[key];
        let p: Pt & { angle: number } = !dealt ? { ...seat, angle: 90 } : r.at(i.progress);
        let phase: Phase = !dealt ? "deal" : "travel";
        let scale = 1;
        let opacity = 1;
        if (i.doneAge !== null && dealt) {
          if (i.doneAge > LAND_MS * 0.55) {
            p = { ...this.mePos, angle: 90 };
            phase = "home";
            scale = 0.5;
            opacity = 0;
          } else phase = "deal";
        }
        cards.push({
          key,
          x: p.x,
          y: p.y,
          rot: tilt(key, 7),
          scale,
          opacity,
          tone: "in",
          phase,
          icon: KIND_ICON[i.paste.kind],
          count: 1,
          hue: i.device.hue,
          label: "",
          failed: null,
        });
      }
      return cards;
    },
    flightKeys(): string {
      return this.flights.map((f) => f.key).join("|");
    },

    // ---------- Seats and piles ----------
    seats(): Seat[] {
      const n = this.room.devices.length;
      const nameMax = this.expanded ? 14 : n <= 4 ? 10 : 0;
      return this.room.devices.map((device) => {
        const pos = this.seatPos[device.id] ?? this.centre;
        const out = this.outgoing.active[device.id] ?? [];
        const sending = device.link !== "connecting" && out.some((e) => e.d.state !== "waiting");
        const outProgress = out.length ? out.reduce((s, e) => s + effective(e.d), 0) / out.length : 0;
        const inc = this.incoming.find((i) => i.device.id === device.id && i.doneAge === null);
        const failedHere = this.outgoing.failed.filter((f) => f.deviceId === device.id);
        const arrivedRecently = Object.entries(this.landedAt).some(([k, t]) => t && k.endsWith(`:${device.id}`) && this.now - t < ARRIVED_MS);
        let ring: Ring = "none";
        let progress = 0;
        let state = "";
        let tone: Seat["tone"] = "idle";
        if (device.link === "connecting") {
          ring = "connecting";
          state = this.room.banner ? "Waiting…" : "Connecting…";
          tone = "busy";
        } else if (device.link === "cant-connect") {
          ring = "failed";
          state = `Can't reach`;
          tone = "bad";
        } else if (sending) {
          ring = "progress";
          progress = outProgress;
          state = outProgress >= 1 ? "Sent" : `Sending ${Math.round(outProgress * 100)}%`;
          tone = "busy";
        } else if (inc) {
          ring = "progress";
          progress = inc.progress;
          state = `Sending you ${Math.round(inc.progress * 100)}%`;
          tone = "busy";
        } else if (failedHere.length) {
          ring = "failed";
          state = "Didn't arrive";
          tone = "bad";
        } else if (arrivedRecently) {
          ring = "arrived";
          state = "Arrived";
          tone = "good";
        } else if (device.link === "relayed") {
          ring = "relayed";
          state = "Relayed";
        } else if (this.expanded) {
          state = "Direct";
        }
        if (device.link === "connecting" && out.length) state = `${out.length} waiting · Connecting…`;
        const pile = this.pileFor(device.id);
        const linkWord = { connecting: "connecting", direct: "connected directly", relayed: "relayed, still encrypted end to end", "cant-connect": "can't connect" }[device.link];
        const extra = sending || inc || failedHere.length || arrivedRecently ? `, ${state.toLowerCase()}` : "";
        return {
          device,
          x: pos.x,
          y: pos.y,
          ring,
          progress,
          name: nameMax ? truncate(device.name, nameMax) : "",
          state: this.crowded && tone === "idle" ? "" : state,
          tone,
          selected: this.room.recipient === device.id,
          flash: this.flashAt[device.id] ?? 0,
          above: pos.y < this.centre.y - this.box.ry * 0.35,
          aria: `${device.name}, ${KIND_WORD[device.kind]}, ${linkWord}${extra}${pile.length ? `, ${pile.length} pastes exchanged` : ""}`,
        };
      });
    },
    piles(): Pile[] {
      const piles: Pile[] = [];
      for (const d of this.room.devices) {
        const list = this.pileFor(d.id);
        const spot = this.pileSpot(d.id);
        if (!list.length || !spot) continue;
        piles.push({
          key: `pile:${d.id}`,
          id: d.id,
          ...spot,
          count: list.length,
          bump: this.now - (this.pileBumpAt[d.id] ?? 0) < 400,
          aria: `${list.length} pastes exchanged with ${d.name}. Show them`,
          cards: list.slice(-3).map((p) => ({ id: p.id, tone: p.from === "me" ? "out" : "in", hue: d.hue, rot: tilt(p.id, 16) })),
        });
      }
      const all = this.room.pastes.filter((p) => p.from === "me" && p.to === "everyone");
      if (all.length && !this.empty) {
        const r = this.centreR;
        piles.push({
          key: "pile:everyone",
          id: "everyone",
          x: this.centre.x - r - (this.expanded ? 38 : 30),
          y: this.centre.y + 4,
          count: all.length,
          bump: false,
          aria: `Sent to everyone: ${all.length} pastes. Show them`,
          cards: all.slice(-3).map((p) => ({ id: p.id, tone: "out" as const, hue: 0, rot: tilt(p.id, 16) })),
        });
      }
      return piles;
    },
    centreLabel(): string {
      const n = this.room.pastes.filter((p) => p.from === "me" && p.to === "everyone").length;
      return `Everyone (${this.room.devices.length} devices)${n ? `. Sent to everyone: ${n} pastes` : ""}`;
    },
    meRing(): Ring {
      return this.incoming.some((i) => i.doneAge === null) ? "progress" : "none";
    },
    meProgress(): number {
      const list = this.incoming.filter((i) => i.doneAge === null);
      return list.length ? list.reduce((s, i) => s + i.progress, 0) / list.length : 0;
    },
  },
  watch: {
    "room.pastes": {
      deep: true,
      handler(next: ProtoPaste[], prev: ProtoPaste[]) {
        this.scan(next !== prev);
      },
    },
    flightKeys() {
      this.deal();
    },
    "room.code"() {
      void this.makeQr();
    },
  },
  created() {
    this.scan(true);
  },
  mounted() {
    const stage = this.$refs.stage as HTMLElement;
    this.observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      this.w = Math.round(entry.contentRect.width);
      this.h = Math.round(entry.contentRect.height);
    });
    this.observer.observe(stage);
    this.motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = this.motionQuery.matches;
    this.motionQuery.addEventListener("change", this.onMotion);
    void this.makeQr();
    this.deal();
  },
  beforeUnmount() {
    this.observer?.disconnect();
    this.motionQuery?.removeEventListener("change", this.onMotion);
    if (this.tickTimer) clearTimeout(this.tickTimer);
  },
  methods: {
    onMotion(e: MediaQueryListEvent) {
      this.reduced = e.matches;
    },
    async makeQr() {
      // Generated locally from our own link: no third party sees the room code.
      this.qrSvg = await QRCode.toString(`${location.origin}/#${this.room.code}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
    },
    at(x: number, y: number): Record<string, string> {
      return { translate: `${x.toFixed(1)}px ${y.toFixed(1)}px` };
    },
    cardStyle(c: Flight): Record<string, string> {
      return {
        translate: `${c.x.toFixed(1)}px ${c.y.toFixed(1)}px`,
        rotate: `${c.rot.toFixed(1)}deg`,
        scale: String(c.scale),
        opacity: String(c.opacity),
        "--hue": String(c.hue),
      };
    },
    routeFor(from: Pt, device: Device, insetStart: number, reverse = false, endPad = 0): Route {
      const seat = this.seatPos[device.id] ?? this.centre;
      const relayed = device.link === "relayed";
      return reverse
        ? route(seat, from, this.centre, relayed, this.seatR, insetStart + endPad)
        : route(from, seat, this.centre, relayed, insetStart, this.seatR + endPad);
    },
    outRoute(device: Device, viaCentre: boolean, endPad = 0): Route {
      return viaCentre
        ? this.routeFor(this.centre, device, this.centreR + 4, false, endPad)
        : this.routeFor(this.mePos, device, this.seatR, false, endPad);
    },
    /** In front of a seat: towards the centre, a little to the side of its line. */
    pileSpot(deviceId: string): Pt | null {
      const seat = this.seatPos[deviceId];
      if (!seat) return null;
      const front = toward(seat, this.centre, this.seatR + (this.expanded ? 40 : 26));
      const dx = this.centre.x - seat.x;
      const dy = this.centre.y - seat.y;
      const l = Math.hypot(dx, dy) || 1;
      const side = this.expanded ? 42 : 32;
      return { x: front.x + (-dy / l) * side, y: front.y + (dx / l) * side };
    },
    /** Everything exchanged with a device this session: theirs, and yours that landed there. */
    pileFor(deviceId: string): ProtoPaste[] {
      return this.room.pastes.filter((p) => {
        if (p.from === deviceId) return p.arriving === undefined && (this.inDone[p.id] === undefined || this.now - (this.inDone[p.id] ?? 0) > LAND_MS * 0.5);
        if (p.from !== "me" || p.delivery?.[deviceId]?.state !== "arrived") return false;
        const at = this.landedAt[`${p.id}:${deviceId}`] ?? 0;
        return !at || this.now - at > LAND_MS * 0.5;
      });
    },
    scan(initial: boolean) {
      const t = initial ? 0 : Date.now();
      let fresh = false;
      for (const p of this.room.pastes) {
        if (p.from === "me") {
          for (const [deviceId, d] of Object.entries(p.delivery ?? {})) {
            const key = `${p.id}:${deviceId}`;
            if (d.state === "arrived" && this.landedAt[key] === undefined) {
              this.landedAt[key] = t;
              if (t) {
                fresh = true;
                this.pileBumpAt[deviceId] = t + LAND_MS * 0.5;
              }
            }
          }
          continue;
        }
        if (this.inSeen[p.id] === undefined) {
          this.inSeen[p.id] = t;
          if (t) {
            fresh = true;
            this.flashAt[p.from] = t;
          }
        }
        if (p.arriving === undefined && this.inDone[p.id] === undefined) {
          this.inDone[p.id] = t;
          if (t) fresh = true;
        }
      }
      if (fresh) this.tick();
    },
    /** Cards appear in the hand, then are dealt on the next frame so the move animates. */
    deal() {
      const fresh = this.flights.filter((f) => this.dealtAt[f.key] === undefined).map((f) => f.key);
      if (!fresh.length) return;
      const mark = () => {
        const t = Date.now();
        for (const k of fresh) this.dealtAt[k] = this.reduced ? t - DEAL_MS : t;
        this.tick();
      };
      if (this.reduced) mark();
      else requestAnimationFrame(() => requestAnimationFrame(mark));
    },
    /** Re-renders only while something is landing; an idle table is still. */
    tick() {
      if (this.tickTimer) return;
      const step = () => {
        this.now = Date.now();
        const recent = (o: Record<string, number>, ms: number) => Object.values(o).some((t) => t && this.now - t < ms);
        const busy = recent(this.landedAt, ARRIVED_MS + 100) || recent(this.inDone, ARRIVED_MS) || recent(this.dealtAt, DEAL_MS + 100) || recent(this.pileBumpAt, 500);
        this.tickTimer = busy ? setTimeout(step, 110) : 0;
      };
      step();
    },
    pick(id: string) {
      setRecipient(this.room, id);
    },
    retryCard(c: Flight) {
      if (c.failed) retry(this.room, c.failed);
    },
    async copyWords() {
      await navigator.clipboard?.writeText(this.words.join(" ")).catch(() => {});
      this.copied = true;
      setTimeout(() => (this.copied = false), 2000);
    },
    /** Drop a file on a seat to send it there; on the centre, to everyone. */
    dropOn(id: string, event: DragEvent) {
      this.dragOver = null;
      const dropped = [...(event.dataTransfer?.files ?? [])];
      if (!dropped.length) return;
      const files: ProtoFile[] = dropped.map((f) => ({
        name: f.name,
        size: f.size,
        type: f.type,
        ...(f.type.startsWith("image/") ? { url: URL.createObjectURL(f) } : {}),
      }));
      const before = this.room.recipient;
      setRecipient(this.room, id);
      send(this.room, { kind: files.every((f) => f.type.startsWith("image/")) ? "image" : "file", files });
      setRecipient(this.room, before);
    },
  },
});
</script>

<style scoped>
.stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
  --card-w: 24px;
  --card-h: 32px;
  --pile-w: 18px;
  --pile-h: 24px;
}
.stage.expanded {
  --card-w: 32px;
  --card-h: 44px;
  --pile-w: 24px;
  --pile-h: 32px;
}
.stage.crowded {
  --pile-w: 15px;
  --pile-h: 20px;
}
.stage > *,
.seats > *,
.cards > * {
  position: absolute;
  left: 0;
  top: 0;
}
.seats,
.cards {
  inset: 0;
  pointer-events: none;
}
.seats > *,
.cards > button {
  pointer-events: auto;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- The table top ---------- */
.felt {
  border-radius: 50%;
  background:
    radial-gradient(ellipse 70% 60% at 50% 38%, color-mix(in oklab, var(--pd-color-accent) 14%, var(--pd-color-surface)) 0%, transparent 100%),
    color-mix(in oklab, var(--pd-color-accent) 9%, var(--pd-color-surface-sunken));
  box-shadow:
    inset 0 0 0 6px color-mix(in oklab, var(--pd-color-accent) 18%, var(--pd-color-surface)),
    inset 0 0 0 7px color-mix(in oklab, var(--pd-color-accent) 40%, transparent),
    inset 0 14px 34px -14px color-mix(in oklab, var(--pd-color-text) 30%, transparent),
    0 28px 60px -28px color-mix(in oklab, var(--pd-color-accent) 70%, transparent),
    0 10px 24px -12px color-mix(in oklab, var(--pd-color-text) 25%, transparent);
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
[data-scheme="dark"] .felt {
  background:
    radial-gradient(ellipse 70% 60% at 50% 38%, color-mix(in oklab, var(--pd-color-accent) 20%, var(--pd-color-surface)) 0%, transparent 100%),
    color-mix(in oklab, var(--pd-color-accent) 10%, var(--pd-color-surface-sunken));
  box-shadow:
    inset 0 0 0 6px color-mix(in oklab, var(--pd-color-accent) 14%, var(--pd-color-surface-raised)),
    inset 0 0 0 7px color-mix(in oklab, var(--pd-color-accent) 45%, transparent),
    inset 0 16px 40px -16px rgba(0, 0, 0, 0.7),
    0 30px 70px -30px color-mix(in oklab, var(--pd-color-accent) 60%, transparent);
}
.felt-line {
  position: absolute;
  inset: 17% 15%;
  border-radius: 50%;
  border: 1.5px dashed color-mix(in oklab, var(--pd-color-accent) 28%, transparent);
}
.empty .felt-line {
  display: none;
}
.spot {
  width: 150px;
  height: 150px;
  margin: -75px 0 0 -75px;
  border-radius: 50%;
  background: radial-gradient(circle, color-mix(in oklab, var(--pd-color-accent) 32%, transparent) 0%, transparent 68%);
  pointer-events: none;
  transition: translate var(--spring-ms) var(--spring);
}

/* ---------- Lines ---------- */
.lines {
  overflow: visible;
  pointer-events: none;
}
.lines path {
  fill: none;
  stroke-linecap: round;
}
.idle {
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 45%, transparent);
  stroke-width: 1.5;
  stroke-dasharray: 1 6;
  transition: stroke var(--pd-motion-short) var(--pd-motion-ease-standard), opacity var(--pd-motion-short);
}
.idle.aim {
  stroke: color-mix(in oklab, var(--pd-color-accent) 75%, transparent);
  stroke-width: 2;
  stroke-dasharray: 2 6;
}
.active .track {
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 30%, transparent);
  stroke-width: 2.5;
}
.active .fill {
  stroke: var(--pd-color-accent);
  stroke-width: 3;
  transition: stroke-dasharray var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.active .glow {
  stroke: color-mix(in oklab, var(--pd-color-accent) 30%, transparent);
  stroke-width: 9;
  transition: stroke-dasharray var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.active.is-failed .track,
.active.is-failed .glow {
  display: none;
}
.active.is-failed .fill {
  stroke: var(--pd-color-danger);
  stroke-dasharray: 4 5;
  opacity: 0.7;
}
.active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.active.fading {
  opacity: 0;
}
.diamond {
  fill: var(--pd-color-surface-raised);
  stroke: var(--pd-color-text-secondary);
  stroke-width: 1.5;
}

/* ---------- Relay points ---------- */
.relay {
  width: 0;
  height: 0;
  border: 0;
  padding: 0;
  background: none;
  cursor: pointer;
  z-index: 3;
}
.relay-hit {
  position: absolute;
  width: 32px;
  height: 32px;
  margin: -16px 0 0 -16px;
  border-radius: 50%;
}
.relay-tag {
  position: absolute;
  left: 10px;
  top: -9px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
  padding: 1px 7px 1px 5px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  color: var(--pd-color-text-secondary);
  background: color-mix(in oklab, var(--pd-color-surface-raised) 88%, transparent);
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.relay:focus-visible .relay-hit {
  outline: 2px solid var(--pd-color-focus);
}

/* ---------- Centre ---------- */
.centre {
  z-index: 4;
  width: 0;
  height: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.medallion {
  position: absolute;
  width: calc(var(--centre-r, 27px) * 2);
  height: calc(var(--centre-r, 27px) * 2);
  translate: -50% -50%;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  background: color-mix(in oklab, var(--pd-color-surface) 75%, transparent);
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--pd-color-accent) 45%, transparent), 0 4px 14px -6px color-mix(in oklab, var(--pd-color-text) 40%, transparent);
  transition: background-color var(--pd-motion-short) var(--pd-motion-ease-standard), color var(--pd-motion-short), scale var(--spring-ms) var(--spring);
}
.expanded .medallion {
  --centre-r: 34px;
}
.centre.on .medallion {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pd-color-accent) 25%, transparent), 0 8px 22px -8px var(--pd-color-accent);
}
.centre:active .medallion,
.centre.over .medallion {
  scale: 1.08;
}
.centre-label {
  position: absolute;
  top: calc(var(--centre-r, 27px) + 6px);
  translate: -50% 0;
  padding: 0 7px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--pd-color-bg) 80%, transparent);
  font-size: var(--pd-type-caption-size);
  font-weight: 650;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.expanded .centre-label {
  --centre-r: 34px;
}
.centre.on .centre-label {
  color: var(--pd-color-accent-text);
}
.centre:focus-visible .medallion,
.seat:focus-visible :deep(.face),
.pile:focus-visible {
  outline: 2.5px solid var(--pd-color-focus);
  outline-offset: 3px;
}

/* ---------- Seats ---------- */
.seat {
  width: 0;
  height: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  z-index: 5;
  transition: translate var(--spring-ms) var(--spring), opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.seat :deep(.avatar) {
  position: absolute;
  translate: -50% -50%;
  transition: scale var(--spring-ms) var(--spring);
}
.seat::before {
  /* 44 px hit target around a 40 px avatar */
  content: "";
  position: absolute;
  width: calc(var(--seat) + 6px);
  height: calc(var(--seat) + 6px);
  translate: -50% -50%;
  border-radius: 50%;
  background: var(--pd-color-bg);
  box-shadow: 0 6px 16px -8px color-mix(in oklab, var(--pd-color-text) 50%, transparent);
}
.seat:active :deep(.avatar),
.seat.over :deep(.avatar) {
  scale: 1.1;
}
.seat.link-connecting::after {
  content: "";
  position: absolute;
  width: calc(var(--seat) + 10px);
  height: calc(var(--seat) + 10px);
  translate: -50% -50%;
  border-radius: 50%;
  border: 1.5px dashed var(--pd-color-text-secondary);
}
.seat.link-connecting :deep(.face) {
  opacity: 0.6;
}
.halo {
  position: absolute;
  width: calc(var(--seat) + 18px);
  height: calc(var(--seat) + 18px);
  translate: -50% -50%;
  border-radius: 50%;
  border: 2px solid color-mix(in oklab, var(--pd-color-accent) 55%, transparent);
}
.flash-ring {
  position: absolute;
  width: var(--seat);
  height: var(--seat);
  translate: -50% -50%;
  border-radius: 50%;
  border: 3px solid var(--pd-color-accent);
  opacity: 0;
  animation: flash var(--pd-motion-long) var(--pd-motion-ease-exit) 1;
}
@keyframes flash {
  from {
    opacity: 0.9;
    scale: 1;
  }
  to {
    opacity: 0;
    scale: 1.7;
  }
}
.seat-text {
  position: absolute;
  top: calc(var(--seat) / 2 + 4px);
  translate: -50% 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
  white-space: nowrap;
  line-height: 1.15;
}
.seat-name {
  font-size: var(--pd-type-caption-size);
  font-weight: 650;
  color: var(--pd-color-text);
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--pd-color-bg) 72%, transparent);
}
.seat-state {
  font-size: 11px;
  font-weight: 600;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.seat-state.tone-busy {
  color: var(--pd-color-accent-text);
}
.seat-state.tone-good {
  color: var(--pd-color-success);
}
.seat-state.tone-bad {
  color: var(--pd-color-danger);
}
.seat.on .seat-name {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.seat.above .seat-text {
  top: auto;
  bottom: calc(var(--seat) / 2 + 4px);
  flex-direction: column-reverse;
}
.seat.me {
  z-index: 5;
  transition: translate var(--spring-ms) var(--spring);
}
.seat.me .seat-text {
  top: calc(var(--seat) / 2 + 3px);
}

/* Seats arriving and leaving (M1, M2) */
.seat-enter-from {
  opacity: 0;
}
.seat-enter-from :deep(.avatar) {
  scale: 0.6;
}
.seat-enter-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-enter), translate var(--spring-ms) var(--spring);
}
.seat-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.seat-leave-active :deep(.avatar) {
  transition: scale var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.seat-leave-to {
  opacity: 0;
}
.seat-leave-to :deep(.avatar) {
  scale: 0.8;
}

/* ---------- Piles ---------- */
.pile {
  z-index: 2;
  width: 0;
  height: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.pile::before {
  content: "";
  position: absolute;
  width: 40px;
  height: 40px;
  translate: -50% -50%;
}
.back {
  position: absolute;
  width: var(--pile-w);
  height: var(--pile-h);
  margin: calc(var(--pile-h) / -2) 0 0 calc(var(--pile-w) / -2);
  border-radius: 3px;
  --c: var(--pd-color-accent);
  background:
    repeating-linear-gradient(45deg, transparent 0 2px, color-mix(in oklab, var(--pd-color-surface-raised) 35%, transparent) 2px 4px),
    var(--c);
  box-shadow: 0 0 0 1.5px var(--pd-color-surface-raised), 0 2px 5px -1px color-mix(in oklab, var(--pd-color-text) 40%, transparent);
}
.back.in {
  --c: oklch(0.66 0.12 var(--hue));
}
.count {
  position: absolute;
  left: calc(var(--pile-w) / 2 + 2px);
  top: calc(var(--pile-h) / -2 - 6px);
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 750;
  text-align: center;
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-variant-numeric: tabular-nums;
  transition: scale var(--spring-ms) var(--spring);
}
.count.bump {
  scale: 1.3;
}
.pile.on .count {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}

/* ---------- Cards ---------- */
.card {
  z-index: 6;
  width: var(--card-w);
  height: var(--card-h);
  margin: calc(var(--card-h) / -2) 0 0 calc(var(--card-w) / -2);
  padding: 0;
  border: 0;
  border-radius: 5px;
  display: grid;
  place-items: center;
  color: var(--pd-color-on-accent);
  background: linear-gradient(160deg, color-mix(in oklab, var(--pd-color-accent) 82%, var(--pd-color-surface-raised)), var(--pd-color-accent) 60%);
  box-shadow: 0 0 0 1.5px var(--pd-color-surface-raised), 0 8px 16px -6px color-mix(in oklab, var(--pd-color-text) 55%, transparent);
  pointer-events: none;
  transition:
    translate var(--spring-ms) var(--spring),
    rotate var(--spring-ms) var(--spring),
    scale var(--spring-ms) var(--spring),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.card.phase-travel {
  /* Follows the bytes: each progress step glides, never runs ahead of them. */
  transition:
    translate var(--pd-motion-medium) var(--pd-motion-ease-standard),
    rotate var(--pd-motion-medium) var(--pd-motion-ease-standard),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.card.tone-in {
  background: linear-gradient(160deg, oklch(0.78 0.11 var(--hue)), oklch(0.62 0.13 var(--hue)));
  color: oklch(0.2 0.05 var(--hue));
}
.card.tone-failed {
  pointer-events: auto;
  cursor: pointer;
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-danger);
  box-shadow: 0 0 0 1.5px var(--pd-color-danger), 0 8px 16px -6px color-mix(in oklab, var(--pd-color-danger) 50%, transparent);
}
.card.tone-failed::after {
  content: "";
  position: absolute;
  inset: -8px;
}
.card-count {
  position: absolute;
  right: -7px;
  top: -7px;
  min-width: 16px;
  height: 16px;
  border-radius: 999px;
  font-size: 10px;
  line-height: 16px;
  text-align: center;
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
}
.card-enter-from {
  opacity: 0;
}
.card-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-exit);
}
.card-leave-to {
  opacity: 0;
}

/* ---------- Empty table: pairing in the centre ---------- */
.pairing {
  z-index: 3;
  width: min(300px, 80%);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  transform: translate(-50%, -54%);
}
.qr-wrap {
  position: relative;
  width: var(--qr, 150px);
  aspect-ratio: 1;
  margin-bottom: 12px;
}
.qr {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 10px;
  background: #fff;
  border-radius: 16px;
  rotate: -2deg;
  box-shadow: 0 0 0 1px color-mix(in oklab, var(--pd-color-text) 10%, transparent), 0 16px 30px -14px color-mix(in oklab, var(--pd-color-text) 60%, transparent);
}
.qr :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}
.ripple {
  position: absolute;
  inset: 0;
  border-radius: 20px;
  border: 2px solid var(--pd-color-accent);
  opacity: 0;
  animation: ripple calc(var(--pd-motion-long) * 4) var(--pd-motion-ease-exit) 2;
}
.ripple.r2 {
  animation-delay: calc(var(--pd-motion-long) * 2);
}
@keyframes ripple {
  from {
    opacity: 0.55;
    scale: 1;
  }
  to {
    opacity: 0;
    scale: 1.28;
  }
}
.words {
  margin: 0;
  display: grid;
  grid-template-columns: auto auto;
  gap: 4px 6px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
  font-weight: 700;
  letter-spacing: -0.2px;
}
.words span {
  padding: 3px 10px;
  border-radius: 9px;
  background: var(--pd-color-surface-raised);
  box-shadow: 0 1px 0 var(--pd-color-border);
}
.wait-title {
  margin: 8px 0 0;
  font-weight: 650;
  font-size: var(--pd-type-subhead-size);
}
.wait-body {
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  max-width: 250px;
}
.pair-actions {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}
.pill-btn {
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  font-weight: 650;
  font-size: var(--pd-type-footnote-size);
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  cursor: pointer;
}
.pill-btn.quiet {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-accent-text);
  box-shadow: 0 0 0 1px var(--pd-color-border);
}

.full-note {
  left: 50%;
  top: auto;
  bottom: 4px;
  translate: -50% 0;
  margin: 0;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}

/* ---------- Relay explanation ---------- */
.scrim {
  inset: 0;
  z-index: 8;
  border: 0;
  background: color-mix(in oklab, var(--pd-color-bg) 40%, transparent);
}
.pop {
  z-index: 9;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  width: min(300px, calc(100% - 32px));
  padding: 16px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 20px 50px -12px rgba(0, 0, 0, 0.35), 0 0 0 1px var(--pd-color-border);
  animation: pop-in var(--spring-ms) var(--spring);
}
@keyframes pop-in {
  from {
    opacity: 0;
    scale: 0.9;
  }
}
.pop-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 6px;
  font-weight: 650;
}
.pop-body {
  margin: 0 0 12px;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
}

/* Socket dropped: the whole table dims at once (M2), the banner explains it. */
.offline .seats,
.offline .lines,
.offline .pile {
  opacity: 0.5;
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}

/* ---------- Reduced motion: cards fade at their destination, lines still fill ---------- */
@media (prefers-reduced-motion: reduce) {
  .card,
  .card.phase-travel,
  .seat,
  .seat.me,
  .spot,
  .seat-enter-active {
    transition: opacity 150ms linear;
  }
  .card-enter-from {
    opacity: 0;
  }
  .ripple,
  .flash-ring {
    animation: none;
  }
  .pop {
    animation: none;
  }
  .seat :deep(.avatar),
  .medallion,
  .count {
    transition: none;
  }
}
</style>
