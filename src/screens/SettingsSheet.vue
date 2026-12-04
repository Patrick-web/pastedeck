<template>
  <div class="scrim" data-test="settings" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <section ref="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title" tabindex="-1">
      <header class="bar">
        <h2 id="settings-title">Settings</h2>
        <button type="button" class="close" data-test="close-settings" aria-label="Close" @click="$emit('close')">
          <PIcon name="x" :size="20" />
        </button>
      </header>

      <h3 class="eyebrow">Theme</h3>
      <PList size="dense" label="Theme" class="group">
        <PListItem v-for="id in THEME_ORDER" :key="id" as="button" role="radio" :aria-checked="settings.theme === id"
          :data-test="`theme-${id}`" :title="THEMES[id].label" :selected="settings.theme === id" @select="settings.theme = id">
          <template #leading><span class="chip" :style="chipStyle(id)" aria-hidden="true"></span></template>
          <template v-if="THEMES[id].scheme" #trailing>{{ THEMES[id].scheme === "dark" ? "Dark" : "Light" }}</template>
        </PListItem>
      </PList>

      <template v-if="settings.theme === 'hue'">
        <h3 class="eyebrow">Colour</h3>
        <div class="swatches" role="radiogroup" aria-label="Colour">
          <button v-for="h in HUES" :key="h" type="button" role="radio" class="swatch" :class="{ on: settings.hue === h }"
            :aria-checked="settings.hue === h" :aria-label="`Hue ${h}`" :style="{ background: `oklch(0.62 0.17 ${h})` }"
            @click="settings.hue = h"></button>
        </div>
      </template>

      <template v-if="!fixedScheme">
        <h3 class="eyebrow">Light or dark</h3>
        <PList direction="horizontal" size="dense" framed label="Light or dark" class="group">
          <PListItem v-for="s in SCHEMES" :key="s.id" as="button" role="radio" :aria-checked="settings.scheme === s.id"
            :data-test="`scheme-${s.id}`" :title="s.label" :selected="settings.scheme === s.id" @select="settings.scheme = s.id" />
        </PList>
      </template>
    </section>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PIcon from "../ui/PIcon.vue";
import PList from "../ui/PList.vue";
import PListItem from "../ui/PListItem.vue";
import { themeSettings } from "../design/applyTheme";
import { THEME_ORDER, THEMES, themeVariables, type ThemeId } from "../design/theme";

const HUES = [0, 30, 60, 100, 150, 190, 220, 260, 290, 330];
const SCHEMES = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;

export default defineComponent({
  components: { PIcon, PList, PListItem },
  emits: ["close"],
  setup: () => ({ settings: themeSettings, THEME_ORDER, THEMES, HUES, SCHEMES }),
  computed: {
    fixedScheme(): boolean {
      return THEMES[this.settings.theme].scheme !== null;
    },
  },
  mounted() {
    (this.$refs.sheet as HTMLElement).focus();
  },
  methods: {
    /** A small square in the theme's own page and ink colours. */
    chipStyle(id: ThemeId): Record<string, string> {
      const dark = document.documentElement.dataset.scheme === "dark";
      const vars = themeVariables({ theme: id, scheme: "system", hue: this.settings.hue }, { systemDark: dark, contrastMore: false, pointer: "fine" });
      return { background: vars["--pd-color-bg"] ?? "", borderColor: vars["--pd-color-text"] ?? "" };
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
  width: 100%;
  max-width: 440px;
  max-height: 90%;
  overflow-y: auto;
  padding: 8px 20px max(24px, env(safe-area-inset-bottom));
  background: var(--pd-color-surface-overlay);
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
  }
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--pd-color-border-subtle);
}
h2 {
  margin: 0;
  font-size: 20px;
}
.close {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 0;
  background: none;
  cursor: pointer;
  margin-right: -10px;
}
.eyebrow {
  margin: 20px 0 6px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.group :deep(.p-row) {
  padding-left: 8px;
  padding-right: 8px;
}
.chip {
  display: block;
  width: 18px;
  height: 18px;
  border: 2px solid;
}
.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.swatch {
  width: 36px;
  height: 36px;
  border: 1px solid var(--pd-color-border);
  cursor: pointer;
}
.swatch.on {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
</style>
