<template>
  <div class="stage" :class="{ framed: frameSize }">
    <div class="frame" :class="[frameSize ? `frame-${frameSize}` : '']" :data-skin="tokenSkin" :data-scheme="scheme" :data-look="concept === 'orbit' ? lookState.look : undefined"
      :style="vars">
      <component :is="conceptComponent" v-if="mode === 'room'" :room="room" />
      <component :is="conceptComponent" v-else :event="event" :view="mode" />
    </div>
  </div>

  <!-- PROTOTYPE switcher: not part of the design -->
  <div ref="bar" class="proto-bar" :class="{ open: panelOpen, corner: !frameSize && !pos, moved: pos, below: pos && pos.y < viewportH / 2, 'right-side': pos && pos.x > viewport / 2 }"
    :style="pos ? { left: `${pos.x}px`, top: `${pos.y}px` } : undefined" role="region" aria-label="Prototype controls">
    <div v-if="panelOpen" class="proto-panel">
      <label>Concept
        <select v-model="concept">
          <option v-for="(label, key) in CONCEPTS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label v-if="concept === 'orbit'">Orbit drawing
        <select v-model="lookState.look">
          <option v-for="(l, key) in LOOKS" :key="key" :value="key">{{ l.label }}: {{ l.note }}</option>
        </select>
      </label>
      <label>Screen
        <select v-model="mode">
          <option v-for="(label, key) in MODES" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label>Look
        <select v-model="skinChoice">
          <option value="auto">Match this device ({{ detected }})</option>
          <option value="ios">iOS</option>
          <option value="android">Android</option>
          <option value="mac">macOS</option>
          <option value="windows">Windows</option>
        </select>
      </label>
      <label>Light / dark
        <select v-model="schemeChoice">
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label>Frame
        <select v-model="frameChoice">
          <option value="auto">Auto</option>
          <option value="phone">Phone</option>
          <option value="tablet">Tablet</option>
          <option value="projector">Projector (16:9)</option>
          <option value="none">Full window</option>
        </select>
      </label>
      <label v-if="concept === 'orbit'">Theme
        <select v-model="lookState.theme">
          <option v-for="(t, key) in THEMES" :key="key" :value="key">{{ t.label }}</option>
        </select>
      </label>
      <label v-if="concept === 'lanes' || (concept === 'orbit' && lookState.theme === 'hue')">Signature colour
        <span class="swatches">
          <button v-for="h in HUES" :key="h" type="button" class="swatch" :class="{ on: hue === h }"
            :style="{ background: `oklch(0.62 0.17 ${h})` }" :aria-label="`Hue ${h}`" @click="hue = h"></button>
        </span>
      </label>
      <label v-if="mode === 'room'">Situation
        <select v-model="scenario">
          <option v-for="(label, key) in SCENARIOS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <label v-else>Situation
        <select v-model="eventScenario">
          <option v-for="(label, key) in EVENT_SCENARIOS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <div v-if="mode !== 'room'" class="sim">
        <span>Simulate</span>
        <button type="button" @click="peopleJoin(event)">5 people join</button>
        <button type="button" @click="peopleLeave(event)">5 people leave</button>
        <button v-if="mode !== 'host'" type="button" @click="hostPosts(event)">Host posts something</button>
        <button v-if="mode === 'attendee'" type="button" @click="reloadHistory(event)">Open the link again</button>
        <button type="button" :disabled="event.phase !== 'live'" @click="endEvent(event)">Host ends the event</button>
      </div>
      <div v-else class="sim">
        <span>Simulate</span>
        <button type="button" @click="joinDevice(room)">A device joins</button>
        <button type="button" @click="receive(room)">Something arrives</button>
        <button type="button" :disabled="!room.devices.length" @click="leaveLast">A device leaves</button>
        <button type="button" @click="dropConnection(room)">Connection drops</button>
      </div>
    </div>
    <div class="proto-pill">
      <span class="grip" title="Drag to move · double-click to put back" aria-hidden="true" @pointerdown="dragStart" @dblclick="resetPos">⠿</span>
      <button type="button" aria-label="Previous" @click="step(-1)">‹</button>
      <span class="proto-label" @pointerdown="dragStart" @dblclick="resetPos"><b>{{ concept === "orbit" ? `Orbit: ${LOOKS[lookState.look].label}` : CONCEPTS[concept] }}</b><small>{{ conceptNote }}</small></span>
      <button type="button" aria-label="Next" @click="step(1)">›</button>
      <button type="button" class="gear" :aria-expanded="panelOpen" aria-label="Prototype settings" @click="panelOpen = !panelOpen">⚙</button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "vue";
