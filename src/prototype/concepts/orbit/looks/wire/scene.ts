/**
 * PROTOTYPE: the wireframe look's world. Everything is straight line segments in 3D, grouped
 * by style. The same model is drawn by three.js (WebGL) or, on slow phones and with reduced
 * motion, projected to a flat SVG. One orthographic projection is used for both, so the HTML
 * controls laid over the drawing land in the same place either way.
 */

export type V3 = [number, number, number];

export type Token = "subtle" | "border" | "strong" | "text" | "secondary" | "muted" | "danger" | "success";

/** The theme variable behind each token (every Orbit theme defines them). */
export const TOKEN_VAR: Record<Token, string> = {
  subtle: "--pd-color-border-subtle",
  border: "--pd-color-border",
  strong: "--pd-color-border-strong",
  text: "--pd-color-text",
  secondary: "--pd-color-text-secondary",
  muted: "--pd-color-text-muted",
  danger: "--pd-color-danger",
  success: "--pd-color-success",
};

/**
 * Line styles. Hierarchy, not hue: subtle for background structure, default border for idle
 * outlines, strong/text for what is active. Status colours only for failed and arrived.
 */
export const STYLES = {
  grid: { token: "subtle", opacity: 1 },
  floor: { token: "border", opacity: 1 },
  box: { token: "border", opacity: 1 },
  boxDim: { token: "subtle", opacity: 1 },
  boxGhost: { token: "muted", opacity: 0.5 },
  boxOn: { token: "text", opacity: 1 },
  boxWarn: { token: "danger", opacity: 1 },
  beam: { token: "border", opacity: 1 },
  beamFaint: { token: "subtle", opacity: 1 },
  lit: { token: "text", opacity: 1 },
  litIn: { token: "secondary", opacity: 1 },
  danger: { token: "danger", opacity: 1 },
  ok: { token: "success", opacity: 1 },
  relay: { token: "strong", opacity: 1 },
  hall: { token: "subtle", opacity: 1 },
  stage: { token: "border", opacity: 1 },
  seat: { token: "subtle", opacity: 1 },
  seatOn: { token: "text", opacity: 1 },
  locker: { token: "strong", opacity: 1 },
} as const satisfies Record<string, { token: Token; opacity: number }>;

export type StyleKey = keyof typeof STYLES;
/** Drawn in this order, so lit things sit on top. */
export const STYLE_ORDER = Object.keys(STYLES) as StyleKey[];

export type LineSet = Partial<Record<StyleKey, number[]>>;

export class Lines {
  readonly by: LineSet = {};

  seg(style: StyleKey, a: V3, b: V3) {
    (this.by[style] ??= []).push(a[0], a[1], a[2], b[0], b[1], b[2]);
  }

  /** An axis-aligned box standing on `base` (centre of its bottom face). */
  box(style: StyleKey, base: V3, size: V3, cross = false) {
    const [x, y, z] = base;
    const [w, h, d] = size;
    const xs = [x - w / 2, x + w / 2];
    const ys = [y, y + h];
    const zs = [z - d / 2, z + d / 2];
    for (const yy of ys) for (const zz of zs) this.seg(style, [xs[0]!, yy, zz], [xs[1]!, yy, zz]);
    for (const xx of xs) for (const zz of zs) this.seg(style, [xx, ys[0]!, zz], [xx, ys[1]!, zz]);
    for (const xx of xs) for (const yy of ys) this.seg(style, [xx, yy, zs[0]!], [xx, yy, zs[1]!]);
    if (cross) {
      this.seg(style, [xs[0]!, ys[1]!, zs[0]!], [xs[1]!, ys[1]!, zs[1]!]);
      this.seg(style, [xs[1]!, ys[1]!, zs[0]!], [xs[0]!, ys[1]!, zs[1]!]);
    }
  }

  /** A flat square outline on the floor (y fixed). */
  square(style: StyleKey, cx: number, y: number, cz: number, half: number) {
    const a: V3 = [cx - half, y, cz - half];
    const b: V3 = [cx + half, y, cz - half];
    const c: V3 = [cx + half, y, cz + half];
    const d: V3 = [cx - half, y, cz + half];
    this.seg(style, a, b);
    this.seg(style, b, c);
    this.seg(style, c, d);
    this.seg(style, d, a);
  }

