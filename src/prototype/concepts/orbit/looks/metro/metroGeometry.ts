/**
 * PROTOTYPE: layout maths for the Metro look of the Orbit Signature.
 *
 * Everything is drawn like a transit diagram: lines run only at 0°, 45° and 90°, and every
 * line has a fixed number of stops. Progress is counted in stops, never as a smooth fill.
 * Positions say nothing about the real network: stations are placed by join order only.
 */
import type { Point } from "../../geometry";

/** Stops on every room line: progress is shown as how many of these are lit. */
export const STOPS = 8;

export type Dir = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

const VEC: Record<Dir, Point> = {
	N: { x: 0, y: -1 },
	NE: { x: 1, y: -1 },
	E: { x: 1, y: 0 },
	SE: { x: 1, y: 1 },
	S: { x: 0, y: 1 },
	SW: { x: -1, y: 1 },
	W: { x: -1, y: 0 },
	NW: { x: -1, y: -1 },
};

/** Which compass directions the lines take, clockwise from north, for n devices. */
const WIDE: Dir[][] = [
	[],
	["E"],
	["E", "W"],
	["N", "SE", "SW"],
	["NE", "SE", "SW", "NW"],
	["N", "NE", "SE", "SW", "NW"],
	["NE", "E", "SE", "SW", "W", "NW"],
	["N", "NE", "E", "SE", "SW", "W", "NW"],
	["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
];
const TALL: Dir[][] = [
	[],
	["N"],
	["N", "S"],
	["N", "SE", "SW"],
	["NE", "SE", "SW", "NW"],
	["N", "NE", "SE", "SW", "NW"],
	["N", "NE", "SE", "S", "SW", "NW"],
	["N", "NE", "E", "SE", "S", "SW", "NW"],
	["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
];

export function directions(n: number, tall: boolean): Dir[] {
	const table = tall ? TALL : WIDE;
	if (n <= 8) return [...table[n]!];
	// More than eight (only for a moment, while a device that left still shows): wrap round.
	return Array.from({ length: n }, (_, i) => table[8]![i % 8]!);
}

export interface Line {
	id: string;
	dir: Dir;
	/** Where the station sits. */
	station: Point;
	/** Centre to station, already trimmed at both ends: 2 or 3 points, every leg octilinear. */
	pts: Point[];
	/** The label goes above the station for lines heading north. */
	labelUp: boolean;
}

export interface MetroLayout {
	cx: number;
	cy: number;
	rx: number;
	ry: number;
	lines: Line[];
}

export interface MetroOptions {
	/** Width and height of the centre station marker. */
	hubW: number;
	hubH: number;
	/** Station marker size. */
	node: number;
	/** Space a label needs, beside (w) and under (h) its station. */
	labelW: number;
	labelH: number;
	pad: number;
}

const len = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** How far a ray from the middle of a w × h box travels before it leaves the box. */
function exitDistance(v: Point, w: number, h: number): number {
	const n = Math.hypot(v.x, v.y) || 1;
	const ux = Math.abs(v.x / n);
	const uy = Math.abs(v.y / n);
	return Math.min(ux ? w / 2 / ux : Infinity, uy ? h / 2 / uy : Infinity);
}

/** Moves the first point forward by `a` and the last point back by `b`, along their own legs. */
export function trim(pts: Point[], a: number, b: number): Point[] {
	const out = pts.map((p) => ({ ...p }));
	const p0 = out[0]!;
	const p1 = out[1]!;
	const l0 = len(p0, p1) || 1;
	out[0] = { x: p0.x + ((p1.x - p0.x) / l0) * a, y: p0.y + ((p1.y - p0.y) / l0) * a };
	const last = out.length - 1;
	const q0 = out[last - 1]!;
	const q1 = out[last]!;
	const l1 = len(q0, q1) || 1;
	out[last] = { x: q1.x - ((q1.x - q0.x) / l1) * b, y: q1.y - ((q1.y - q0.y) / l1) * b };
	return out;
}

export function layoutMetro(ids: string[], w: number, h: number, o: MetroOptions): MetroLayout {
	const cx = w / 2;
	const cy = h / 2;
	const rx = Math.max(60, w / 2 - o.pad - Math.max(o.node, o.labelW) / 2);
	const ry = Math.max(50, h / 2 - o.pad - o.node / 2 - o.labelH);
	const tall = h > w * 1.15;
	const dirs = directions(ids.length, tall);
	const lines = ids.map((id, i): Line => {
		const dir = dirs[i]!;
		const v = VEC[dir];
		// A second lap of directions sits on a parallel track, a little further out.
		const lane = Math.floor(i / 8);
		const reach = 1 - lane * 0.18;
		// Diagonal lines stop short on their minor axis, so each one ends in a straight run
		// into its station, like a transit map, rather than a bare 45° spoke.
		const diag = v.x !== 0 && v.y !== 0;
		const fx = diag && tall ? 0.62 : 1;
		const fy = diag && !tall ? 0.62 : 1;
		const station = { x: cx + v.x * rx * reach * fx, y: cy + v.y * ry * reach * fy };
		const centre = { x: cx, y: cy };
		let raw: Point[];
		if (v.x !== 0 && v.y !== 0) {
			// Diagonal out of the hub, then straight on (0° or 90°) to the station.
			const m = Math.min(Math.abs(station.x - cx), Math.abs(station.y - cy));
			const bend = { x: cx + v.x * m, y: cy + v.y * m };
			raw = len(bend, station) < 2 ? [centre, station] : [centre, bend, station];
		} else {
			raw = [centre, station];
		}
		const pts = trim(raw, exitDistance(v, o.hubW, o.hubH) + 3, o.node / 2 + 3);
		return { id, dir, station, pts, labelUp: v.y < 0 };
	});
	return { cx, cy, rx, ry, lines };
}

export interface Stop extends Point {
	/** Direction of the line here, degrees. */
	angle: number;
}

function cumulative(pts: Point[]): number[] {
	const acc = [0];
	for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1]! + len(pts[i - 1]!, pts[i]!));
	return acc;
}