import { cssVariables, skinTokens, type Scheme, type SkinName } from "../design/tokens";
import { hierarchyVars, terminalTokens, THEME_ORDER, THEMES, themeFor, type ThemeId } from "./concepts/orbit/terminal";
import { LOOK_ORDER, LOOKS, lookState, type OrbitLook } from "./concepts/orbit/looks";
import { createRoom, dropConnection, joinDevice, leaveDevice, loadScenario, receive, SCENARIOS, type Scenario } from "./mock";
import { createEvent, endEvent, EVENT_SCENARIOS, hostPosts, loadEventScenario, peopleJoin, peopleLeave, reloadHistory, type EventScenario } from "./mock-event";
import NativeRoom from "./concepts/NativeRoom.vue";
import NativeEvent from "./concepts/NativeEvent.vue";
import OrbitRoom from "./concepts/OrbitRoom.vue";
import OrbitEvent from "./concepts/OrbitEvent.vue";
import LanesRoom from "./concepts/LanesRoom.vue";
import LanesEvent from "./concepts/LanesEvent.vue";

const CONCEPTS = {
  native: "Native",
  orbit: "Signature: Orbit",
  lanes: "Signature: Lanes",
} as const;
type Concept = keyof typeof CONCEPTS;
const ORDER = Object.keys(CONCEPTS) as Concept[];
const COMPONENTS = { native: markRaw(NativeRoom), orbit: markRaw(OrbitRoom), lanes: markRaw(LanesRoom) };
const EVENT_COMPONENTS = { native: markRaw(NativeEvent), orbit: markRaw(OrbitEvent), lanes: markRaw(LanesEvent) };
const MODES = { room: "Room", host: "Event: host", presenter: "Event: projector", attendee: "Event: attendee" } as const;
type Mode = keyof typeof MODES;
const HUES = [0, 30, 60, 100, 150, 190, 220, 260, 290, 330];

/** The default-skin rule from guidelines/11-adaptation.md §1. */
function detectSkin(): Exclude<SkinName, "signature"> {
  const ua = navigator.userAgent;
  const uaPlatform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform;
  if (CSS.supports("-webkit-touch-callout", "none") || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (uaPlatform === "Android" || /Android/.test(ua)) return "android";
  if (uaPlatform === "macOS" || /Macintosh/.test(ua)) return "mac";
  return "windows";
}

const POS_KEY = "proto-bar-pos";
function readPos(): { x: number; y: number } | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
    if (v && typeof v === "object" && "x" in v && "y" in v && typeof v.x === "number" && typeof v.y === "number") {
      return { x: Math.min(v.x, innerWidth - 200), y: Math.min(v.y, innerHeight - 52) };
    }
  } catch {
    /* ignore a bad saved value */
  }
  return null;
}

const params = new URLSearchParams(location.search);
const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const v = params.get(key) as T | null;
  return v && allowed.includes(v) ? v : fallback;
};

