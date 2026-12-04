<template>
  <!--
    The event's one lane: start → LOCKER → end. The locker is a checkpoint like RELAY in a room,
    but it keeps what it holds (encrypted) until the event is deleted. The line is the progress
    bar: the fill and the small card riding it move with real bytes, transform only.
    Purely a picture: every fact here is also in the text around it.
  -->
  <div ref="root" class="elane" :class="[`s-${state}`, `seg-${segment}`, { still, closed, empty, lit }]" aria-hidden="true">
    <span class="seg one"><span class="track"></span><span class="fill" :style="{ transform: `scaleX(${fillOne})` }"></span></span>
    <span class="seg two"><span class="track"></span><span class="fill" :style="{ transform: `scaleX(${fillTwo})` }"></span><span class="door"></span></span>

    <span class="stop a"><slot name="start"></slot></span>
    <span class="stop b">
      <span class="locker" :class="{ passing: segment === 'through' && state === 'active' }">
        <PIcon name="lock" :size="lockerIcon" />
        <span v-if="lockerCount !== null" class="held"><span class="xf"><Transition name="xf"><span :key="lockerCount">{{ lockerCount }}</span></Transition></span></span>
      </span>
      <slot name="locker"></slot>
    </span>
    <span class="stop c"><slot name="end"></slot></span>

    <span v-if="showRider" class="carrier" :class="`c-${segment}`">
      <span class="ride" :style="{ transform: `translateX(${(p - 1) * 100}%)` }">
        <span class="rider"><PIcon :name="state === 'failed' ? 'alert' : kindIcon" :size="12" /></span>
      </span>
    </span>
    <span ref="drop" class="carrier c-out drop-carrier"><span class="ride"><span class="rider"><PIcon :name="dropIcon" :size="12" /></span></span></span>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import type { IconName } from "../../parts/icons";
import type { PasteKind } from "../../mock";
import { KIND_ICON } from "./model";

