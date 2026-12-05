<template>
  <div class="scrim" data-test="settings" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <section v-trap-focus ref="sheet" class="sheet pd-cut pd-rise" role="dialog" aria-modal="true" aria-labelledby="settings-title" tabindex="-1">
      <header class="bar">
        <button v-if="page !== 'main'" type="button" class="back" data-test="back" @click="go('main')">‹ Settings</button>
        <h2 id="settings-title" ref="title" tabindex="-1">{{ PAGE_TITLE[page] }}</h2>
        <button type="button" class="icon-btn close" data-test="close-settings" aria-label="Close" @click="$emit('close')">
          <PIcon name="x" :size="20" />
        </button>
      </header>

      <!-- ===== Main ===== -->
      <template v-if="page === 'main'">
        <div class="section" role="group" aria-labelledby="sec-look">
          <h3 id="sec-look" class="eyebrow">Appearance</h3>
          <PList inset size="dense">
            <PListItem as="button" mode="inline" title="Theme" :value="themeLabel(settings.theme)" data-test="theme-row" @select="go('theme')">
              <template #leading><span class="swatch" :style="{ background: swatch(settings.theme) }"></span></template>
            </PListItem>
            <PListItem mode="inline" title="Light / dark">
              <template #leading><PIcon name="desktop" :size="18" /></template>
              <template #trailing>
                <Jumpers layout="row" label="Light / dark" :options="schemeOptions" :model-value="settings.scheme"
                  @update:model-value="setScheme" />
              </template>
            </PListItem>
            <PListItem v-if="settings.theme === 'hue'" as="button" mode="inline" title="Colour" :value="hueName(settings.hue)"
              data-test="colour-row" @select="go('colour')">
              <template #leading><span class="swatch" :style="{ background: hueColour(settings.hue) }"></span></template>
            </PListItem>
          </PList>
        </div>

        <div class="section" role="group" aria-labelledby="sec-device">
          <h3 id="sec-device" class="eyebrow">This device</h3>
          <form v-if="editingName" class="name-edit" data-test="name-form" @submit.prevent="saveName">
            <label for="st-name" class="name-label">Name</label>
            <input id="st-name" ref="nameInput" v-model="nameDraft" data-test="device-name" :maxlength="DEVICE_NAME_MAX" autocomplete="off"
              @keydown.esc.stop.prevent="editingName = false" />
            <span v-if="nameDraft.length >= 30" class="count pd-num" aria-live="polite">{{ nameDraft.length }}/{{ DEVICE_NAME_MAX }}</span>
            <div class="name-btns">
              <button type="button" class="btn" @click="editingName = false">Cancel</button>
              <button type="submit" class="btn primary">Save</button>
            </div>
          </form>
          <PList v-else inset size="dense">
            <PListItem as="button" mode="inline" title="Name" :value="name" data-test="device-name-row" @select="editName">
              <template #leading><PIcon name="phone" :size="18" /></template>
            </PListItem>
          </PList>
        </div>

        <div class="section" role="group" aria-labelledby="sec-kept">
          <h3 id="sec-kept" class="eyebrow">Remembered</h3>
          <PList inset size="dense">
            <PListItem mode="stacked" title="Last room" :subtitle="lastRoom ? words(lastRoom) : ''" data-test="last-room">
              <template #leading><PIcon name="users" :size="18" /></template>
              <template #trailing>
                <button v-if="lastRoom" type="button" class="btn small" data-test="forget-last-room" @click="forgetRoom">Forget</button>
                <span v-else class="state-word">None</span>
              </template>
            </PListItem>
          </PList>
        </div>

        <div v-if="installer.state.standalone || installer.state.method !== 'none'" class="section" role="group" aria-labelledby="sec-app">
          <h3 id="sec-app" class="eyebrow">App</h3>
          <PList inset size="dense">
            <PListItem v-if="installer.state.standalone" mode="inline" title="Paste Deck app" data-test="installed-row">
              <template #leading><PIcon name="check" :size="18" /></template>
              <template #trailing><span class="state-word">Installed</span></template>
            </PListItem>
            <PListItem v-else as="button" mode="inline" :title="installTitle" :value="installValue" data-test="install-row"
              :aria-disabled="installer.state.busy ? 'true' : undefined" @select="install">
              <template #leading><PIcon name="save" :size="18" /></template>
            </PListItem>
          </PList>
        </div>

        <div class="section" role="group" aria-labelledby="sec-about">
          <h3 id="sec-about" class="eyebrow">About</h3>
          <PList inset size="dense">
            <PListItem as="button" mode="inline" title="Privacy" data-test="privacy-row" @select="go('privacy')">
              <template #leading><PIcon name="lock" :size="18" /></template>
              <template #trailing>›</template>
            </PListItem>
            <PListItem as="a" href="/acceptable-use.html" target="_blank" rel="noopener" mode="inline" title="Acceptable use">
              <template #leading><PIcon name="open" :size="18" /></template>
              <template #trailing>↗</template>
            </PListItem>
          </PList>
        </div>
      </template>

      <!-- ===== Theme ===== -->
      <div v-else-if="page === 'theme'" class="section theme-page">
        <ThemePreview class="pinned" :theme-id="previewing ?? settings.theme" :scheme="scheme" :hue="settings.hue" :contrast-more="env.contrastMore" />
        <div class="scheme-line">
          <span class="eyebrow">Light / dark</span>
          <Jumpers layout="row" label="Light / dark" :options="schemeOptions" :model-value="settings.scheme" @update:model-value="setScheme" />
        </div>
        <ThemeGrid label="Theme" :options="themeTiles" :model-value="settings.theme" @update:model-value="setTheme" @preview="setPreview" />
        <PList v-if="settings.theme === 'hue'" inset size="dense">
          <PListItem as="button" mode="inline" title="Colour" :value="hueName(settings.hue)" data-test="theme-colour-row" @select="go('colour')">
            <template #leading><span class="swatch" :style="{ background: hueColour(settings.hue) }"></span></template>
          </PListItem>
        </PList>
      </div>

      <!-- ===== Colour ===== -->
      <div v-else-if="page === 'colour'" class="section">
        <Jumpers label="Colour" :options="hueOptions" :model-value="String(settings.hue)" @update:model-value="settings.hue = Number($event)" />
      </div>

      <!-- ===== Add to Home Screen / Dock (Safari) ===== -->
      <div v-else-if="page === 'install'" class="section">
        <InstallSteps :method="installer.state.method === 'mac' ? 'mac' : 'ios'" />
      </div>

      <!-- ===== Privacy ===== -->
      <div v-else class="section privacy">
        <table>
          <thead><tr><th scope="col">What</th><th scope="col">Where</th><th scope="col">How long</th></tr></thead>
          <tbody>
            <tr v-for="row in PRIVACY" :key="row[0]"><th scope="row">{{ row[0] }}</th><td>{{ row[1] }}</td><td>{{ row[2] }}</td></tr>
          </tbody>
        </table>
        <button type="button" class="btn destructive" data-test="forget-everything" @click="openConfirm">Forget everything</button>
      </div>

      <div v-if="toast" class="notice" role="status" @focusin="pauseToast" @focusout="resumeToast">
        <span>{{ toast.text }}</span>
        <button v-if="toast.undo" type="button" class="undo" data-test="undo" @click="undo">Undo</button>
      </div>
    </section>

    <div v-if="confirmAll" class="confirm-scrim" @click.self="confirmAll = false" @keydown.esc.stop="confirmAll = false">
      <div v-trap-focus class="dialog pd-cut pd-drop" role="alertdialog" aria-modal="true" aria-labelledby="fa-title" aria-describedby="fa-body">
        <h3 id="fa-title">Forget everything on this device?</h3>
        <p id="fa-body">Name, last room, theme and saved host links.</p>
        <div class="row-btns">
          <button ref="cancel" type="button" class="btn" data-test="cancel-forget" @click="confirmAll = false">Cancel</button>
          <button type="button" class="btn destructive" data-test="confirm-forget" @click="forgetAll">Forget everything</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