/** The point at fraction t of the way along a polyline, and the direction of travel there. */
export function at(pts: Point[], t: number): Stop {
	const acc = cumulative(pts);
	const total = acc[acc.length - 1]!;
	const d = Math.min(1, Math.max(0, t)) * total;
	for (let i = 1; i < pts.length; i++) {
		if (d <= acc[i]! || i === pts.length - 1) {
			const a = pts[i - 1]!;
			const b = pts[i]!;
			const seg = acc[i]! - acc[i - 1]! || 1;
			const f = Math.min(1, Math.max(0, (d - acc[i - 1]!) / seg));
			return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
		}
	}
	const p = pts[0] ?? { x: 0, y: 0 };
	return { ...p, angle: 0 };
}

/** The piece of a polyline between fractions t0 and t1, corners included. */
export function slice(pts: Point[], t0: number, t1: number): Point[] {
	const acc = cumulative(pts);
	const total = acc[acc.length - 1]! || 1;
	const out: Point[] = [at(pts, t0)];
	for (let i = 1; i < pts.length - 1; i++) {
		const f = acc[i]! / total;
		if (f > t0 && f < t1) out.push(pts[i]!);
	}
	out.push(at(pts, t1));
	return out.map((p) => ({ x: p.x, y: p.y }));
}

/** The stops between the two ends: STOPS - 1 of them; the last stop is the station itself. */
export function stops(pts: Point[], count = STOPS): Stop[] {
	return Array.from({ length: count - 1 }, (_, i) => at(pts, (i + 1) / count));
}

/** The stop nearest the line's corner (or its middle), where a relay interchange goes. */
export function relayStop(pts: Point[], count = STOPS): number {
	if (pts.length < 3) return Math.round(count / 2);
	const acc = cumulative(pts);
	const f = acc[1]! / (acc[acc.length - 1]! || 1);
	return Math.min(count - 2, Math.max(2, Math.round(f * count)));
}

