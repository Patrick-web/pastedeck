/**
 * PROTOTYPE: geometry for "The table" (guidelines/15-visualisation.md §3).
 * Seats on an ellipse, lines between them (straight when direct, bent through a
 * relay point when relayed) and arc-length lookups so a card's position along a
 * line can equal the fraction of bytes sent.
 */

export interface Pt {
	x: number;
	y: number;
}

export interface TableBox {
	cx: number;
	cy: number;
	rx: number;
	ry: number;
}

export interface Pads {
	top: number;
	side: number;
	bottom: number;
}

/** The table's ellipse inside a stage of w × h, kept to pleasant proportions. */
export function tableBox(w: number, h: number, pads: Pads): TableBox {
	const availW = Math.max(40, w - pads.side * 2);
	const availH = Math.max(40, h - pads.top - pads.bottom);
	let rx = availW / 2;
	let ry = availH / 2;
	// Never a sliver: an oval between 1 : 1.35 (portrait) and 1.7 : 1 (landscape).
	if (ry > rx * 1.35) ry = rx * 1.35;
	if (rx > ry * 1.7) rx = ry * 1.7;
	return { cx: w / 2, cy: pads.top + availH / 2, rx, ry };
}

/**
 * Seat angles for the other devices, in degrees, screen coordinates (y down, so
 * 270° is 12 o'clock and angles grow clockwise). You are always at 90° (6 o'clock).
 * Span = min(240°, 60° × (n − 1)), centred on 12 o'clock, join order clockwise.
 */
export function seatAngles(n: number): number[] {
	if (n <= 0) return [];
	if (n === 1) return [270];
	const span = Math.min(240, 60 * (n - 1));
	const step = span / (n - 1);
	return Array.from({ length: n }, (_, i) => 270 - span / 2 + i * step);
}

export function onRim(box: TableBox, deg: number): Pt {
	const r = (deg * Math.PI) / 180;
	return { x: box.cx + box.rx * Math.cos(r), y: box.cy + box.ry * Math.sin(r) };
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: Pt): number => Math.hypot(a.x, a.y);
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Moves `p` towards `target` by `by` pixels. */
export function toward(p: Pt, target: Pt, by: number): Pt {
	const d = sub(target, p);
	const l = len(d) || 1;
	return { x: p.x + (d.x / l) * by, y: p.y + (d.y / l) * by };
}

export interface Route {
	/** SVG path data, already trimmed to the seat edges. */
	d: string;
	/** The relay point, when the line bends through one. */
	relay: Pt | null;
	/** Point and heading (degrees) at a fraction of the trimmed line's length. */
	at(fraction: number): Pt & { angle: number };
}

/** Quadratic Bézier blossom: the control point of the sub-curve between u0 and u1. */
function blossom(p0: Pt, p1: Pt, p2: Pt, u0: number, u1: number): Pt {
	const a = (1 - u0) * (1 - u1);
	const b = (1 - u0) * u1 + u0 * (1 - u1);
	const c = u0 * u1;
	return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
}

function quad(p0: Pt, p1: Pt, p2: Pt, u: number): Pt {
	return blossom(p0, p1, p2, u, u);
}

/**
 * A line from `from` to `to`, trimmed by `insetStart` / `insetEnd` pixels so it
 * starts and stops at the seat edges. Relayed lines bend through a relay point
 * pushed out from the midpoint, away from the table's centre.
 */