/**
 * Settings: theme (tiles showing each theme light and dark, J1–J8, under a pinned live preview), light / dark (a jumper row), colour for the
 * signature theme, this device's name, the remembered last room (Forget, with Undo for
 * 10 s), Privacy with "Forget everything", and About.
 * Emits `close`, `device-name(name)` when the name changes and `last-room(code | null)`
 * when the remembered room does, so App can keep its copies in step.
 */
import { defineComponent } from "vue";
import { trapFocus } from "../ui/trapFocus";
import PIcon from "../ui/PIcon.vue";
import PList from "../ui/PList.vue";
import PListItem from "../ui/PListItem.vue";
import Jumpers, { type JumperOption } from "./settings/Jumpers.vue";
import { themeEnv, themeSettings } from "../design/applyTheme";
import { appInstaller } from "../pwa/installer";
import InstallSteps from "../pwa/InstallSteps.vue";
import { DEFAULT_THEME, resolveScheme, THEME_ORDER, THEMES, themeFor, themeVariables, type ThemeId } from "../design/theme";
import ThemeGrid, { type ThemeTile } from "./settings/ThemeGrid.vue";
import ThemePreview from "./settings/ThemePreview.vue";
import { forgetLastRoom, readLastRoom, saveLastRoom } from "./start/lastRoom";
import { DEVICE_NAME_MAX, forgetEverything, readDeviceName, saveDeviceName } from "./settings/storage";

