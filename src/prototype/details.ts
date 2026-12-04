/**
 * PROTOTYPE: the circuit-board details (30 ideas, 2026-12-04), grouped so each group can be
 * switched on and off and compared with the plain look. Components read `details`;
 * CSS can use `.frame[data-details~="cards"]` etc.
 */
import { reactive } from "vue";

export const DETAIL_GROUPS = {
  cards: "Cards: footprint, pins, LEDs, chip badges, terminal code (1–5)",
  buttons: "Buttons: keycaps, inverse primary, hatched danger, DIP switches, jumpers (6–10)",
  panes: "Panes: silkscreen labels, mounting holes, trace dividers, grid, edge pads (11–15)",
  qr: "QR: chip frame, crop marks, word part-numbers (16–18)",
  inputs: "Inputs: socket fields, block caret, attachment chips, size counter (19–22)",
  status: "Status: LEDs, segmented bars, status-line toasts, empty footprints (23–26)",
  icons: "Icons: straight-stroke set (27)",
  type: "Type: readout numbers, small-caps labels (28–29)",
  projector: "Projector: QR chip wired to the count and latest post (30)",
} as const;

export type DetailGroup = keyof typeof DETAIL_GROUPS;
export const DETAIL_ORDER = Object.keys(DETAIL_GROUPS) as DetailGroup[];

export const details = reactive(Object.fromEntries(DETAIL_ORDER.map((g) => [g, false])) as Record<DetailGroup, boolean>);

/** "all", "none", or a comma list of groups, from the URL. */
export function readDetails(param: string | null): void {
  const on = param === "all" ? DETAIL_ORDER : (param ?? "").split(",").filter((g): g is DetailGroup => g in DETAIL_GROUPS);
  for (const g of DETAIL_ORDER) details[g] = on.includes(g);
}

export function writeDetails(): string {
  const on = DETAIL_ORDER.filter((g) => details[g]);
  if (on.length === DETAIL_ORDER.length) return "all";
  return on.length ? on.join(",") : "none";
}

export function detailsAttr(): string {
  return DETAIL_ORDER.filter((g) => details[g]).join(" ");
}