export default defineComponent({
  components: { PIcon },
  props: {
    /** Which stretch is moving: into the locker, through it (live file), or out of it (download). */
    segment: { type: String as PropType<"in" | "through" | "out">, default: "in" },
    state: { type: String as PropType<"idle" | "active" | "failed">, default: "idle" },
    progress: { type: Number, default: 0 },
    kind: { type: String as PropType<PasteKind | null>, default: null },
    /** Projector: nothing travels, nothing bounces. */
    still: { type: Boolean, default: false },
    /** Ended: nothing more goes in; the first stretch is drawn as closed. */
    closed: { type: Boolean, default: false },
    /** Deleted: the locker is empty and the lane is gone. */
    empty: { type: Boolean, default: false },
    /** The host can post: the stretch into the locker is drawn in the accent. */
    lit: { type: Boolean, default: false },
    lockerCount: { type: Number as PropType<number | null>, default: null },
    lockerIcon: { type: Number, default: 16 },
    /** Change it to send one card down from the locker to the end (a new post arriving). */
    drop: { type: Number, default: 0 },
    dropKind: { type: String as PropType<PasteKind | null>, default: null },
  },
  computed: {
    p(): number {
      return Math.max(0, Math.min(1, this.progress));
    },
    fillOne(): number {
      if (this.state === "idle") return 0;
      if (this.segment === "in") return this.p;
      if (this.segment === "through") return Math.min(1, this.p * 2);
      return 0;
    },
    fillTwo(): number {
      if (this.state === "idle") return 0;
      if (this.segment === "out") return this.p;
      if (this.segment === "through") return Math.max(0, this.p * 2 - 1);
      return 0;
    },
    showRider(): boolean {
      return !this.still && this.state !== "idle" && this.kind !== null;
    },
    kindIcon(): IconName {
      return this.kind ? KIND_ICON[this.kind] : "file";
    },
    dropIcon(): IconName {
      return this.dropKind ? KIND_ICON[this.dropKind] : "file";
    },
  },
  watch: {
    drop(n: number, o: number) {
      if (n <= o || this.still) return;
      const ride = (this.$refs.drop as HTMLElement | undefined)?.firstElementChild;
      if (!(ride instanceof HTMLElement)) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        ride.animate([{ opacity: 0, transform: "translateX(0)" }, { opacity: 1, offset: 0.4 }, { opacity: 0, transform: "translateX(0)" }], { duration: 300, easing: "linear" });
        return;
      }
      // M20 for Lanes: the new post leaves the locker and runs down the lane to you, once.
      ride.animate(
        [
          { transform: "translateX(-100%)", opacity: 0 },
          { opacity: 1, offset: 0.15 },
          { transform: "translateX(0)", opacity: 1, offset: 0.8 },
          { transform: "translateX(0)", opacity: 0 },
        ],
        { duration: 620, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    },
  },
});
</script>

<style scoped>
.elane {
  --a: 6%;
  --b: 50%;
  --c: 94%;
  --rail-y: 50%;
  position: relative;
  height: var(--lane-h, 56px);
}
.seg {
  position: absolute;
  top: calc(var(--rail-y) - 2px);
  height: 4px;
}
.seg.one {
  left: var(--a);
  width: calc(var(--b) - var(--a));
}
.seg.two {
  left: var(--b);
  width: calc(var(--c) - var(--b));
}
.track,
.fill {
  position: absolute;
  inset: 0;
  border-radius: 2px;
}
.track {
  top: 0.75px;
  bottom: 0.75px;
  background: var(--pd-color-border);
  transition: background-color var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.lit .seg.one .track {
  background: color-mix(in oklch, var(--pd-color-accent) 35%, var(--pd-color-border));
}
/* Ended: nothing more goes into the locker. */
.closed .seg.one .track,
.empty .track {
  background: repeating-linear-gradient(to right, var(--pd-color-text-secondary) 0 3px, transparent 3px 8px);
  opacity: 0.55;
}
.fill {
  background: var(--pd-color-accent);
  transform-origin: left center;
  transition: transform 100ms linear;
}
.s-failed .fill {
  background: var(--pd-color-danger);
}
.door {
  position: absolute;
  right: -3px;
  top: -1.5px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pd-color-border);
}
.stop {
  position: absolute;
  z-index: 1;
  top: var(--rail-y);
  transform: translate(-50%, -50%);
  display: grid;
  justify-items: center;
}
.stop.a {
  left: var(--a);
}
.stop.b {
  left: var(--b);
}
.stop.c {
  left: var(--c);
}
.locker {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: var(--locker-w, 40px);
  height: var(--locker-h, 30px);
  padding: 0 8px;
  border-radius: 8px;
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text);
  box-shadow:
    inset 0 0 0 2px var(--pd-color-text-secondary),
    0 0 0 4px var(--pd-color-bg);
  font-size: var(--locker-font, 12px);
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
/* A live file passes through without being kept: the locker is drawn open (dashed). */
.locker.passing {
  box-shadow:
    inset 0 0 0 2px var(--pd-color-accent),
    0 0 0 4px var(--pd-color-bg);
  color: var(--pd-color-accent-text);
}
.empty .locker {
  opacity: 0.5;
  box-shadow:
    inset 0 0 0 2px var(--pd-color-border),
    0 0 0 4px var(--pd-color-bg);
}
.xf {
  display: inline-grid;
}
.xf > span {
  grid-area: 1 / 1;
}
.xf-enter-active,
.xf-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}

/* The card riding the line. The carrier is as long as the stretch it rides. */
.carrier {
  position: absolute;
  z-index: 2;
  top: calc(var(--rail-y) - 10px);
  height: 20px;
  pointer-events: none;
}
.c-in {
  left: var(--a);
  width: calc(var(--b) - var(--a));
}
.c-through {
  left: var(--a);
  width: calc(var(--c) - var(--a));
}
.c-out {
  left: var(--b);
  width: calc(var(--c) - var(--b));
}
.ride {
  position: absolute;
  inset: 0;
  transition: transform 100ms linear;
}
.rider {
  position: absolute;
  right: 0;
  top: 0;
  width: 26px;
  height: 20px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--pd-color-accent) 40%, transparent);
}
.s-failed .rider {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
  box-shadow: none;
}
.drop-carrier .ride {
  opacity: 0;
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .xf-enter-active,
  .xf-leave-active {
    transition: none;
  }
}
</style>
