<template>
  <ul ref="group" class="grid" role="radiogroup" :aria-label="label">
    <li v-for="(o, i) in options" :key="o.id" role="none">
      <button type="button" role="radio" class="tile" :aria-checked="o.id === modelValue" :tabindex="tabStop === o.id ? 0 : -1"
        :aria-describedby="`tile-blurb-${o.id}`" :data-test="`theme-${o.id}`" @click="pick(o.id)" @keydown="key($event, i)"
        @focus="$emit('preview', o.id)" @blur="$emit('preview', null)" @mouseenter="$emit('preview', o.id)" @mouseleave="$emit('preview', null)">
        <span class="halves" aria-hidden="true">
          <span v-for="half in HALVES" :key="half" class="half" :style="o[half]" :data-test="`half-${half}`">
            <span class="card"><i class="ln"></i><i class="ln short"></i><i class="code"></i></span>
            <span class="row"><span class="lit"></span><span class="dots"><i v-for="d in 4" :key="d" :style="{ background: `var(--pd-device-${d * 2 - 1})` }"></i></span></span>
          </span>
        </span>
        <span class="name">
          <span class="pins" :class="{ on: o.id === modelValue }" aria-hidden="true"><i></i><i></i></span>
          {{ o.label }}
          <span class="ref" aria-hidden="true">J{{ i + 1 }}</span>
        </span>
        <span :id="`tile-blurb-${o.id}`" class="blurb">{{ o.blurb }}</span>
      </button>
    </li>
  </ul>
</template>

<script lang="ts">
/**
 * The theme picker: a radio group of tiles, each drawing its theme twice, light on the left and
 * dark on the right, from that theme's own variables. Arrow keys move and pick, one tab stop.
 * Emits `preview(id | null)` while a tile is focused or hovered, for the big preview above.
 */
import { defineComponent, type PropType } from "vue";

export interface ThemeTile {
  id: string;
  label: string;
  blurb: string;
  /** The theme's --pd-* variables in each scheme. */
  light: Record<string, string>;
  dark: Record<string, string>;
}

const HALVES = ["light", "dark"] as const;

export default defineComponent({
  props: {
    options: { type: Array as PropType<ThemeTile[]>, required: true },
    modelValue: { type: String, default: null },
    label: { type: String, required: true },
  },
  emits: {
    "update:modelValue": (id: string) => typeof id === "string",
    preview: (id: string | null) => id === null || typeof id === "string",
  },
  data: () => ({ HALVES }),
  computed: {
    tabStop(): string | undefined {
      return this.options.find((o) => o.id === this.modelValue)?.id ?? this.options[0]?.id;
    },
  },
  methods: {
    pick(id: string) {
      this.$emit("update:modelValue", id);
    },
    key(e: KeyboardEvent, i: number) {
      const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!step) return;
      e.preventDefault();
      const n = this.options.length;
      const next = this.options[(i + step + n) % n];
      if (!next) return;
      this.pick(next.id);
      const buttons = (this.$refs.group as HTMLElement | undefined)?.querySelectorAll<HTMLElement>('[role="radio"]');
      buttons?.[(i + step + n) % n]?.focus();
    },
  },
});
</script>

<style scoped>
.grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}
.tile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  height: 100%;
  padding: 6px 6px 8px;
  border: 1px solid var(--pd-color-border);
  background: none;
  color: var(--pd-color-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.tile:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .tile:hover {
    background: var(--pd-color-surface-sunken);
  }
}
.tile[aria-checked="true"] {
  border-color: var(--pd-color-surface-inverse);
  box-shadow: inset 0 0 0 1px var(--pd-color-surface-inverse);
}
.tile:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 2px;
}
.halves {
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: 64px;
  border: 1px solid var(--pd-color-border-subtle);
}
/* Each half reads its own theme's variables (set inline). */
.half {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 6px;
  background-color: var(--pd-color-bg);
}
.card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 4px;
  background-color: var(--pd-color-surface);
  border: 1px solid var(--pd-color-border);
}
.ln {
  height: 3px;
  background: var(--pd-color-text);
}
.ln.short {
  width: 60%;
  background: var(--pd-color-text-secondary);
}
.code {
  height: 3px;
  background: linear-gradient(90deg, var(--pd-code-keyword) 0 30%, var(--pd-code-string) 30% 70%, var(--pd-code-number) 70%);
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.lit {
  width: 18px;
  height: 8px;
  background: var(--pd-color-surface-inverse);
}
.dots {
  display: flex;
  gap: 2px;
}
.dots i {
  width: 4px;
  height: 4px;
}
.name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.ref {
  margin-left: auto;
  font-family: var(--pd-font-display);
  font-size: 12px;
  font-weight: 400;
  color: var(--pd-color-text-muted);
}
.blurb {
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
/* The jumper: two pins, bridged when picked (as in Jumpers.vue). */
.pins {
  display: inline-flex;
  gap: 2px;
  padding: 1px;
  border: 1px solid transparent;
}
.pins i {
  width: 5px;
  height: 5px;
  border: 1px solid var(--pd-color-text-secondary);
}
.pins.on {
  border-color: var(--pd-color-text);
  background: var(--pd-color-text);
}
.pins.on i {
  border-color: var(--pd-color-bg);
}
</style>