export default defineComponent({
  setup: () => ({ THEMES, LOOKS, lookState, CONCEPTS, SCENARIOS, EVENT_SCENARIOS, MODES, HUES, joinDevice, receive, dropConnection, peopleJoin, peopleLeave, hostPosts, reloadHistory, endEvent }),
  data() {
    lookState.look = pick<OrbitLook>("look", LOOK_ORDER, "classic");
    // Orbit's default is black and white; other themes are opt-in.
    lookState.theme = pick<ThemeId>("theme", THEME_ORDER, "mono");
    const room = createRoom();
    const scenario = pick<Scenario>("scenario", Object.keys(SCENARIOS) as Scenario[], "busy");
    loadScenario(room, scenario);
    const event = createEvent();
    const eventScenario = pick<EventScenario>("event", Object.keys(EVENT_SCENARIOS) as EventScenario[], "live");
    loadEventScenario(event, eventScenario);
    return {
      room,
      scenario,
      event,
      eventScenario,
      mode: pick<Mode>("mode", Object.keys(MODES) as Mode[], "room"),
      concept: pick<Concept>("concept", ORDER, "native"),
      skinChoice: pick("skin", ["auto", "ios", "android", "mac", "windows"] as const, "auto"),
      schemeChoice: pick("scheme", ["system", "light", "dark"] as const, "system"),
      frameChoice: pick("frame", ["auto", "phone", "tablet", "projector", "none"] as const, "auto"),
      hue: Number(params.get("hue") ?? 0) || 0,
      detected: detectSkin(),
      systemDark: matchMedia("(prefers-color-scheme: dark)").matches,
      moreContrast: matchMedia("(prefers-contrast: more)").matches,
      coarse: matchMedia("(pointer: coarse)").matches,
      viewport: innerWidth,
      viewportH: innerHeight,
      panelOpen: false,
      pos: readPos(),
      drag: null as null | { dx: number; dy: number; startX: number; startY: number; moved: boolean },
    };
  },
  computed: {
    conceptComponent(): unknown {
      return this.mode === "room" ? COMPONENTS[this.concept] : EVENT_COMPONENTS[this.concept];
    },
    platformSkin(): Exclude<SkinName, "signature"> {
      return this.skinChoice === "auto" ? this.detected : this.skinChoice;
    },
    tokenSkin(): SkinName {
      return this.concept === "native" ? this.platformSkin : "signature";
    },
    scheme(): Scheme {
      // Phosphor and Amber are dark-only, Paper is light-only.
      const fixed = this.concept === "orbit" ? THEMES[lookState.theme].scheme : null;
      if (fixed) return fixed;
      return this.schemeChoice === "system" ? (this.systemDark ? "dark" : "light") : this.schemeChoice;
    },
    frameSize(): "phone" | "tablet" | "projector" | null {
      if (this.frameChoice === "none") return null;
      if (this.frameChoice !== "auto") return this.viewport > 500 ? this.frameChoice : null;
      // The projector view is a 16:9 screen; attendees are on phones.
      if (this.mode === "presenter") return this.viewport > 900 ? "projector" : null;
      if (this.mode === "attendee") return this.viewport > 600 ? "phone" : null;
      const mobile = this.platformSkin === "ios" || this.platformSkin === "android";
      return mobile && this.viewport > 600 ? "phone" : null;
    },
    vars(): Record<string, string> {
      const pointer = this.frameSize || this.coarse ? "coarse" : "fine";
      const tokens = skinTokens(this.tokenSkin, { scheme: this.scheme, hue: this.hue, contrastMore: this.moreContrast, pointer });
      if (this.concept !== "orbit") return cssVariables(tokens);
      const theme = themeFor(lookState.theme, this.scheme, tokens);
      return { ...cssVariables(terminalTokens(tokens, theme)), ...hierarchyVars(theme) };
    },
    conceptNote(): string {
      const look = { ios: "iOS", android: "Android", mac: "macOS", windows: "Windows" }[this.platformSkin];
      const where = this.mode === "room" ? "" : `${MODES[this.mode].replace("Event: ", "event ")} · `;
      return this.concept === "native" ? `${where}${look} look · ${this.scheme}` : `${where}on ${look} · ${this.scheme}`;
    },
  },
  watch: {
    scenario(value: Scenario) {
      loadScenario(this.room, value);
      this.sync();
    },
    eventScenario(value: EventScenario) {
      loadEventScenario(this.event, value);
      this.sync();
    },
    mode: "sync",
    concept: "sync",
    skinChoice: "sync",
    schemeChoice: "sync",
    frameChoice: "sync",
    hue: "sync",
    "lookState.theme": "sync",
    "lookState.look": "sync",
  },
  mounted() {
    addEventListener("resize", () => {
      this.viewport = innerWidth;
      this.viewportH = innerHeight;
      if (this.pos) this.pos = this.clamp(this.pos.x, this.pos.y);
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => (this.systemDark = e.matches));
    addEventListener("keydown", (e) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") this.step(-1);
      if (e.key === "ArrowRight") this.step(1);
    });
  },
  methods: {
    /** The switcher can be dragged anywhere by its grip or label; the spot is remembered. */
    dragStart(e: PointerEvent) {
      if (e.button !== 0) return;
      const bar = this.$refs.bar as HTMLElement;
      const r = bar.getBoundingClientRect();
      this.drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, startX: e.clientX, startY: e.clientY, moved: false };
      e.preventDefault();
      const move = (ev: PointerEvent) => {
        const d = this.drag;
        if (!d) return;
        if (!d.moved && Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < 4) return;
        d.moved = true;
        this.pos = this.clamp(ev.clientX - d.dx, ev.clientY - d.dy);
      };
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        if (this.drag?.moved && this.pos) localStorage.setItem(POS_KEY, JSON.stringify(this.pos));
        this.drag = null;
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    },
    clamp(x: number, y: number): { x: number; y: number } {
      const bar = this.$refs.bar as HTMLElement | undefined;
      const pill = bar?.querySelector<HTMLElement>(".proto-pill");
      const w = pill?.offsetWidth ?? 300;
      const h = pill?.offsetHeight ?? 48;
      return { x: Math.max(4, Math.min(innerWidth - w - 4, x)), y: Math.max(4, Math.min(innerHeight - h - 4, y)) };
    },
    resetPos() {
      this.pos = null;
      localStorage.removeItem(POS_KEY);
    },
    step(by: number) {
      // On Orbit the arrows step through its drawings, then on to the next concept.
      if (this.concept === "orbit") {
        const j = LOOK_ORDER.indexOf(lookState.look) + by;
        if (j >= 0 && j < LOOK_ORDER.length) {
          lookState.look = LOOK_ORDER[j]!;
          return;
        }
      }
      const i = ORDER.indexOf(this.concept);
      this.concept = ORDER[(i + by + ORDER.length) % ORDER.length]!;
      if (this.concept === "orbit") lookState.look = by > 0 ? LOOK_ORDER[0]! : LOOK_ORDER[LOOK_ORDER.length - 1]!;
    },
    leaveLast() {
      const last = this.room.devices[this.room.devices.length - 1];
      if (last) leaveDevice(this.room, last.id, true);
    },
    sync() {
      const q = new URLSearchParams({
        concept: this.concept,
        skin: this.skinChoice,
        scheme: this.schemeChoice,
        frame: this.frameChoice,
        hue: String(this.hue),
        theme: lookState.theme,
        scenario: this.scenario,
        mode: this.mode,
        event: this.eventScenario,
        look: lookState.look,
      });
      history.replaceState(null, "", `?${q}`);
    },
  },
});
</script>

