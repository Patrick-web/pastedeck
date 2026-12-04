<template>
  <div class="stage" :class="{ framed: frameSize }">
    <div class="frame" :class="frameSize ? `frame-${frameSize}` : ''" :data-skin="tokenSkin" :data-scheme="scheme"
      :style="vars">
      <component :is="conceptComponent" :room="room" />
    </div>
  </div>

  <!-- PROTOTYPE switcher: not part of the design -->
  <div class="proto-bar" :class="{ open: panelOpen, corner: !frameSize }" role="region" aria-label="Prototype controls">
    <div v-if="panelOpen" class="proto-panel">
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
          <option value="none">Full window</option>
        </select>
      </label>
      <label v-if="concept !== 'native'">Signature colour
        <span class="swatches">
          <button v-for="h in HUES" :key="h" type="button" class="swatch" :class="{ on: hue === h }"
            :style="{ background: `oklch(0.62 0.17 ${h})` }" :aria-label="`Hue ${h}`" @click="hue = h"></button>
        </span>
      </label>
      <label>Situation
        <select v-model="scenario">
          <option v-for="(label, key) in SCENARIOS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <div class="sim">
        <span>Simulate</span>
        <button type="button" @click="joinDevice(room)">A device joins</button>
        <button type="button" @click="receive(room)">Something arrives</button>
        <button type="button" :disabled="!room.devices.length" @click="leaveLast">A device leaves</button>
        <button type="button" @click="dropConnection(room)">Connection drops</button>
      </div>
    </div>
    <div class="proto-pill">
      <button type="button" aria-label="Previous concept" @click="step(-1)">‹</button>
      <span class="proto-label"><b>{{ CONCEPTS[concept] }}</b><small>{{ conceptNote }}</small></span>
      <button type="button" aria-label="Next concept" @click="step(1)">›</button>
      <button type="button" class="gear" :aria-expanded="panelOpen" aria-label="Prototype settings" @click="panelOpen = !panelOpen">⚙</button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "vue";
import { cssVariables, skinTokens, type Scheme, type SkinName } from "../design/tokens";
import { createRoom, dropConnection, joinDevice, leaveDevice, loadScenario, receive, SCENARIOS, type Scenario } from "./mock";
import NativeRoom from "./concepts/NativeRoom.vue";
import TableRoom from "./concepts/TableRoom.vue";
import OrbitRoom from "./concepts/OrbitRoom.vue";
import LanesRoom from "./concepts/LanesRoom.vue";

const CONCEPTS = {
  native: "Native",
  table: "Signature: The table",
  orbit: "Signature: Orbit",
  lanes: "Signature: Lanes",
} as const;
type Concept = keyof typeof CONCEPTS;
const ORDER = Object.keys(CONCEPTS) as Concept[];
const COMPONENTS = { native: markRaw(NativeRoom), table: markRaw(TableRoom), orbit: markRaw(OrbitRoom), lanes: markRaw(LanesRoom) };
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

const params = new URLSearchParams(location.search);
const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const v = params.get(key) as T | null;
  return v && allowed.includes(v) ? v : fallback;
};

export default defineComponent({
  setup: () => ({ CONCEPTS, SCENARIOS, HUES, joinDevice, receive, dropConnection }),
  data() {
    const room = createRoom();
    const scenario = pick<Scenario>("scenario", Object.keys(SCENARIOS) as Scenario[], "busy");
    loadScenario(room, scenario);
    return {
      room,
      scenario,
      concept: pick<Concept>("concept", ORDER, "native"),
      skinChoice: pick("skin", ["auto", "ios", "android", "mac", "windows"] as const, "auto"),
      schemeChoice: pick("scheme", ["system", "light", "dark"] as const, "system"),
      frameChoice: pick("frame", ["auto", "phone", "tablet", "none"] as const, "auto"),
      hue: Number(params.get("hue") ?? 0) || 0,
      detected: detectSkin(),
      systemDark: matchMedia("(prefers-color-scheme: dark)").matches,
      moreContrast: matchMedia("(prefers-contrast: more)").matches,
      coarse: matchMedia("(pointer: coarse)").matches,
      viewport: innerWidth,
      panelOpen: false,
    };
  },
  computed: {
    conceptComponent(): unknown {
      return COMPONENTS[this.concept];
    },
    platformSkin(): Exclude<SkinName, "signature"> {
      return this.skinChoice === "auto" ? this.detected : this.skinChoice;
    },
    tokenSkin(): SkinName {
      return this.concept === "native" ? this.platformSkin : "signature";
    },
    scheme(): Scheme {
      return this.schemeChoice === "system" ? (this.systemDark ? "dark" : "light") : this.schemeChoice;
    },
    frameSize(): "phone" | "tablet" | null {
      if (this.frameChoice === "none") return null;
      if (this.frameChoice !== "auto") return this.viewport > 500 ? this.frameChoice : null;
      const mobile = this.platformSkin === "ios" || this.platformSkin === "android";
      return mobile && this.viewport > 600 ? "phone" : null;
    },
    vars(): Record<string, string> {
      const pointer = this.frameSize || this.coarse ? "coarse" : "fine";
      return cssVariables(skinTokens(this.tokenSkin, { scheme: this.scheme, hue: this.hue, contrastMore: this.moreContrast, pointer }));
    },
    conceptNote(): string {
      const look = { ios: "iOS", android: "Android", mac: "macOS", windows: "Windows" }[this.platformSkin];
      return this.concept === "native" ? `${look} look · ${this.scheme}` : `on ${look} · ${this.scheme}`;
    },
  },
  watch: {
    scenario(value: Scenario) {
      loadScenario(this.room, value);
      this.sync();
    },
    concept: "sync",
    skinChoice: "sync",
    schemeChoice: "sync",
    frameChoice: "sync",
    hue: "sync",
  },
  mounted() {
    addEventListener("resize", () => (this.viewport = innerWidth));
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => (this.systemDark = e.matches));
    addEventListener("keydown", (e) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") this.step(-1);
      if (e.key === "ArrowRight") this.step(1);
    });
  },
  methods: {
    step(by: number) {
      const i = ORDER.indexOf(this.concept);
      this.concept = ORDER[(i + by + ORDER.length) % ORDER.length]!;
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
        scenario: this.scenario,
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
