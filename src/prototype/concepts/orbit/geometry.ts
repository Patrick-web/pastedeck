/**
 * PROTOTYPE: layout maths for the Orbit concept (docs/design/guidelines/15-visualisation.md §4.1).
 *
 * Seats are placed by join order only. Every spoke is drawn the same way whatever the
 * real network is like: positions never say anything about distance or signal strength.
 */

export interface Point {
	x: number;
	y: number;
}

export interface Seat extends Point {
	id: string;
	/** Degrees, 0 = 3 o'clock, clockwise. */
	angle: number;
	/** 0 = the main ring; 1 = the staggered inner ring used only when space is short. */
	ring: 0 | 1;
}

export interface Segment extends Point {
	/** Degrees. */
	angle: number;
	length: number;
}

export interface Orbit {
	cx: number;
	cy: number;
	rx: number;
	ry: number;
	/** Inner ring radii when seats are staggered, otherwise null. */
	inner: { rx: number; ry: number } | null;
	seats: Seat[];
}

export interface LayoutOptions {
	/** Avatar size. */
	node: number;
	/** Height of the label under a seat. */
	label: number;
	/** Width a seat's label needs. */
	labelWidth: number;
	/** Radius of the centre ("you") disc, including its label. */
	centre: number;
	pad: number;
}

/**
 * Even spacing from 12 o'clock, clockwise in join order. Even counts are turned by half a
 * step so two devices sit left and right (the wide axis) instead of top and bottom.
 */
export function seatAngles(n: number, rx = 1, ry = 1): number[] {
	if (n <= 0) return [];
	const step = 360 / n;
	const at = (start: number) => Array.from({ length: n }, (_, i) => start + i * step);
	if (n % 2 === 1) return at(-90);
	// Even counts: start at 12 o'clock or half a step round, whichever gives the
	// shortest spoke the most room (2 devices sit top/bottom on a tall phone, left/right on a wide window).
	const shortest = (angles: number[]) =>
		Math.min(...angles.map((a) => Math.hypot(rx * Math.cos((a * Math.PI) / 180), ry * Math.sin((a * Math.PI) / 180))));
	const upright = at(-90);
	const turned = at(-90 + step / 2);
	return shortest(upright) > shortest(turned) * 1.05 ? upright : turned;
}

export function layoutOrbit(ids: string[], w: number, h: number, o: LayoutOptions): Orbit {
	const n = ids.length;
	// Labels sit on the outer side of each seat (above at the top, below at the bottom),
	// so they never cross a spoke. Leave room for one at each end.
	let ry = Math.max(40, (h - 2 * o.pad - o.node - 2 * o.label) / 2);
	let rx = Math.max(40, (w - 2 * o.pad - Math.max(o.node, o.labelWidth)) / 2);
	// Keep it round enough to read as an orbit, not a racetrack.
	rx = Math.min(rx, ry * 1.45);
	ry = Math.min(ry, rx * 1.2);
	const cx = w / 2;
	const cy = h / 2;

	// Six or more devices on a small orbit: alternate seats onto an inner ring so labels
	// don't collide. Alternating (not "first three inside") keeps it reading as one ring.
	const arc = (2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2)) / Math.max(n, 1);
	const stagger = n >= 6 && arc < o.labelWidth + 22;
	const innerScale = Math.max(0.6, (o.centre + o.node / 2 + o.label + 8) / Math.min(rx, ry));
	const inner = stagger ? { rx: rx * innerScale, ry: ry * innerScale } : null;

	const seats = seatAngles(n, rx, ry).map((angle, i): Seat => {
		const ring: 0 | 1 = stagger && i % 2 === 1 ? 1 : 0;
		const r = ring === 1 && inner ? inner : { rx, ry };
		const a = (angle * Math.PI) / 180;
		return { id: ids[i]!, angle, ring, x: cx + r.rx * Math.cos(a), y: cy + r.ry * Math.sin(a) };
	});
	return { cx, cy, rx, ry, inner, seats };
}

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * The spoke from the centre's edge to the seat's edge. A relayed spoke kinks through a
 * relay point pushed out sideways from the middle, so it is visibly not a straight line.
 */
