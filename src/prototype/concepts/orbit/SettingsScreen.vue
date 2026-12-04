<template>
  <div ref="root" class="settings-screen" :class="{ board: details.buttons }">
    <section class="settings" data-test="settings" role="region" aria-labelledby="st-title">
      <header class="st-head">
        <button v-if="page !== 'main'" type="button" class="link-btn back" @click="go('main')">‹ Settings</button>
        <h1 id="st-title" ref="title" tabindex="-1">{{ pageTitle }}</h1>
        <button v-if="page === 'main'" type="button" class="icon-btn" aria-label="Close settings" @click="note('In the app, this closes Settings.')">
          <PIcon name="x" :size="20" />
        </button>
      </header>

      <div class="st-body">
        <!-- ===== Main ===== -->
        <template v-if="page === 'main'">
          <div class="section" role="group" aria-labelledby="sec-device">
            <h2 id="sec-device" class="overline">This device</h2>
            <form v-if="editingName" class="name-edit" @submit.prevent="saveName">
              <label for="st-name" class="name-label">Name</label>
              <input id="st-name" ref="nameInput" v-model="nameDraft" data-test="device-name" maxlength="40" autocomplete="off"
                :aria-describedby="nameDraft.length >= 30 ? 'st-name-count' : undefined" @keydown.esc.prevent="editingName = false" />
              <span v-if="nameDraft.length >= 30" id="st-name-count" class="count" :aria-live="nameDraft.length >= 35 ? 'polite' : 'off'">{{ nameDraft.length }}/40</span>
              <div class="name-btns">
                <button type="button" class="btn" @click="editingName = false">Cancel</button>
                <button type="submit" class="btn primary">Save</button>
              </div>
            </form>
            <PList v-else inset>
              <PListItem as="button" mode="inline" title="Name" :value="nameSaved ? 'Saved' : name" @select="editName">
                <template #leading><PIcon name="phone" :size="18" /></template>
              </PListItem>
            </PList>
          </div>

          <div class="section" role="group" aria-labelledby="sec-look">
            <h2 id="sec-look" class="overline">Appearance</h2>
            <PList inset>
              <PListItem as="button" mode="inline" title="Theme" :value="themeLabel(theme)" @select="go('theme')">
                <template #leading><span class="swatch" :style="swatchStyle(theme)"></span></template>
              </PListItem>
              <!-- (10) Board details: the light / dark choice sits on the board as a jumper row. -->
              <PListItem v-if="details.buttons" mode="stacked" title="Light / dark">
                <template #leading><PIcon name="desktop" :size="18" /></template>
                <template #trailing>
                  <span v-if="fixedScheme" class="fixed" :aria-label="`Light / dark, ${cap(fixedScheme)}, fixed by theme`">{{ cap(fixedScheme) }}</span>
                  <span v-else class="jumper-row" role="radiogroup" aria-label="Light / dark">
                    <button v-for="s in SCHEMES" :key="s" type="button" role="radio" class="jp" :aria-checked="scheme === s"
                      :tabindex="scheme === s ? 0 : -1" @click="setScheme(s)" @keydown="radioKey($event, SCHEMES, scheme, setScheme)">
                      <span class="pins" :class="{ on: scheme === s }" aria-hidden="true"><i></i><i></i></span>
                      <span class="jp-label">{{ SCHEME_LABEL[s] }}</span>
                    </button>
                  </span>
                </template>
              </PListItem>
              <PListItem v-else :as="fixedScheme ? '' : 'button'" mode="inline" title="Light / dark" :value="fixedScheme ? cap(fixedScheme) : SCHEME_LABEL[scheme]"
                :class="{ disabled: !!fixedScheme }" :aria-disabled="fixedScheme ? 'true' : undefined" @select="go('scheme')">
                <template #leading><PIcon name="desktop" :size="18" /></template>
              </PListItem>
              <PListItem v-if="theme === 'hue'" as="button" mode="inline" title="Colour" :value="hueName(hue)" @select="go('colour')">
                <template #leading><span class="swatch hue" :style="{ background: hueColour(hue) }"></span></template>
              </PListItem>
            </PList>
          </div>

          <div class="section" role="group" aria-labelledby="sec-sound">
            <h2 id="sec-sound" class="overline">Sound</h2>
            <PList inset>
              <PListItem mode="inline" title="Sound on arrival">
                <template #leading><PIcon name="relay" :size="18" /></template>
                <template #trailing>
                  <button type="button" role="switch" class="sw" :aria-checked="sound" aria-label="Sound on arrival" @click="sound = !sound">
                    <span class="sw-box" aria-hidden="true"><span class="sw-knob"></span><span v-if="details.buttons" class="sw-print">{{ sound ? "ON" : "OFF" }}</span></span><span v-if="!details.buttons" class="sw-text">{{ sound ? "ON" : "OFF" }}</span>
                  </button>
                </template>
              </PListItem>
              <PListItem v-if="canVibrate" mode="inline" title="Vibrate on arrival">
                <template #leading><PIcon name="phone" :size="18" /></template>
                <template #trailing>
                  <button type="button" role="switch" class="sw" :aria-checked="haptics" aria-label="Vibrate on arrival" @click="haptics = !haptics">
                    <span class="sw-box" aria-hidden="true"><span class="sw-knob"></span><span v-if="details.buttons" class="sw-print">{{ haptics ? "ON" : "OFF" }}</span></span><span v-if="!details.buttons" class="sw-text">{{ haptics ? "ON" : "OFF" }}</span>
                  </button>
                </template>
              </PListItem>
            </PList>
          </div>

          <div class="section" role="group" aria-labelledby="sec-kept">
            <h2 id="sec-kept" class="overline">Remembered</h2>
            <PList inset>
              <PListItem mode="stacked" title="Last room" :subtitle="lastRoom ? `${lastRoom.split('-').join(' ')} · 2 h` : ''">
                <template #leading><PIcon name="users" :size="18" /></template>
                <template #trailing>
                  <button v-if="lastRoom" type="button" class="btn small" data-test="forget-last-room" @click="forgetRoom">Forget</button>
                  <span v-else>None</span>
                </template>
              </PListItem>
            </PList>
          </div>

          <div class="section" role="group" aria-labelledby="sec-about">
            <h2 id="sec-about" class="overline">About</h2>
            <PList inset>
              <PListItem as="button" mode="inline" title="Privacy" @select="go('privacy')">
                <template #leading><PIcon name="lock" :size="18" /></template>
                <template #trailing>›</template>
              </PListItem>
              <PListItem as="button" mode="inline" title="Acceptable use" @select="note('In the app, this opens /acceptable-use.html.')">
                <template #leading><PIcon name="open" :size="18" /></template>
                <template #trailing>↗</template>
              </PListItem>
              <PListItem mode="inline" title="Version" value="2.3.0 · a1b2c3d">
                <template #leading><PIcon name="code" :size="18" /></template>
              </PListItem>
            </PList>
          </div>
        </template>

        <!-- ===== Theme ===== -->
        <div v-else-if="page === 'theme'" class="section">
          <ul class="choices" role="radiogroup" aria-label="Theme">
            <li v-for="(id, i) in THEME_ORDER" :key="id">
              <button type="button" role="radio" class="choice" :class="{ on: theme === id }" :aria-checked="theme === id"
                :tabindex="theme === id ? 0 : -1" @click="setTheme(id)" @keydown="radioKey($event, THEME_ORDER, theme, setTheme)">
                <span v-if="details.buttons" class="pins" :class="{ on: theme === id }" aria-hidden="true"><i></i><i></i></span>
                <span class="swatch" :style="swatchStyle(id)" aria-hidden="true"></span>
                <span class="choice-title">{{ themeLabel(id) }}</span>
                <span class="choice-value">{{ themeValue(id) }}</span>
                <span v-if="details.buttons" class="ref" aria-hidden="true">{{ i + 1 }}</span>
              </button>
            </li>
          </ul>
        </div>

        <!-- ===== Light / dark (plain look; the board shows it as a jumper row) ===== -->
        <div v-else-if="page === 'scheme'" class="section">
          <ul class="choices" role="radiogroup" aria-label="Light / dark">
            <li v-for="s in SCHEMES" :key="s">
              <button type="button" role="radio" class="choice" :class="{ on: scheme === s }" :aria-checked="scheme === s"
                :tabindex="scheme === s ? 0 : -1" @click="setScheme(s)" @keydown="radioKey($event, SCHEMES, scheme, setScheme)">
                <span v-if="details.buttons" class="pins" :class="{ on: scheme === s }" aria-hidden="true"><i></i><i></i></span>
                <span class="choice-title">{{ SCHEME_LABEL[s] }}</span>
              </button>
            </li>
          </ul>
        </div>

        <!-- ===== Colour ===== -->
        <div v-else-if="page === 'colour'" class="section">
          <ul class="choices" role="radiogroup" aria-label="Colour">
            <li v-for="h in HUE_VALUES" :key="h">
              <button type="button" role="radio" class="choice" :class="{ on: hue === h }" :aria-checked="hue === h"
                :tabindex="hue === h ? 0 : -1" @click="setHue(h)" @keydown="radioKey($event, HUE_VALUES, hue, setHue)">
                <span v-if="details.buttons" class="pins" :class="{ on: hue === h }" aria-hidden="true"><i></i><i></i></span>
                <span class="swatch hue" :style="{ background: hueColour(h) }" aria-hidden="true"></span>
                <span class="choice-title">{{ hueName(h) }}</span>
              </button>
            </li>
          </ul>
        </div>

        <!-- ===== Privacy ===== -->
        <div v-else class="section privacy">
          <p class="lead">Nothing is stored. Pastes go straight to the other devices, encrypted, or through a relay that can’t read them.</p>
          <table>
            <thead><tr><th scope="col">What</th><th scope="col">Where</th><th scope="col">How long</th></tr></thead>
            <tbody>
              <tr v-for="row in PRIVACY" :key="row[0]"><th scope="row">{{ row[0] }}</th><td>{{ row[1] }}</td><td>{{ row[2] }}</td></tr>
            </tbody>
          </table>
          <button type="button" class="btn destructive" @click="confirmAll = true">Forget everything</button>
        </div>
      </div>
    </section>

    <div v-if="confirmAll" class="scrim" @click.self="confirmAll = false" @keydown.esc="confirmAll = false">
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="fa-title" aria-describedby="fa-body">
        <h2 id="fa-title">Forget everything on this device?</h2>
        <p id="fa-body">Name, last room and settings reset.</p>
        <div class="row-btns">
          <button ref="cancel" type="button" class="btn" @click="confirmAll = false">Cancel</button>
          <button type="button" class="btn destructive" @click="forgetAll">Forget everything</button>
        </div>
      </div>
    </div>

    <div v-if="toast" class="notice" role="status" @focusin="pauseToast" @focusout="resumeToast">
      <span>{{ toast.text }}</span>
      <button v-if="toast.undo" type="button" class="link-btn" @click="undo">Undo</button>
    </div>
  </div>