export const polyline = (pts: Point[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/* ------------------------------------------------------------------ */
/* Event network: host ─ trunk ─ Locker ═ branches with audience ticks */
/* ------------------------------------------------------------------ */

export interface Branch {
	pts: Point[];
	/** y of the straight run, where its audience ticks sit. */
	y: number;
}

export interface Seat extends Point {
	/** Which branch, and which side of it (-1 above, 1 below). */
	branch: number;
	side: -1 | 1;
}

export interface EventNet {
	host: Point;
	locker: { x: number; y: number; w: number; h: number };
	trunk: Point[];
	branches: Branch[];
	/** Every audience seat, in the order people fill them. */
	seats: Seat[];
	tick: { w: number; h: number };
	/** Size of the host marker. */
	hostSize: number;
}

export interface EventNetOptions {
	capacity: number;
	branches: number;
	pad: number;
	hostSize: number;
	lockerW: number;
	/** Where the locker sits, as a share of the width. */
	lockerAt: number;
	/** Gap between ports on the locker's right side. */
	port: number;
	/** Room kept at the bottom for labels under the trunk. */
	padBottom?: number;
}

/** Middle branch first, then outwards alternately: everyone's branch grows together. */
function middleOut(n: number): number[] {
	const mid = Math.floor(n / 2);
	const out = [mid];
	for (let k = 1; out.length < n; k++) {
		if (mid - k >= 0) out.push(mid - k);
		if (mid + k < n && out.length < n) out.push(mid + k);
	}
	return out;
}

export function layoutEventNet(w: number, h: number, o: EventNetOptions): EventNet {
	const cy = h / 2;
	const host = { x: o.pad + o.hostSize / 2, y: cy };
	const n = Math.max(1, o.branches);
	const half = (n - 1) / 2;
	const lockerH = Math.max(o.lockerW * 0.8, (n - 1) * o.port + o.port * 1.6);
	const lockerX = Math.max(host.x + o.hostSize, w * o.lockerAt);
	const locker = { x: lockerX, y: cy, w: o.lockerW, h: lockerH };
	const trunk = [{ x: host.x + o.hostSize / 2 + 3, y: cy }, { x: lockerX - o.lockerW / 2 - 3, y: cy }];

	// Rows: spread evenly over the height, never closer than the ports.
	const top = o.pad + 4;
	const bottom = h - (o.padBottom ?? o.pad) - 4;
	const xs = lockerX + o.lockerW / 2 + 3;
	const xr = w - o.pad;
	// The 45° fan may use at most a third of the run, so the rows keep room for their ticks.
	const maxSpread = (xr - xs) * 0.34;
	const fit = n > 1 ? Math.min((bottom - top) / (n - 1), (h - 2 * o.pad) / n) : 0;
	const row = n > 1 ? Math.max(o.port, Math.min(fit, o.port + maxSpread / half)) : 0;
	const spread = half * (row - o.port);
	const xt = xs + spread + Math.max(10, o.port);
	const branches: Branch[] = Array.from({ length: n }, (_, i) => {
		const k = i - half;
		const py = cy + k * o.port;
		const y = cy + k * row;
		const dx = Math.abs(y - py);
		const pts = dx < 1 ? [{ x: xs, y: py }, { x: xr, y }] : [{ x: xs, y: py }, { x: xs + dx, y }, { x: xr, y }];
		return { pts, y };
	});

	// Audience ticks: both sides of every branch's straight run, aligned in columns like a timetable.
	const perRow = Math.max(1, Math.ceil(o.capacity / (n * 2)));
	const step = (xr - xt) / perRow;
	const tick = { w: Math.max(1.5, Math.min(5, step * 0.45)), h: Math.max(4, Math.min(11, row * 0.28, step * 2.2)) };
	const order = middleOut(n);
	const seats: Seat[] = [];
	for (let k = 0; k < o.capacity; k++) {
		const col = Math.floor(k / (n * 2));
		const branch = order[Math.floor(k / 2) % n]!;
		const side: -1 | 1 = k % 2 === 0 ? -1 : 1;
		const y = branches[branch]!.y + side * (tick.h / 2 + 3);
		seats.push({ x: xt + step * (col + 0.5), y, branch, side });
	}
	return { host, locker, trunk, branches, seats, tick, hostSize: o.hostSize };
}

/** The same network turned a quarter: host at the top, branches running down. For tall boxes. */
export function transpose(net: EventNet): EventNet {
	const t = (p: Point): Point => ({ x: p.y, y: p.x });
	return {
		host: t(net.host),
		locker: { x: net.locker.y, y: net.locker.x, w: net.locker.h, h: net.locker.w },
		trunk: net.trunk.map(t),
		branches: net.branches.map((b) => ({ pts: b.pts.map(t), y: b.y })),
		seats: net.seats.map((s) => ({ ...s, x: s.y, y: s.x })),
		tick: { w: net.tick.h, h: net.tick.w },
		hostSize: net.hostSize,
	};
}
