/**
 * PROTOTYPE: the event as a wireframe lecture hall. A stage at the back with the host and the
 * locker (a cube with one shelf per kept post), tiered rows of seats in front that light as
 * people join, and one straight beam host → locker cut into upload steps.
 */
import { Lines, lerp3, type LineSet, type StyleKey, type V3 } from "./scene";

export interface EventSceneInput {
  capacity: number;
  /** People connected now (throttled). */
  people: number;
  /** Shelves to light in the locker. */
  kept: number;
  steps: number;
  lit: number;
  tone: "lit" | "danger" | "ok";
  expired: boolean;
  /** Wider, shallower hall for the thin strip. */
  shallow?: boolean;
}

export interface EventModel {
  lines: LineSet;
  host: V3;
  hostFoot: V3;
  locker: V3;
  lockerFoot: V3;
  lockerSide: V3;
  /** Points that must stay on screen. */
  bounds: number[];
}

const PX = 0.8;
const PZ = 0.95;
const RISE = 0.26;

export function hallSize(capacity: number, shallow = false): { cols: number; rows: number } {
  const cols = shallow ? Math.max(8, Math.min(32, Math.ceil(Math.sqrt(capacity * 4.2)))) : Math.max(6, Math.min(20, Math.ceil(Math.sqrt(capacity) * 1.15)));
  return { cols, rows: Math.ceil(capacity / cols) };
}

export function buildEvent(o: EventSceneInput): EventModel {
  const L = new Lines();
  const { cols, rows } = hallSize(o.capacity, o.shallow);
  const hallW = cols * PX;
  const half = hallW / 2 + 0.3;

  // Stage at the back.
  const stageW = Math.max(6.5, hallW * 0.55);
  const stageH = 0.4;
  const stageZ = -1.6;
  L.box("stage", [0, 0, stageZ], [stageW, stageH, 2.2]);
  // The screen behind it.
  L.box("hall", [0, 1.4, -2.75], [Math.min(stageW - 1, 5), 2.2, 0.02]);

  const host: V3 = [-1.8, stageH, stageZ + 0.2];
  L.box(o.expired ? "boxDim" : "boxOn", host, [0.6, 1.7, 0.4]);
  const lockerC: V3 = [2.0, stageH, stageZ];
  const S = 1.5;
  L.box(o.expired ? "boxGhost" : "locker", lockerC, [S, S, S]);
  if (!o.expired) {
    const shelves = Math.min(6, o.kept);
    for (let i = 0; i < shelves; i++) {
      const y = lockerC[1] + 0.15 + i * 0.22;
      L.square("lit", lockerC[0], y, lockerC[2], 0.5);
    }
  }

  // Upload beam: host → locker, cut into steps.
  const a: V3 = [host[0] + 0.45, stageH + 0.75, host[2]];
  const b: V3 = [lockerC[0] - S / 2 - 0.15, stageH + 0.75, host[2]];
  for (let i = 0; i < o.steps; i++) {
    const p = lerp3(a, b, (i + 0.12) / o.steps);
    const q = lerp3(a, b, (i + 0.88) / o.steps);
    if (i < o.lit) L.prism(o.tone, p, q, 0.07);
    else L.seg(o.expired ? "beamFaint" : "beam", p, q);
  }

  // Tiered rows, front row nearest the stage. Seats fill front row first, centre outwards.
  const showRows = rows;
  const z0 = 0.6;
  let k = 0;
  for (let r = 0; r < showRows; r++) {
    const z = z0 + r * PZ;
    const y = r * RISE;
    // Step edge and riser.
    L.seg("hall", [-half, y, z - PZ / 2], [half, y, z - PZ / 2]);
    if (r > 0) {
      L.seg("hall", [-half, y - RISE, z - PZ / 2], [-half, y, z - PZ / 2]);
      L.seg("hall", [half, y - RISE, z - PZ / 2], [half, y, z - PZ / 2]);
    }
    const inRow = Math.min(cols, o.capacity - r * cols);
    const order = Array.from({ length: cols }, (_, c) => c)
      .sort((p, q) => Math.abs(p - (cols - 1) / 2) - Math.abs(q - (cols - 1) / 2) || p - q)
      .slice(0, inRow);
    for (const c of order) {
      const x = (c - (cols - 1) / 2) * PX;
      const on = !o.expired && k < o.people;
      k++;
      if (o.expired) continue;
      const style: StyleKey = on ? "seatOn" : "seat";
      // A seat: square pan and a back rest, facing the stage.
      L.box(style, [x, y, z], [0.46, 0.18, 0.46], on);
      L.seg(style, [x - 0.23, y + 0.18, z + 0.23], [x - 0.23, y + 0.52, z + 0.23]);
      L.seg(style, [x + 0.23, y + 0.18, z + 0.23], [x + 0.23, y + 0.52, z + 0.23]);
      L.seg(style, [x - 0.23, y + 0.52, z + 0.23], [x + 0.23, y + 0.52, z + 0.23]);
    }
  }
  const back = z0 + (showRows - 0.5) * PZ;
  const top = (showRows - 1) * RISE;
  L.seg("hall", [-half, top, back], [half, top, back]);

  const bounds = [-half, 0, -2.75, half, 0, -2.75, -half, top + 0.6, back, half, top + 0.6, back, 0, 3.6, -2.75, -half, 0, back, half, 0, back];
  return {
    lines: L.by,
    host: [host[0], host[1] + 1.7, host[2]],
    hostFoot: host,
    locker: [lockerC[0], lockerC[1] + S, lockerC[2]],
    lockerFoot: lockerC,
    lockerSide: [lockerC[0] + S / 2, lockerC[1] + S / 2, lockerC[2]],
    bounds,
  };
}