  /** A square prism from a to b (a lit step of a beam). `cross` adds diagonals on the faces: incoming. */
  prism(style: StyleKey, a: V3, b: V3, r: number, cross = false) {
    const dx = b[0] - a[0];
    const dz = b[2] - a[2];
    const len = Math.hypot(dx, dz) || 1;
    // Side vector on the floor, perpendicular to the beam.
    const sx = (-dz / len) * r;
    const sz = (dx / len) * r;
    const corners = (p: V3): V3[] => [
      [p[0] + sx, p[1] + r, p[2] + sz],
      [p[0] - sx, p[1] + r, p[2] - sz],
      [p[0] - sx, p[1] - r, p[2] - sz],
      [p[0] + sx, p[1] - r, p[2] + sz],
    ];
    const ca = corners(a);
    const cb = corners(b);
    for (let i = 0; i < 4; i++) {
      this.seg(style, ca[i]!, ca[(i + 1) % 4]!);
      this.seg(style, cb[i]!, cb[(i + 1) % 4]!);
      this.seg(style, ca[i]!, cb[i]!);
    }
    if (cross) {
      this.seg(style, ca[0]!, cb[1]!);
      this.seg(style, ca[1]!, cb[0]!);
    }
  }
}

export interface View {
  /** Degrees round the vertical axis; 0 looks from +z. */
  theta: number;
  /** Degrees above the floor. */
  phi: number;
}

export interface Axes {
  /** Unit vector from the target towards the camera. */
  f: V3;
  /** Screen right, in world space. */
  x: V3;
  /** Screen up, in world space. */
  y: V3;
}

export function axes(v: View): Axes {
  const t = (v.theta * Math.PI) / 180;
  const p = (v.phi * Math.PI) / 180;
  const f: V3 = [Math.sin(t) * Math.cos(p), Math.sin(p), Math.cos(t) * Math.cos(p)];
  // x = up × f, normalised (three.js lookAt with up = +y gives the same basis).
  const xl = Math.hypot(f[2], f[0]) || 1;
  const x: V3 = [f[2] / xl, 0, -f[0] / xl];
  // y = f × x
  const y: V3 = [f[1] * x[2] - f[2] * x[1], f[2] * x[0] - f[0] * x[2], f[0] * x[1] - f[1] * x[0]];
  return { f, x, y };
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface Frame {
  view: View;
  ax: Axes;
  /** Pixels per world unit. */
  s: number;
  left: number;
  top: number;
  w: number;
  h: number;
}

export interface Pads {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** Fit every point of the model into a w×h box with room for labels round the edge. */
export function fit(points: number[][], w: number, h: number, pads: Pads, view: View, maxScale = 80): Frame {
  const ax = axes(view);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const flat of points) {
    for (let i = 0; i < flat.length; i += 3) {
      const p: V3 = [flat[i]!, flat[i + 1]!, flat[i + 2]!];
      const X = dot(p, ax.x);
      const Y = dot(p, ax.y);
      x0 = Math.min(x0, X);
      x1 = Math.max(x1, X);
      y0 = Math.min(y0, Y);
      y1 = Math.max(y1, Y);
    }
  }
  if (!Number.isFinite(x0)) [x0, x1, y0, y1] = [-1, 1, -1, 1];
  const aw = Math.max(10, w - pads.l - pads.r);
  const ah = Math.max(10, h - pads.t - pads.b);
  const s = Math.min(maxScale, aw / Math.max(0.01, x1 - x0), ah / Math.max(0.01, y1 - y0));
  // Centre the content inside the padded area.
  const cxPx = pads.l + aw / 2;
  const cyPx = pads.t + ah / 2;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { view, ax, s, left: cx - cxPx / s, top: cy + cyPx / s, w, h };
}

export function project(fr: Frame, p: V3): { x: number; y: number } {
  return { x: (dot(p, fr.ax.x) - fr.left) * fr.s, y: (fr.top - dot(p, fr.ax.y)) * fr.s };
}

/** The SVG path for a set of segments. */
export function pathOf(fr: Frame, flat: number[]): string {
  let d = "";
  for (let i = 0; i < flat.length; i += 6) {
    const a = project(fr, [flat[i]!, flat[i + 1]!, flat[i + 2]!]);
    const b = project(fr, [flat[i + 3]!, flat[i + 4]!, flat[i + 5]!]);
    d += `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** WebGL is there and reduced motion isn't asked for. */
export function canUseWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}
