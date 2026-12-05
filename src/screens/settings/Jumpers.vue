<template>
  <ul ref="group" class="jumpers" :class="`layout-${layout}`" role="radiogroup" :aria-label="label">
    <li v-for="(o, i) in options" :key="o.id" role="none">
      <button type="button" role="radio" class="jp" :aria-checked="o.id === modelValue" :tabindex="tabStop === o.id ? 0 : -1"
        :data-test="o.test" @click="pick(o.id)" @keydown="key($event, i)">
        <span class="pins" :class="{ on: o.id === modelValue }" aria-hidden="true"><i></i><i></i></span>
        <span v-if="o.swatch" class="swatch" :style="{ background: o.swatch }" aria-hidden="true"></span>
        <span class="jp-label">{{ o.label }}</span>
        <span v-if="o.value" class="jp-value">{{ o.value }}</span>
        <span v-if="refs" class="ref" aria-hidden="true">J{{ i + 1 }}</span>
      </button>
    </li>
  </ul>
</template>

<script lang="ts">
/**
 * A radio group drawn as jumpers on a board: each option is a pin pair, and the
 * picked one is bridged by a solid block. "list" stacks the options (with J1, J2…
 * references when `refs`); "row" sets them side by side, label under the pins.
 * Arrow keys move and pick; one tab stop for the group.
 */
import { defineComponent, type PropType } from "vue";

export interface JumperOption {
  id: string;
  label: string;
  /** A short value at the right, e.g. "Dark only". */
  value?: string;
  /** A CSS background for a 16 px swatch. */
  swatch?: string;
  /** data-test for the option. */
  test?: string;
}

export default defineComponent({
  props: {
    options: { type: Array as PropType<JumperOption[]>, required: true },
    modelValue: { type: String as PropType<string | null>, default: null },
    label: { type: String, required: true },
    layout: { type: String as PropType<"list" | "row">, default: "list" },
    refs: { type: Boolean, default: false },
  },
  emits: {
    "update:modelValue": (id: string) => typeof id === "string",
  },
  computed: {
    /** The picked option, or the first when none is. */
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
.jumpers {
  list-style: none;
  margin: 0;
  padding: 0;
}
.layout-list li + li {
  border-top: 1px solid var(--pd-color-border-subtle);
}
.layout-row {
  display: inline-flex;
  gap: 2px;
}
.jp {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: var(--pd-size-target, 44px);
  padding: 8px 10px;
  border: 0;
  background: none;
  color: var(--pd-color-text-secondary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.layout-list .jp {
  color: var(--pd-color-text);
}
.layout-row .jp {
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  min-width: 52px;
  padding: 6px 4px;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.jp:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .jp:hover {
    background: var(--pd-color-surface-sunken);
  }
}
.jp[aria-checked="true"] {
  color: var(--pd-color-text);
  font-weight: 600;
}
.jp:focus-visible {
  outline: 2px solid var(--pd-color-text);
  outline-offset: -2px;
}

/* A pin pair; the picked one is bridged by a solid block. */
.pins {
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
.pins.on,
.pins.on i {
  border-color: var(--pd-color-text);
  background: var(--pd-color-text);
}
.swatch {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
  border: 1px solid var(--pd-color-border-strong);
}
.jp-label {
  flex: 1;
  min-width: 0;
}
.layout-row .jp-label {
  flex: none;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.jp-value {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.ref {
  min-width: 2ch;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-caption-size, 12px);
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-muted);
}
</style>