export function route(from: Pt, to: Pt, centre: Pt, relayed: boolean, insetStart: number, insetEnd: number): Route {
	const full = len(sub(to, from)) || 1;
	if (!relayed) {
		const a = toward(from, to, Math.min(insetStart, full / 2 - 1));
		const b = toward(to, from, Math.min(insetEnd, full / 2 - 1));
		const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
		return {
			d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} L${b.x.toFixed(1)},${b.y.toFixed(1)}`,
			relay: null,
			at: (f) => ({ ...lerp(a, b, Math.min(1, Math.max(0, f))), angle }),
		};
	}

	// Bend: unit normal to the line, on the side facing away from the centre.
	const mid = lerp(from, to, 0.5);
	const dir = sub(to, from);
	let n: Pt = { x: -dir.y / full, y: dir.x / full };
	const out = sub(mid, centre);
	const side = n.x * out.x + n.y * out.y;
	// A line through the centre has no "outside": always bend it to the right (or up),
	// whichever way the bytes travel, so in and out share one curve.
	if (side < -0.5 || (Math.abs(side) <= 0.5 && (n.x < -1e-6 || (Math.abs(n.x) <= 1e-6 && n.y > 0)))) n = { x: -n.x, y: -n.y };
	const push = Math.min(34, Math.max(18, full * 0.12));
	const relay = { x: mid.x + n.x * push, y: mid.y + n.y * push };
	// Control point so the curve passes through the relay point at u = 0.5.
	const ctrl = { x: 2 * relay.x - mid.x, y: 2 * relay.y - mid.y };

	// Arc-length table over the full curve, then trim by the insets.
	const N = 48;
	const pts: Pt[] = [];
	const acc: number[] = [0];
	for (let i = 0; i <= N; i++) pts.push(quad(from, ctrl, to, i / N));
	for (let i = 1; i <= N; i++) acc.push(acc[i - 1]! + len(sub(pts[i]!, pts[i - 1]!)));
	const total = acc[N]!;
	const uAt = (s: number): number => {
		const target = Math.min(total, Math.max(0, s));
		let i = 1;
		while (i < N && acc[i]! < target) i++;
		const s0 = acc[i - 1]!;
		const s1 = acc[i]!;
		const k = s1 > s0 ? (target - s0) / (s1 - s0) : 0;
		return (i - 1 + k) / N;
	};
	const s0 = Math.min(insetStart, total / 2 - 1);
	const s1 = Math.max(s0 + 1, total - Math.min(insetEnd, total / 2 - 1));
	const u0 = uAt(s0);
	const u1 = uAt(s1);
	const a = quad(from, ctrl, to, u0);
	const b = quad(from, ctrl, to, u1);
	const c = blossom(from, ctrl, to, u0, u1);
	return {
		d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
		relay,
		at: (f) => {
			const u = uAt(s0 + (s1 - s0) * Math.min(1, Math.max(0, f)));
			const p = quad(from, ctrl, to, u);
			const q = quad(from, ctrl, to, Math.min(1, u + 0.01));
			return { ...p, angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI };
		},
	};
}

/**
 * The Signature spring (tokens: stiffness / damping, mass 1) as a CSS `linear()`
 * easing and its settle time, so the table's springs come from the tokens rather
 * than a hard-coded curve (13-motion §6).
 */
export function springEasing(stiffness: number, damping: number): { easing: string; ms: number } {
	if (!(stiffness > 0) || !(damping > 0)) return { easing: "cubic-bezier(0.2, 0, 0, 1)", ms: 320 };
	const dt = 1 / 1000;
	const xs: number[] = [];
	let x = 0;
	let v = 0;
	let settled = 0;
	for (let i = 1; i <= 3000; i++) {
		v += (-stiffness * (x - 1) - damping * v) * dt;
		x += v * dt;
		xs.push(x);
		if (Math.abs(x - 1) > 0.001 || Math.abs(v) > 0.02) settled = i;
	}
	const steps = 40;
	const stops: string[] = ["0"];
	for (let i = 1; i < steps; i++) stops.push(xs[Math.round((settled * i) / steps) - 1]!.toFixed(3));
	stops.push("1");
	return { easing: `linear(${stops.join(", ")})`, ms: settled };
}

/** Deterministic small tilt per id, so piles look dealt rather than stacked. */
export function tilt(id: string, range = 9): number {
	let h = 0;
	for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
	return ((Math.abs(h) % 1000) / 1000 - 0.5) * 2 * range;
}

export function truncate(name: string, max: number): string {
	return name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name;
}
