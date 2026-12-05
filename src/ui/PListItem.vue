<template>
  <component :is="outer" class="p-item" :class="[`mode-${mode}`, { interactive: !!as, danger, selected }, $attrs.class]"
    :style="$attrs.style" :role="outer === 'div' ? 'listitem' : undefined" v-bind="as ? {} : passAttrs">
    <component :is="as || 'div'" class="p-row" v-bind="{ ...rowAttrs, ...(as ? passAttrs : {}) }" @click="as && $emit('select')">
      <span v-if="$slots.leading" class="p-lead" aria-hidden="true"><slot name="leading" /></span>
      <span class="p-body">
        <span v-if="$slots.overline || overline" class="p-overline"><slot name="overline">{{ overline }}</slot></span>
        <span class="p-title"><slot>{{ title }}</slot></span>
        <span v-if="$slots.subtitle || subtitle" class="p-sub"><slot name="subtitle">{{ subtitle }}</slot></span>
      </span>
      <span v-if="$slots.trailing || value" class="p-trail"><slot name="trailing">{{ value }}</slot></span>
    </component>
    <div v-if="$slots.below" class="p-below"><slot name="below" /></div>
  </component>
</template>

<script lang="ts">
/**
 * One row of a PList.
 * Slots: leading (icon), default (title), overline, subtitle, trailing (value, icon or control), below (e.g. a meter).
 * mode "stacked": overline, title and subtitle stack; the trailing slot sits at the right.
 * mode "inline": title left, subtitle right after it, trailing at the far right, all on one line.
 * as "button" | "a": the row becomes the control and emits `select`; other attributes
 * (data-test, aria-*) then go on the control, so tests and assistive tech reach it.
 */
import { defineComponent, type PropType } from "vue";

export default defineComponent({
  inheritAttrs: false,
  props: {
    mode: { type: String as PropType<"stacked" | "inline">, default: "stacked" },
    title: { type: String, default: "" },
    subtitle: { type: String, default: "" },
    overline: { type: String, default: "" },
    value: { type: String, default: "" },
    as: { type: String as PropType<"" | "button" | "a">, default: "" },
    href: { type: String, default: "" },
    danger: { type: Boolean, default: false },
    selected: { type: Boolean, default: false },
    /** Set when the parent PList is a <div>; otherwise items are <li>. */
    plain: { type: Boolean, default: false },
  },
  emits: ["select"],
  computed: {
    outer(): string {
      return this.plain ? "div" : "li";
    },
    passAttrs(): Record<string, unknown> {
      return Object.fromEntries(Object.entries(this.$attrs).filter(([k]) => k !== "class" && k !== "style"));
    },
    rowAttrs(): Record<string, string | undefined> {
      if (this.as === "button") return { type: "button" };
      if (this.as === "a") return { href: this.href || undefined };
      return {};
    },
  },
});
</script>

<style scoped>
.p-item {
  min-width: 0;
  padding: 0 var(--pad-x, 0px);
}
.p-row {
  display: flex;
  align-items: center;
  gap: var(--gap-x, 12px);
  width: 100%;
  min-height: 0;
  padding: var(--pad-y, 12px) 0;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
}
.interactive .p-row {
  cursor: pointer;
  min-height: var(--pd-size-target, 44px);
}
/* Pressed: the same feedback for a finger, the moment it lands */
.interactive .p-row:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .interactive .p-row:hover {
    background: var(--pd-color-surface-sunken);
  }
}
.interactive .p-row:focus-visible {
  outline: 2px solid var(--pd-color-focus, var(--pd-color-accent));
  outline-offset: -2px;
}
.selected .p-row {
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
}
.selected .p-sub,
.selected .p-trail,
.selected .p-overline {
  color: inherit;
}
.danger .p-title,
.danger .p-lead {
  color: var(--pd-color-danger);
}
.p-lead {
  flex: none;
  width: var(--lead, 20px);
  display: grid;
  place-items: center;
  color: var(--pd-color-text-secondary);
}
.p-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mode-inline .p-body {
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
}
.p-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mode-inline .p-title {
  white-space: nowrap;
}
.p-overline {
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
}
.p-sub {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  min-width: 0;
  overflow-wrap: anywhere;
}
.mode-inline .p-sub {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.p-trail {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-footnote-size);
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-secondary);
}
.p-below {
  padding-bottom: var(--pad-y, 12px);
  margin-top: calc(var(--pad-y, 12px) * -0.5);
}
</style>