type Page = "main" | "theme" | "colour" | "privacy" | "install";
type Scheme = "system" | "light" | "dark";

const PAGE_TITLE: Record<Page, string> = { main: "Settings", theme: "Theme", colour: "Colour", privacy: "Privacy", install: "Install" };
const SCHEMES: Scheme[] = ["system", "light", "dark"];
const SCHEME_LABEL: Record<Scheme, string> = { system: "System", light: "Light", dark: "Dark" };
const HUE_NAMES = ["Red", "Orange", "Amber", "Lime", "Green", "Teal", "Cyan", "Blue", "Indigo", "Violet", "Pink", "Rose"];
const HUES = HUE_NAMES.map((_, i) => i * 30);


const PRIVACY: [string, string, string][] = [
  ["Room pastes and files", "Device to device, encrypted; through Cloudflare's relay if needed, still encrypted", "Never stored"],
  ["Room code, device names", "The room on Cloudflare, to introduce devices", "Until the last device leaves"],
  ["Relay credentials", "The room's storage on Cloudflare", "Until the room empties"],
  ["Event posts and files", "Cloudflare, encrypted in the host's browser; the key is only in the link", "Until the event ends"],
  ["Your IP address", "Seen by Cloudflare per connection, for rate limits", "Not kept"],
  ["On this device", "Name, theme, last room, saved host links, install reminders", "Until you forget them"],
  ["App files", "This device, so Paste Deck opens offline. Never your pastes", "Until the next version"],
  ["Shared from other apps", "This device, until the composer takes it", "A moment"],
];