</template>

<script lang="ts">
/**
 * PROTOTYPE: Settings (docs/design/guidelines/components/settings.md).
 * Theme changes the prototype live through themeState. Light / dark and colour live in the prototype
 * switcher's state (PrototypeApp); this screen reads and writes them through its parent so they preview live too.
 * Board details (group "buttons"): switches become DIP switches (9), radio groups become jumper rows (10).
 */
import { defineComponent, type ComponentPublicInstance } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PList from "../../parts/PList.vue";
import PListItem from "../../parts/PListItem.vue";
import { details } from "../../details";
import { THEME_ORDER, THEMES, themeState, type ThemeId } from "./terminal";

type SchemeChoice = "system" | "light" | "dark";
type Page = "main" | "theme" | "scheme" | "colour" | "privacy";

const SCHEMES: SchemeChoice[] = ["system", "light", "dark"];
const SCHEME_LABEL: Record<SchemeChoice, string> = { system: "System", light: "Light", dark: "Dark" };
const HUE_NAMES = ["Red", "Orange", "Amber", "Lime", "Green", "Teal", "Cyan", "Blue", "Indigo", "Violet", "Pink", "Rose"];
const HUE_VALUES = HUE_NAMES.map((_, i) => i * 30);
const DEFAULT_NAME = "Amber iPhone";
const DEFAULT_ROOM = "maple-river-tiger-cloud";
const PAGE_TITLE: Record<Page, string> = { main: "Settings", theme: "Theme", scheme: "Light / dark", colour: "Colour", privacy: "Privacy" };

