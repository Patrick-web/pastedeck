<template>
  <ul class="usage" :aria-label="title">
    <li v-for="row in rows" :key="row.label" class="row" :class="{ warn: row.warn }">
      <span class="label">{{ row.label }}</span>
      <span class="value">{{ row.text }}</span>
      <span class="meter" aria-hidden="true"><span :style="{ transform: `scaleX(${Math.min(1, row.ratio)})` }"></span></span>
      <span v-if="row.warn" class="warning"><PIcon name="alert" :size="13" />{{ warnText(row) }}</span>
      <span v-else-if="row.hint" class="hint">{{ row.hint }}</span>
    </li>
  </ul>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import { formatSize } from "../../mock";
import { usage, type ProtoEvent } from "../../mock-event";

type Row = ReturnType<typeof usage>[number];

export default defineComponent({
  components: { PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    /** Which rows to show (the board spreads them over the lane's stops). */
    only: { type: Array as PropType<string[] | null>, default: null },
    /** The attendee count after the once-a-second throttle. */
    attendees: { type: Number, required: true },
    title: { type: String, default: "Usage" },
  },
  computed: {
    rows(): Row[] {
      const all = usage({ ...this.event, attendees: this.attendees });
      return this.only ? all.filter((r, i) => this.only?.includes(["posts", "storage", "connected"][i] ?? "")) : all;
    },
  },
  methods: {
    /** At 90 %: an icon and words, never colour alone. */
    warnText(row: Row): string {
      const left = row.max - row.used;
      if (row.label === "Posts") return left <= 0 ? "No posts left" : `${left} ${left === 1 ? "post" : "posts"} left`;
      if (row.label === "Connected") return left <= 0 ? "Full: new people can't join until someone leaves" : `Nearly full: ${left} places left`;
      return left <= 0 ? "Full" : `Nearly full: ${formatSize(left)} left`;
    },
  },
});
</script>

<style scoped>
.usage {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 3px 8px;
  font-size: var(--pd-type-footnote-size);
}
.label {
  font-weight: 650;
}
.value {
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.meter {
  grid-column: 1 / -1;
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
  background: color-mix(in srgb, var(--pd-color-accent) 16%, transparent);
}
.meter span {
  display: block;
  height: 100%;
  background: var(--pd-color-accent);
  transform-origin: left center;
  transition: transform var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.warning,
.hint {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.warning {
  color: var(--pd-color-text);
  font-weight: 650;
}
.warning :deep(svg) {
  flex: none;
  color: var(--pd-color-warning);
}
.warn .value {
  color: var(--pd-color-text);
  font-weight: 650;
}
</style>
