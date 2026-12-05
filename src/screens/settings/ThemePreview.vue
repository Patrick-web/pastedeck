<template>
  <figure class="preview" data-test="theme-preview">
    <!-- The theme's variables are set here only, so the real parts below draw in it. Inert: a picture, not controls. -->
    <div class="screen pd-circuit" :style="vars" inert data-test="preview-screen">
      <div class="top">
        <span class="room">maple river tiger cloud</span>
        <span class="leds"><i v-for="i in 4" :key="i" :style="{ background: `var(--pd-device-${i * 2 - 1})` }"></i></span>
      </div>
      <PasteCard :entry="entry" :now="now" />
      <div class="bottom">
        <span class="status" data-test="preview-status">
          <span class="ok">Sent</span><span class="info">Sending</span><span class="warn">Slow</span><span class="bad">Failed</span>
        </span>
        <span class="keys">
          <button type="button" class="btn">Clear</button>
          <button type="button" class="btn primary">Send</button>
        </span>
      </div>
    </div>
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>

<script lang="ts">
/**
 * A small room screen in any theme: the real paste card (with highlighted code) and keys,
 * drawn with that theme's --pd-* variables set on this element only, so what you see is
 * exactly what the theme will look like. Used by the theme picker.
 */
import { defineComponent, type PropType } from "vue";
import PasteCard from "../../ui/PasteCard.vue";
import { THEMES, themeVariables, type ThemeId } from "../../design/theme";
import type { TimelineEntry } from "../../timeline/types";

const NOW = Date.UTC(2026, 0, 1, 12);
const ENTRY: TimelineEntry = {
  id: "preview",
  paste: {
    id: "preview",
    live_paste: true,
    paste_type: "code",
    text_content: 'const room = join("maple-river");\n// anything you paste goes here\nsend(room, { size: 42, ok: true });',
  },
  from: "preview-phone",
  fromName: "Phone",
  at: NOW - 2 * 60_000,
  to: "everyone",
};

export default defineComponent({
  components: { PasteCard },
  props: {
    themeId: { type: String as PropType<ThemeId>, required: true },
    scheme: { type: String as PropType<"light" | "dark">, required: true },
    hue: { type: Number, default: 0 },
    contrastMore: { type: Boolean, default: false },
  },
  data: () => ({ entry: ENTRY, now: NOW }),
  computed: {
    vars(): Record<string, string> {
      return themeVariables(
        { theme: this.themeId, scheme: this.scheme, hue: this.hue },
        { systemDark: this.scheme === "dark", contrastMore: this.contrastMore, pointer: "fine" },
      );
    },
    caption(): string {
      return `${THEMES[this.themeId].label} · ${this.scheme === "dark" ? "Dark" : "Light"}`;
    },
  },
});
</script>

<style scoped>
.preview {
  margin: 0;
}
.screen {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--pd-color-border-strong);
  background-color: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  pointer-events: none;
  user-select: none;
}
.top,
.bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.room {
  font-family: var(--pd-font-display);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.leds {
  display: flex;
  gap: 4px;
}
.leds i {
  width: 8px;
  height: 8px;
}
.status {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  font-family: var(--pd-font-display);
  font-size: 12px;
  font-weight: 600;
}
.ok {
  color: var(--pd-color-success);
}
.info {
  color: var(--pd-color-info);
}
.warn {
  color: var(--pd-color-warning);
}
.bad {
  color: var(--pd-color-danger);
}
.keys {
  display: flex;
  flex: none;
  gap: 6px;
}
.btn {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 10px;
  font-weight: 600;
}
figcaption {
  margin-top: 6px;
  font-family: var(--pd-font-display);
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
</style>