/** Base and ink of each theme, for the 16 px diagonal swatch (terminal.ts values). */
const SWATCH: Record<ThemeId, [string, string]> = {
  mono: ["#ffffff", "#000000"],
  phosphor: ["#020a04", "#5cff8a"],
  amber: ["#0d0700", "#ffb000"],
  paper: ["#f4f1ea", "#1a1814"],
  hue: ["#ffffff", "oklch(0.62 0.17 0)"],
};

const PRIVACY: [string, string, string][] = [
  ["Room pastes and files", "Nowhere. Straight to the other devices, encrypted; through Cloudflare’s relay if needed, still end-to-end encrypted", "Never stored"],
  ["Room code, device names", "In the room on Cloudflare, in memory, to introduce devices", "Until the last device leaves"],
  ["Relay credentials", "The room’s storage on Cloudflare", "Deleted when the room empties"],
  ["Event posts and files", "On Cloudflare, encrypted in the host’s browser; the key is only in the link", "Until the event is deleted"],
  ["Your IP address", "Seen by Cloudflare per connection; used for the connection limit", "Not kept by Paste Deck"],
  ["On this device", "Name, id, last room, theme, sound", "Until you forget them or clear site data"],
];

/** The prototype switcher's knobs (PrototypeApp data), so light / dark and colour apply live. */
interface AppKnobs {
  schemeChoice: SchemeChoice;
  hue: number;
}
function appKnobs(parent: ComponentPublicInstance | null): AppKnobs | null {
  const data: unknown = parent?.$data;
  if (data && typeof data === "object" && "schemeChoice" in data && "hue" in data) return data as AppKnobs;
  return null;
}