export default defineComponent({
  directives: { trapFocus },
  components: { PIcon, PList, PListItem, Jumpers, InstallSteps, ThemeGrid, ThemePreview },
  emits: {
    close: () => true,
    "device-name": (name: string) => typeof name === "string",
    "last-room": (code: string | null) => code === null || typeof code === "string",
  },
  setup: () => ({ settings: themeSettings, env: themeEnv, PAGE_TITLE, PRIVACY, DEVICE_NAME_MAX, installer: appInstaller() }),
  data() {
    return {
      page: "main" as Page,
      /** The theme a tile is focused or hovered on, shown in the preview instead of the picked one. */
      previewing: null as ThemeId | null,
      name: readDeviceName(navigator.userAgent),
      nameDraft: "",
      editingName: false,
      lastRoom: readLastRoom(),
      confirmAll: false,
      toast: null as null | { text: string; undo?: () => void },
      toastTimer: 0 as ReturnType<typeof setTimeout> | 0,
    };
  },
  computed: {
    installTitle(): string {
      const m = this.installer.state.method;
      return m === "ios" ? "Add to Home Screen" : m === "mac" ? "Add to Dock" : "Install Paste Deck";
    },
    /** How the last try went, said on the row itself. */
    installValue(): string {
      if (this.installer.state.busy) return "Installing…";
      const outcome = this.installer.state.outcome;
      return outcome === "installed" ? "Installed" : outcome === "dismissed" ? "Not installed" : outcome === "failed" ? "Couldn't install" : "";
    },
    /** The light or dark the app is in now. */
    scheme(): "light" | "dark" {
      return resolveScheme(this.settings, this.env.systemDark);
    },
    themeTiles(): ThemeTile[] {
      const env = { systemDark: false, contrastMore: this.env.contrastMore, pointer: "fine" as const };
      return THEME_ORDER.map((id) => {
        const at = (scheme: "light" | "dark") => themeVariables({ theme: id, scheme, hue: this.settings.hue }, env);
        return { id, label: THEMES[id].label, blurb: THEMES[id].blurb, light: at("light"), dark: at("dark") };
      });
    },
    schemeOptions(): JumperOption[] {
      return SCHEMES.map((s) => ({ id: s, label: SCHEME_LABEL[s], test: `scheme-${s}` }));
    },
    hueOptions(): JumperOption[] {
      return HUES.map((h) => ({ id: String(h), label: this.hueName(h), swatch: this.hueColour(h), test: `hue-${h}` }));
    },
  },
  mounted() {
    (this.$refs.sheet as HTMLElement).focus();
  },
  beforeUnmount() {
    if (this.toastTimer) clearTimeout(this.toastTimer);
  },
  methods: {
    themeLabel(id: ThemeId): string {
      return THEMES[id].label;
    },
    /** The theme's light and dark pages on the diagonal, with its lit colour across the middle. */
    swatch(id: ThemeId): string {
      const [light, dark] = [themeFor(id, "light", this.settings.hue), themeFor(id, "dark", this.settings.hue)];
      return `linear-gradient(135deg, ${light.surface.base} 38%, ${light.surface.inverse} 38% 50%, ${dark.surface.inverse} 50% 62%, ${dark.surface.base} 62%)`;
    },
    hueColour(h: number): string {
      return `oklch(0.62 0.17 ${h})`;
    },
    hueName(h: number): string {
      return HUE_NAMES[Math.round(h / 30) % 12] ?? "Red";
    },
    words(code: string): string {
      return code.replace(/-/g, " ");
    },
    /** Straight from the click: the browser's install dialog needs it. Safari gets the steps. */
    async install() {
      if (this.installer.state.busy) return;
      if ((await this.installer.install()) === "steps") this.go("install");
    },
    go(page: Page) {
      this.page = page;
      this.previewing = null;
      this.$nextTick(() => {
        const sheet = this.$refs.sheet as HTMLElement | undefined;
        // The picked theme tile first (the theme page also has the light/dark switch), then any picked radio.
        const target =
          page === "main"
            ? null
            : (sheet?.querySelector<HTMLElement>('.grid [role="radio"][tabindex="0"]') ?? sheet?.querySelector<HTMLElement>('[role="radio"][tabindex="0"], .privacy table'));
        (target ?? (this.$refs.title as HTMLElement | undefined))?.focus({ preventScroll: page === "theme" });
      });
    },
    setTheme(id: string) {
      if (id in THEMES) this.settings.theme = id as ThemeId;
    },
    setPreview(id: string | null) {
      this.previewing = id !== null && id in THEMES ? (id as ThemeId) : null;
    },
    setScheme(id: string) {
      if (id === "system" || id === "light" || id === "dark") this.settings.scheme = id;
    },
    editName() {
      this.nameDraft = this.name;
      this.editingName = true;
      this.$nextTick(() => (this.$refs.nameInput as HTMLInputElement | undefined)?.select());
    },
    saveName() {
      saveDeviceName(this.nameDraft);
      this.editingName = false;
      this.name = readDeviceName(navigator.userAgent);
      this.$emit("device-name", this.name);
    },
    forgetRoom() {
      const code = this.lastRoom;
      if (!code) return;
      forgetLastRoom();
      this.setLastRoom(null);
      this.showToast(`Forgot ${this.words(code)}`, () => {
        saveLastRoom(code);
        this.setLastRoom(code);
      });
    },
    setLastRoom(code: string | null) {
      this.lastRoom = code;
      this.$emit("last-room", code);
    },
    openConfirm() {
      this.confirmAll = true;
      this.$nextTick(() => (this.$refs.cancel as HTMLElement | undefined)?.focus());
    },
    async forgetAll() {
      this.confirmAll = false;
      Object.assign(this.settings, DEFAULT_THEME);
      // Let the theme watcher save the reset first, so removing pd-theme sticks.
      await this.$nextTick();
      forgetEverything();
      this.editingName = false;
      this.name = readDeviceName(navigator.userAgent);
      this.$emit("device-name", this.name);
      this.setLastRoom(null);
      this.showToast(`Forgotten. Now ${this.name}`);
    },
    showToast(text: string, undo?: () => void) {
      this.toast = undo ? { text, undo } : { text };
      this.resumeToast();
    },
    pauseToast() {
      if (this.toastTimer) clearTimeout(this.toastTimer);
    },
    resumeToast() {
      this.pauseToast();
      this.toastTimer = setTimeout(() => (this.toast = null), this.toast?.undo ? 10_000 : 3000);
    },
    undo() {
      this.toast?.undo?.();
      this.toast = null;
      this.pauseToast();
    },
  },
});
</script>

