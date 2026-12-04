/**
 * PROTOTYPE: alternative drawings for the Orbit Signature look.
 * Each look supplies a room picture and an event picture with the same props
 * and events as OrbitStage.vue and EventStage.vue, so the screens around them stay the same.
 */
import { defineAsyncComponent, reactive, type Component } from "vue";

export const LOOKS = {
  classic: { label: "Classic orbit", note: "the round original" },
  metro: { label: "Metro map", note: "stations and lines at 0°, 45°, 90°" },
  circuit: { label: "Circuit board", note: "chip, traces and vias" },
  blueprint: { label: "Blueprint", note: "technical drawing on grid paper" },
  hex: { label: "Hex grid", note: "paths of lit cells" },
  dots: { label: "Dot matrix", note: "coarse pixels and a flip board" },
  wire: { label: "Wireframe 3D", note: "three.js, line-drawn boxes" },
  bars: { label: "Signal bars", note: "columns that fill bar by bar" },
} as const;

export type OrbitLook = keyof typeof LOOKS;
export const LOOK_ORDER = Object.keys(LOOKS) as OrbitLook[];

/** Which look and theme are showing (theme ids: terminal.ts). */
export const lookState = reactive({ look: "classic" as OrbitLook, theme: "mono" as "mono" | "phosphor" | "amber" | "paper" | "hue" });

const lazy = (load: () => Promise<{ default: Component }>) => defineAsyncComponent({ loader: load });

export const ROOM_STAGES: Record<OrbitLook, Component> = {
  classic: lazy(() => import("./OrbitStage.vue")),
  metro: lazy(() => import("./looks/metro/RoomStage.vue")),
  circuit: lazy(() => import("./looks/circuit/RoomStage.vue")),
  blueprint: lazy(() => import("./looks/blueprint/RoomStage.vue")),
  hex: lazy(() => import("./looks/hex/RoomStage.vue")),
  dots: lazy(() => import("./looks/dots/RoomStage.vue")),
  wire: lazy(() => import("./looks/wire/RoomStage.vue")),
  bars: lazy(() => import("./looks/bars/RoomStage.vue")),
};

export const EVENT_STAGES: Record<OrbitLook, Component> = {
  classic: lazy(() => import("./EventStage.vue")),
  metro: lazy(() => import("./looks/metro/EventStage.vue")),
  circuit: lazy(() => import("./looks/circuit/EventStage.vue")),
  blueprint: lazy(() => import("./looks/blueprint/EventStage.vue")),
  hex: lazy(() => import("./looks/hex/EventStage.vue")),
  dots: lazy(() => import("./looks/dots/EventStage.vue")),
  wire: lazy(() => import("./looks/wire/EventStage.vue")),
  bars: lazy(() => import("./looks/bars/EventStage.vue")),
};