export default defineComponent({
  components: { PIcon, PList, PListItem },
  setup: () => ({ details, themeState, THEME_ORDER, SCHEMES, SCHEME_LABEL, HUE_VALUES, PRIVACY }),
  data: () => ({
    page: "main" as Page,
    name: DEFAULT_NAME,
    nameDraft: "",
    editingName: false,
    nameSaved: false,
    sound: false,
    haptics: true,
    canVibrate: "vibrate" in navigator,
    lastRoom: DEFAULT_ROOM as string | null,
    confirmAll: false,
    toast: null as null | { text: string; undo?: () => void },
    toastTimer: 0,
    savedTimer: 0,
  }),
  computed: {
    theme(): ThemeId {
      return themeState.theme;
    },
    fixedScheme(): "light" | "dark" | null {
      return THEMES[themeState.theme].scheme;
    },
    scheme(): SchemeChoice {
      return appKnobs(this.$parent)?.schemeChoice ?? "system";
    },
    hue(): number {
      return appKnobs(this.$parent)?.hue ?? 0;
    },
    pageTitle(): string {
      return PAGE_TITLE[this.page];
    },
  },
  beforeUnmount() {
    clearTimeout(this.toastTimer);
    clearTimeout(this.savedTimer);
  },
  methods: {
    cap(s: string): string {
      return s.charAt(0).toUpperCase() + s.slice(1);
    },
    themeLabel(id: ThemeId): string {
      // THEMES order and labels, shortened as settings.md asks.
      return id === "mono" ? "Mono" : id === "phosphor" ? "Phosphor" : THEMES[id].label;
    },
    themeValue(id: ThemeId): string {
      const fixed = THEMES[id].scheme;
      return fixed === "dark" ? "Dark only" : fixed === "light" ? "Light only" : "Light / dark";
    },
    swatchStyle(id: ThemeId): Record<string, string> {
      const [base, ink] = id === "hue" ? ["#ffffff", this.hueColour(this.hue)] : SWATCH[id];
      return { background: `linear-gradient(135deg, ${base} 50%, ${ink} 50%)` };
    },
    hueColour(h: number): string {
      return `oklch(0.62 0.17 ${h})`;
    },
    hueName(h: number): string {
      return HUE_NAMES[Math.round(h / 30) % 12] ?? "Red";
    },
    go(page: Page) {
      this.page = page;
      this.$nextTick(() => {
        if (page === "main") (this.$refs.title as HTMLElement | undefined)?.focus();
        else (this.$refs.root as HTMLElement | undefined)?.querySelector<HTMLElement>('[role="radio"][tabindex="0"], .choices button, .privacy table')?.focus();
      });
    },
    setTheme(id: ThemeId) {
      themeState.theme = id;
    },
    setScheme(s: SchemeChoice) {
      const app = appKnobs(this.$parent);
      if (app) app.schemeChoice = s;
    },
    setHue(h: number) {
      const app = appKnobs(this.$parent);
      if (app) app.hue = h;
    },
    /** Radio groups: arrow keys move, selection follows focus. */
    radioKey<T>(e: KeyboardEvent, options: readonly T[], current: T, set: (v: T) => void) {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = options.indexOf(current);
      const next = options[(i + step + options.length) % options.length];
      if (next === undefined) return;
      set(next);
      const group = (e.currentTarget as HTMLElement).closest('[role="radiogroup"]');
      this.$nextTick(() => group?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus());
    },
    editName() {
      this.nameDraft = this.name;
      this.editingName = true;
      this.$nextTick(() => (this.$refs.nameInput as HTMLInputElement | undefined)?.select());
    },
    saveName() {
      const v = this.nameDraft.trim();
      this.editingName = false;
      if (!v) {
        this.name = DEFAULT_NAME;
        this.showToast(`Reset to ${DEFAULT_NAME}`);
        return;
      }
      this.name = v;
      this.nameSaved = true;
      clearTimeout(this.savedTimer);
      this.savedTimer = window.setTimeout(() => (this.nameSaved = false), 2000);
    },
    forgetRoom() {
      const code = this.lastRoom;
      if (!code) return;
      this.lastRoom = null;
      this.showToast(`Forgot ${code.split("-").join(" ")}`, () => (this.lastRoom = code));
    },
    forgetAll() {
      this.confirmAll = false;
      this.name = "Teal iPhone";
      this.lastRoom = null;
      this.sound = false;
      this.haptics = true;
      themeState.theme = "mono";
      this.setScheme("system");
      this.showToast("Now Teal iPhone");
    },
    note(text: string) {
      this.showToast(text);
    },
    showToast(text: string, undo?: () => void) {
      this.toast = undo ? { text, undo } : { text };
      this.resumeToast();
    },
    pauseToast() {
      clearTimeout(this.toastTimer);
    },
    resumeToast() {
      clearTimeout(this.toastTimer);
      this.toastTimer = window.setTimeout(() => (this.toast = null), this.toast?.undo ? 10_000 : 3000);
    },
    undo() {
      this.toast?.undo?.();
      this.toast = null;
    },
  },
});
</script>

