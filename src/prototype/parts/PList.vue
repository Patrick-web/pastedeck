<template>
  <component :is="tag" class="p-list" :class="[`dir-${direction}`, `size-${size}`, { divided: dividers, framed, inset }]"
    :aria-label="label || undefined" :role="tag === 'div' ? 'list' : undefined">
    <slot />
  </component>
</template>

<script lang="ts">
/**
 * A list with dividers between items (never before the first or after the last).
 * - direction "vertical": items stack; dividers are horizontal rules.
 * - direction "horizontal": items sit in a row; dividers are vertical rules; wraps on narrow widths.
 * - inset: horizontal rules start after the leading icon, like a settings list.
 * - framed: a border around the whole list.
 * Items are PListItem. Their `mode` sets title/value as stacked or side by side.
 */
import { defineComponent, type PropType } from "vue";

export default defineComponent({
  props: {
    direction: { type: String as PropType<"vertical" | "horizontal">, default: "vertical" },
    size: { type: String as PropType<"regular" | "dense">, default: "regular" },
    dividers: { type: Boolean, default: true },
    inset: { type: Boolean, default: false },
    framed: { type: Boolean, default: false },
    tag: { type: String as PropType<"ul" | "ol" | "div">, default: "ul" },
    label: { type: String, default: "" },
  },
});
</script>

<style scoped>
.p-list {
  --gap-x: 12px;
  --pad-y: 12px;
  --pad-x: 0px;
  --lead: 20px;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  min-width: 0;
}
.size-dense {
  --pad-y: 7px;
  --gap-x: 10px;
  --lead: 16px;
}
.framed {
  --pad-x: 12px;
  border: 1px solid var(--pd-color-border);
}
.dir-vertical {
  flex-direction: column;
}
.dir-horizontal {
  flex-direction: row;
  flex-wrap: wrap;
}
.dir-horizontal > :deep(.p-item) {
  flex: 1 1 0;
  min-width: 8rem;
  --pad-x: 12px;
}
.dir-horizontal > :deep(.p-item:first-child) {
  padding-left: 0;
}
.framed.dir-horizontal > :deep(.p-item:first-child) {
  padding-left: 12px;
}

/* Rules between items only. */
.divided.dir-vertical > :deep(.p-item + .p-item) {
  border-top: 1px solid var(--pd-color-border);
}
.divided.dir-vertical.inset > :deep(.p-item + .p-item) {
  border-top: 0;
  background-image: linear-gradient(var(--pd-color-border), var(--pd-color-border));
  background-size: calc(100% - var(--lead) - var(--gap-x) - var(--pad-x)) 1px;
  background-position: right top;
  background-repeat: no-repeat;
}
.divided.dir-horizontal > :deep(.p-item + .p-item) {
  border-left: 1px solid var(--pd-color-border);
}
</style>