<style>
html,
body,
#app {
  margin: 0;
  height: 100%;
}
body {
  background: #2a2a2e;
  -webkit-tap-highlight-color: transparent;
}
.stage {
  height: 100%;
}
.stage.framed {
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 30% 20%, #3a3a40, #1d1d20);
  padding: 24px 24px 96px;
  box-sizing: border-box;
}
.frame {
  height: 100%;
  width: 100%;
  overflow: hidden;
  position: relative;
}
/* Orbit is a terminal / TUI look: nothing in it is rounded, not even pills and avatars. */
.frame[data-look] *,
.frame[data-look] *::before,
.frame[data-look] *::after {
  border-radius: 0 !important;
}
.frame-phone {
  width: 390px;
  height: min(844px, 100%);
  border-radius: 48px;
  box-shadow: 0 0 0 10px #0b0b0c, 0 0 0 11px #444, 0 30px 80px rgba(0, 0, 0, 0.5);
}
.frame-tablet {
  width: min(1024px, 100%);
  height: min(768px, 100%);
  border-radius: 28px;
  box-shadow: 0 0 0 12px #0b0b0c, 0 30px 80px rgba(0, 0, 0, 0.5);
}
.frame-projector {
  width: min(1280px, 100%, (100vh - 140px) * 16 / 9);
  height: auto;
  aspect-ratio: 16 / 9;
  border-radius: 6px;
  box-shadow: 0 0 0 8px #0b0b0c, 0 30px 80px rgba(0, 0, 0, 0.5);
}
.frame * {
  box-sizing: border-box;
}

/* Prototype bar: deliberately unlike any skin */
.proto-bar {
  position: fixed;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  z-index: 1000;
  font: 13px/1.3 ui-monospace, Menlo, monospace;
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 16px);
}
.proto-bar.corner {
  left: auto;
  right: 12px;
  top: 64px;
  bottom: auto;
  transform: none;
  align-items: flex-end;
  flex-direction: column-reverse;
}
.proto-bar.moved {
  bottom: auto;
  transform: none;
  max-width: none;
}
/* The panel opens towards the side of the screen with room: below or above, left or right. */
.proto-bar.moved .proto-panel {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  max-height: min(50vh, 420px);
}
.proto-bar.moved.below .proto-panel {
  bottom: auto;
  top: calc(100% + 8px);
}
.proto-bar.moved.right-side .proto-panel {
  left: auto;
  right: 0;
}
.grip,
.proto-label {
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.grip {
  color: #ff0;
  opacity: 0.7;
  font-size: 18px;
  padding: 0 2px 0 8px;
}
.proto-bar.corner .proto-label {
  min-width: 0;
}
.proto-pill,
.proto-panel {
  background: #111;
  border: 1px solid #ff0;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
}
.proto-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  border-radius: 999px;
  padding: 4px;
}
.proto-pill button {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 0;
  background: #2b2b2b;
  color: #ff0;
  font-size: 20px;
  cursor: pointer;
}
.proto-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 190px;
  padding: 0 6px;
}
.proto-label small {
  color: #bbb;
}
.proto-panel {
  border-radius: 14px;
  padding: 12px;
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  width: min(720px, calc(100vw - 16px));
  max-height: 50vh;
  overflow-y: auto;
}
.proto-panel label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: #bbb;
}
.proto-panel select {
  font: inherit;
  padding: 6px;
  border-radius: 6px;
  background: #222;
  color: #fff;
  border: 1px solid #555;
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
}
.swatch.on {
  border-color: #fff;
}
.sim {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  color: #bbb;
}
.sim button {
  font: inherit;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid #555;
  background: #222;
  color: #ff0;
  cursor: pointer;
}
.sim button:disabled {
  opacity: 0.4;
}
</style>