<style scoped>
.scrim {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--pd-color-scrim);
}
.sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 440px;
  max-height: 90%;
  overflow-y: auto;
  padding: 0 20px max(24px, env(safe-area-inset-bottom));
  background-color: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
  border-bottom: 0;
  outline: none;
}
@media (min-width: 600px) {
  .scrim {
    align-items: center;
  }
  .sheet {
    border-bottom: 1px solid var(--pd-color-border-strong);
    padding-bottom: 24px;
    /* Centred here, so it settles in like the other dialogs (motion.css) instead of rising. */
    animation-name: pd-drop;
  }
}
.bar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 60px;
  background: var(--pd-color-surface-overlay);
  border-bottom: 1px solid var(--pd-color-border-strong);
}
h2 {
  flex: 1;
  margin: 0;
  font-size: 20px;
  outline: none;
}
.back {
  flex: none;
  min-height: 44px;
  border: 0;
  background: none;
  padding: 0;
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.back:focus-visible,
.undo:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.close {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex: none;
  cursor: pointer;
}
.section {
  padding-top: 16px;
}
.eyebrow {
  margin: 4px 0 2px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.swatch {
  display: block;
  width: 16px;
  height: 16px;
  border: 1px solid var(--pd-color-border-strong);
}
.theme-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
/* The preview stays in view under the bar while the tiles scroll past. */
.pinned {
  position: sticky;
  top: 60px;
  z-index: 1;
  padding: 12px 0 10px;
  margin-top: -12px;
  background-color: var(--pd-color-surface-overlay);
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
.scheme-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.state-word {
  font-family: var(--pd-font-display);
  color: var(--pd-color-text-secondary);
}

/* Sizes only: the keycap look comes from design/controls.css. */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  font-weight: 600;
  cursor: pointer;
}
.btn.small {
  min-height: 32px;
  padding: 0 10px;
  font-size: var(--pd-type-footnote-size, 13px);
}

/* Name: a socket, a counter from 30 characters. */
.name-edit {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px 8px;
  align-items: center;
  padding: 8px 0;
}
.name-label {
  grid-column: 1 / -1;
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
.name-edit input {
  grid-column: 1;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-sunken);
  font-size: max(16px, var(--pd-type-body-size, 16px));
}
.name-edit input:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 1px;
}
.count {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  color: var(--pd-color-text-secondary);
}
.name-btns {
  grid-column: 1 / -1;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Privacy */
table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 20px;
  font-size: var(--pd-type-footnote-size, 13px);
  line-height: var(--pd-type-footnote-line, 18px);
  outline: none;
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
  font-size: var(--pd-type-caption-size, 12px);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
  border-top: 0;
}
td:last-child {
  color: var(--pd-color-text-secondary);
}

/* Confirm and the Undo notice */
.confirm-scrim {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 16px;
  background: var(--pd-color-scrim);
}
.dialog {
  width: min(420px, 100%);
  padding: 20px;
  background-color: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
}
.dialog h3 {
  margin: 0 0 8px;
  font-size: 17px;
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
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 10px 14px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-size: var(--pd-type-footnote-size, 13px);
}
.notice span {
  flex: 1;
}
.undo {
  min-height: 32px;
  border: 0;
  background: none;
  padding: 0;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}
</style>