<style scoped>
.settings-screen {
  container: settings / inline-size;
  position: relative;
  height: 100%;
  overflow: auto;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
}
.settings {
  min-height: 100%;
  background: var(--pd-color-surface-overlay);
  border-top: 1px solid var(--pd-color-border-strong);
}
@container settings (min-width: 840px) {
  .settings {
    width: 400px;
    min-height: 100%;
    border-top: 0;
    border-right: 1px solid var(--pd-color-border-strong);
  }
}
.st-head {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 56px;
  padding: 0 8px 0 var(--pd-size-margin);
  background: var(--pd-color-surface-overlay);
  border-bottom: 1px solid var(--pd-color-border-strong);
}
.st-head h1 {
  flex: 1;
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size, 20px);
  font-weight: 600;
  outline: none;
}
.back {
  flex: none;
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  display: grid;
  place-items: center;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  cursor: pointer;
}
.link-btn {
  border: 0;
  background: none;
  padding: 6px 0;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.st-body {
  padding: 8px var(--pd-size-margin) 32px;
}
.section {
  padding-top: 16px;
}
.overline {
  margin: 0 0 2px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
}
.section :deep(.p-list) {
  --pad-y: 8px;
}
.disabled :deep(.p-title),
.disabled :deep(.p-lead) {
  color: var(--pd-color-text-muted);
}
.swatch {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
  border: 1px solid var(--pd-color-border-strong);
}

/* Name field: sunken, strong border, counter from 30. */
.name-edit {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px 8px;
  align-items: center;
  padding: 8px 0;
}
.name-label {
  grid-column: 1 / -1;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.name-edit input {
  min-height: 40px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-text);
  font: inherit;
  font-size: max(16px, var(--pd-type-body-size));
}
.name-edit input:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 1px;
}
.count {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-secondary);
}
.name-btns {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Buttons (plain look); the board look comes from details-buttons.css. */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: min(var(--pd-size-target), 40px);
  padding: 0 14px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.btn.small {
  min-height: 32px;
  padding: 0 10px;
  font-size: var(--pd-type-footnote-size);
}
.btn.primary {
  background: var(--pd-color-accent);
  border-color: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.btn.destructive {
  background: var(--pd-color-danger);
  border-color: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.btn:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}

/* Switch (plain): 36 × 20 box, 16 px square knob; on = inverse fill. ON / OFF beside it. */
.sw {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  border: 0;
  background: none;
  color: var(--pd-color-text-secondary);
  cursor: pointer;
}
.sw-box {
  position: relative;
  width: 36px;
  height: 20px;
  border: 1px solid var(--pd-color-border-strong);
  background: transparent;
}
.sw-knob {
  position: absolute;
  top: 1px;
  left: 1px;
  width: 16px;
  height: 16px;
  background: var(--pd-color-text-secondary);
}
.sw[aria-checked="true"] .sw-box {
  background: var(--pd-color-surface-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.sw[aria-checked="true"] .sw-knob {
  left: auto;
  right: 1px;
  background: var(--pd-color-on-inverse);
}
.sw-text {
  order: -1;
  min-width: 3ch;
  text-align: right;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  letter-spacing: 0.06em;
}
.sw[aria-checked="true"] .sw-text {
  color: var(--pd-color-text);
}
.sw:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}

/* (9) Board: the switch is a DIP switch. Body with a slot; the square block jumps to ON; the state is printed on the body. */
.board .sw-box {
  width: 48px;
  height: 24px;
  background: var(--pd-color-surface-sunken);
  border-color: var(--pd-color-border-strong);
}
.board .sw-knob {
  top: 5px;
  left: 5px;
  width: 12px;
  height: 12px;
}
.board .sw[aria-checked="true"] .sw-box {
  background: var(--pd-color-surface-sunken);
  border-color: var(--pd-color-border-strong);
}
.board .sw[aria-checked="true"] .sw-knob {
  left: auto;
  right: 5px;
  background: var(--pd-color-text);
}
/* The printing on the body, on the side the block isn't. */
.sw-print {
  position: absolute;
  top: 0;
  bottom: 0;
  right: 6px;
  display: grid;
  place-items: center;
  font-family: var(--pd-font-display);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
}
.sw[aria-checked="true"] .sw-print {
  right: auto;
  left: 7px;
  color: var(--pd-color-text);
}

/* Choice lists (radiogroups): plain = picked row in inverse video. */
.choices {
  list-style: none;
  margin: 0;
  padding: 0;
}
.choices li + li {
  border-top: 1px solid var(--pd-color-border-subtle);
}
.choice {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: var(--pd-size-target);
  padding: 8px 10px;
  border: 0;
  background: none;
  color: var(--pd-color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.choice:hover {
  background: var(--pd-color-surface-sunken);
}
.choice.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.choice:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: -2px;
}
.choice-title {
  flex: 1;
  min-width: 0;
}
.choice-value {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: inherit;
  opacity: 0.8;
}

/* (10) Board: radio groups are jumper rows. Each option is a pin pair; the picked one is bridged by a solid block. */
.pins {
  position: relative;
  display: inline-flex;
  gap: 4px;
  flex: none;
  padding: 3px;
  border: 1px solid transparent;
}
.pins i {
  width: 6px;
  height: 6px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-sunken);
}
.pins.on {
  border-color: var(--pd-color-text);
  background: var(--pd-color-text);
}
.pins.on i {
  border-color: var(--pd-color-text);
  background: var(--pd-color-text);
}
.board .choice.on {
  background: none;
  color: var(--pd-color-text);
  font-weight: 600;
}
.board .choice.on:hover {
  background: var(--pd-color-surface-sunken);
}
.ref {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-muted);
}
.ref::before {
  content: "J";
}
.jumper-row {
  display: inline-flex;
  gap: 2px;
}
.jp {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 52px;
  padding: 6px 4px;
  border: 0;
  background: none;
  color: var(--pd-color-text-secondary);
  cursor: pointer;
}
.jp:hover {
  background: var(--pd-color-surface-sunken);
}
.jp[aria-checked="true"] {
  color: var(--pd-color-text);
}
.jp:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: -2px;
}
.jp-label {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.fixed {
  font-family: var(--pd-font-display);
  color: var(--pd-color-text-secondary);
}

/* Privacy */
.lead {
  margin: 0 0 12px;
  line-height: var(--pd-type-body-line);
}
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 20px;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
}
th,
td {
  padding: 8px 8px 8px 0;
  text-align: left;
  vertical-align: top;
  border-top: 1px solid var(--pd-color-border-subtle);
}
thead th {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
  border-top: 0;
}
td:last-child {
  color: var(--pd-color-text-secondary);
}

/* Confirm dialog and toast */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--pd-color-scrim);
}
.dialog {
  width: min(420px, 100%);
  padding: 20px;
  background: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
}
.dialog h2 {
  margin: 0 0 8px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size, 17px);
}
.dialog p {
  margin: 0 0 16px;
  color: var(--pd-color-text-secondary);
}
.row-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.notice {
  position: absolute;
  left: 50%;
  bottom: 24px;
  z-index: 25;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: calc(100% - 32px);
  padding: 10px 14px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-size: var(--pd-type-footnote-size);
}
.notice .link-btn {
  color: inherit;
  text-decoration: underline;
  padding: 0;
}
</style>
