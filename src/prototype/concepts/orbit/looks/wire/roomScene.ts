/**
 * PROTOTYPE: the room as a wire model. You stand on a square pad in the middle of a floor grid;
 * devices stand on the grid's eight compass points (0°, 45°, 90°…), each joined to you by a
 * straight beam cut into steps that light as the bytes go.
 */
import type { DeviceKind } from "../../../../mock";
import { litSteps, type SeatModel } from "./roomModel";
import { Lines, axes, lerp3, type LineSet, type StyleKey, type V3, type View } from "./scene";

const R = 4;
/** Straight-on points sit a little further out, so every beam is about the same length. */
const A = 6;
const DIRS: Array<[number, number]> = [
  [A, 0],
  [R, R],
  [0, A],
  [-R, R],
  [-A, 0],
  [-R, -R],
  [0, -A],
  [R, -R],
];
const BEAM_Y = 0.32;

export interface Anchor {
  top: V3;
  bottom: V3;
  mid: V3;
}

export interface SeatAnchor extends Anchor {
  relay: V3 | null;
  /** Where the paste on this beam has got to. */
  front: V3 | null;
}

export interface RoomModel {
  lines: LineSet;
  you: Anchor;
  seats: Record<string, SeatAnchor>;
}

/**
 * Which compass points to use for n devices: the ones that spread widest on screen in the
 * default view (left/right on wide boxes, up/down on tall), then clockwise from the top.
 */
export function pickSlots(n: number, view: View, wide: boolean): Array<[number, number]> {
  const ax = axes(view);
  const scr = (d: [number, number]) => ({ X: d[0] * ax.x[0] + d[1] * ax.x[2], Y: d[0] * ax.y[0] + d[1] * ax.y[2] });
  const score = (d: [number, number]) => Math.abs(wide ? scr(d).X : scr(d).Y);
  const pairs = [0, 1, 2, 3].map((i) => [DIRS[i]!, DIRS[i + 4]!] as const).sort((a, b) => score(b[0]) - score(a[0]));
  const out: Array<[number, number]> = [];
  for (const [a, b] of pairs) {
    if (out.length >= n) break;
    if (n - out.length >= 2) out.push(a, b);
    else {
      const first = wide ? (scr(a).X > scr(b).X ? a : b) : scr(a).Y > scr(b).Y ? a : b;
      out.push(first);
    }
  }
  const clock = (d: [number, number]) => {
    const p = scr(d);
    return (Math.atan2(p.X, p.Y) * 180) / Math.PI + (p.X < 0 || (p.X === 0 && p.Y < 0) ? 360 : 0);
  };
  return out.sort((a, b) => clock(a) - clock(b));
}

/** A device's outline by kind; returns its height. */
function device(L: Lines, style: StyleKey, kind: DeviceKind, x: number, z: number, k = 1, cross = false): number {
  if (kind === "phone") {
    L.box(style, [x, 0, z], [0.5 * k, 1.0 * k, 0.1 * k], cross);
    return 1.0 * k;
  }
  if (kind === "tablet") {
    L.box(style, [x, 0, z], [0.85 * k, 1.15 * k, 0.1 * k], cross);
    return 1.15 * k;
  }
  if (kind === "laptop") {
    L.box(style, [x, 0, z], [1.3 * k, 0.08 * k, 0.9 * k], cross);
    L.box(style, [x, 0.08 * k, z - 0.42 * k], [1.3 * k, 0.82 * k, 0.06 * k]);
    return 0.9 * k;
  }
  L.box(style, [x, 0, z], [0.6 * k, 0.04 * k, 0.4 * k]);
  L.box(style, [x, 0.04 * k, z], [0.12 * k, 0.42 * k, 0.12 * k]);
  L.box(style, [x, 0.46 * k, z], [1.6 * k, 0.95 * k, 0.1 * k], cross);
  return 1.41 * k;
}

export function buildRoom(seats: SeatModel[], meKind: DeviceKind, steps: number, everyone: boolean, slots: Array<[number, number]>): RoomModel {
  const L = new Lines();
  const E = A + 2;
  for (let i = -E; i <= E; i++) {
    L.seg("grid", [i, 0, -E], [i, 0, E]);
    L.seg("grid", [-E, 0, i], [E, 0, i]);
  }
  // You: a pad on the floor, and your own device on it.
  L.square("floor", 0, 0, 0, 1.4);
  if (everyone) L.square("boxOn", 0, 0, 0, 1.25);
  const myH = device(L, everyone ? "boxOn" : "box", meKind, 0, 0, 1.5);
  const you: Anchor = { bottom: [0, 0, 0], top: [0, myH, 0], mid: [0, myH / 2, 0] };

  const anchors: Record<string, SeatAnchor> = {};
  seats.forEach((s, i) => {
    const [x, z] = slots[i] ?? DIRS[i % 8]!;
    let style: StyleKey = "box";
    if (s.gone) style = "boxGhost";
    else if (s.device.link === "cant-connect") style = "boxWarn";
    else if (s.chosen) style = "boxOn";
    else if (s.dim || s.device.link === "connecting") style = "boxDim";
    const h = device(L, style, s.device.kind, x, z, 1.25, s.chosen);
    const anchor: SeatAnchor = { bottom: [x, 0, z], top: [x, h, z], mid: [x, h / 2, z], relay: null, front: null };
    anchors[s.id] = anchor;

    if (s.gone || s.device.link === "cant-connect") return;
    const len = Math.hypot(x, z);
    const ux = x / len;
    const uz = z / len;
    const start: V3 = [ux * 1.9, BEAM_Y, uz * 1.9];
    const end: V3 = [x - ux * 1.05, BEAM_Y, z - uz * 1.05];
    const n = steps;
    const relayAt = s.relayed && s.linked ? Math.floor(n / 2) : -1;
    const lit = litSteps(s.flow, s.progress, n);
    const tone: StyleKey = s.flow === "failed" ? "danger" : s.flow === "landing" ? "ok" : s.flow === "in" ? "litIn" : "lit";
    const isLit = (i: number) => (s.flow === "in" ? n - 1 - i < lit : i < lit);
    for (let i = 0; i < n; i++) {
      const a = lerp3(start, end, (i + 0.14) / n);
      const b = lerp3(start, end, (i + 0.86) / n);
      if (i === relayAt) {
        const c = lerp3(start, end, (i + 0.5) / n);
        L.box("relay", [c[0], c[1] - 0.26, c[2]], [0.52, 0.52, 0.52]);
        if (isLit(i)) L.box(tone, [c[0], c[1] - 0.12, c[2]], [0.24, 0.24, 0.24]);
        anchor.relay = [c[0], c[1] + 0.26, c[2]];
        continue;
      }
      if (!s.linked) {
        if (i % 2 === 0) L.seg("beamFaint", a, b);
      } else if (isLit(i)) L.prism(tone, a, b, 0.09, s.flow === "in");
      else L.seg(s.dim ? "beamFaint" : "beam", a, b);
    }
    if (s.pasteId && s.flow !== "landing") {
      const t = s.flow === "in" ? 1 - lit / n : s.flow === "waiting" ? 0 : lit / n;
      const p = lerp3(start, end, t);
      anchor.front = [p[0], p[1] - 0.1, p[2]];
    }
  });
  return { lines: L.by, you, seats: anchors };
}