export function spokePath(from: Point, to: Point, startGap: number, endGap: number, relayed: boolean): Point[] {
	const len = dist(from, to);
	if (len < 1) return [from, to];
	const ux = (to.x - from.x) / len;
	const uy = (to.y - from.y) / len;
	const start = { x: from.x + ux * startGap, y: from.y + uy * startGap };
	const end = { x: to.x - ux * endGap, y: to.y - uy * endGap };
	if (!relayed) return [start, end];
	const bend = Math.min(26, Math.max(14, len * 0.16));
	const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
	// Always bend to the same side (clockwise), so relays read as one kind of thing.
	const relay = { x: mid.x - uy * bend, y: mid.y + ux * bend };
	return [start, relay, end];
}

export function segments(points: Point[]): Segment[] {
	const out: Segment[] = [];
	for (let i = 0; i < points.length - 1; i++) {
		const a = points[i]!;
		const b = points[i + 1]!;
		out.push({ x: a.x, y: a.y, length: dist(a, b), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });
	}
	return out;
}

export function pathLength(points: Point[]): number {
	return segments(points).reduce((s, seg) => s + seg.length, 0);
}

/** The point at fraction t (0–1) of the way along a polyline, and the direction there. */
export function pointAt(points: Point[], t: number): Point & { angle: number } {
	const segs = segments(points);
	const total = segs.reduce((s, seg) => s + seg.length, 0);
	let left = Math.min(1, Math.max(0, t)) * total;
	for (const seg of segs) {
		if (left <= seg.length || seg === segs[segs.length - 1]) {
			const f = seg.length ? Math.min(1, left / seg.length) : 0;
			const a = (seg.angle * Math.PI) / 180;
			return { x: seg.x + Math.cos(a) * seg.length * f, y: seg.y + Math.sin(a) * seg.length * f, angle: seg.angle };
		}
		left -= seg.length;
	}
	const p = points[0] ?? { x: 0, y: 0 };
	return { ...p, angle: 0 };
}

/** How much of each segment is filled when fraction t of the whole path is done. */
export function segmentFills(points: Point[], t: number): number[] {
	const segs = segments(points);
	const total = segs.reduce((s, seg) => s + seg.length, 0);
	let left = Math.min(1, Math.max(0, t)) * total;
	return segs.map((seg) => {
		const f = seg.length ? Math.min(1, Math.max(0, left / seg.length)) : 1;
		left -= seg.length;
		return f;
	});
}

/**
 * The skin's spring (stiffness k, damping c, mass 1) as a CSS `linear()` easing, with the
 * time it takes to settle within 0.1 % (13-motion §6).
 */
export function springEasing(k: number, c: number): { easing: string; duration: number } {
	if (!(k > 0) || !(c > 0)) return { easing: "ease-out", duration: 500 };
	const w0 = Math.sqrt(k);
	const zeta = c / (2 * w0);
	const x = (t: number): number => {
		if (zeta < 1) {
			const wd = w0 * Math.sqrt(1 - zeta * zeta);
			return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
		}
		return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
	};
	let settle = 0.05;
	for (let t = 0.05; t < 3; t += 0.005) {
		let still = true;
		for (let u = t; u < t + 0.3; u += 0.01) if (Math.abs(1 - x(u)) > 0.001) still = false;
		if (still) {
			settle = t;
			break;
		}
	}
	const steps = 40;
	const stops = Array.from({ length: steps + 1 }, (_, i) => (i === steps ? 1 : x((settle * i) / steps)).toFixed(4));
	return { easing: `linear(${stops.join(", ")})`, duration: Math.round(settle * 1000) };
}
