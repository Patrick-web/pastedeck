/**
 * PROTOTYPE: straight-line layout for the dot-matrix room (in grid cells). Devices sit on a 3 × 3 grid round
 * you, in join order; each line leaves you at 45° and finishes at 0° or 90°.
 */

export interface Pt {
	x: number;
	y: number;
}

export interface Rect {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

/** Compass cells, clockwise from top left: [column, row], each −1, 0 or 1. */
const CELL = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] } as const;
type Cell = keyof typeof CELL;

const SETS: Cell[][] = [
	[],
	["e"],
	["w", "e"],
	["nw", "ne", "s"],
	["nw", "ne", "se", "sw"],
	["nw", "n", "ne", "se", "sw"],
	["nw", "n", "ne", "se", "s", "sw"],
	["nw", "n", "ne", "e", "se", "s", "sw"],
	["nw", "n", "ne", "e", "se", "s", "sw", "w"],
];

/** Where the n devices go, in join order: column and row offsets from you. */
export function compass(n: number): Array<readonly [number, number]> {
	const set = SETS[Math.min(n, 8)] ?? SETS[8]!;
	const out = set.map((c) => CELL[c]);
	// More than eight (not possible in a room today): wrap round again.
	for (let i = out.length; i < n; i++) out.push(out[i % 8]!);
	return out;
}

/** Diagonal first (45°), then straight (0° or 90°). */
export function route(a: Pt, b: Pt): Pt[] {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const d = Math.min(Math.abs(dx), Math.abs(dy));
	if (d < 0.5) return [a, b];
	const mid = { x: a.x + Math.sign(dx) * d, y: a.y + Math.sign(dy) * d };
	if (Math.abs(mid.x - b.x) < 0.5 && Math.abs(mid.y - b.y) < 0.5) return [a, b];
	return [a, mid, b];
}

/** Cut the start of a polyline that begins inside r off at r's edge. */
function trimStart(pts: Pt[], r: Rect): Pt[] {
	const out = [...pts];
	while (out.length >= 2) {
		const p = out[0]!;
		const q = out[1]!;
		const dx = q.x - p.x;
		const dy = q.y - p.y;
		const tx = dx > 0 ? (r.x1 - p.x) / dx : dx < 0 ? (r.x0 - p.x) / dx : Infinity;
		const ty = dy > 0 ? (r.y1 - p.y) / dy : dy < 0 ? (r.y0 - p.y) / dy : Infinity;
		const t = Math.min(tx, ty);
		if (t >= 1) {
			out.shift();
			continue;
		}
		out[0] = { x: p.x + dx * Math.max(0, t), y: p.y + dy * Math.max(0, t) };
		break;
	}
	return out;
}

/** Trim a polyline to run from the edge of rect a to the edge of rect b. */
export function clip(pts: Pt[], a: Rect, b: Rect): Pt[] {
	return trimStart(trimStart(pts, a).reverse(), b).reverse();
}

export function rectAround(c: Pt, w: number, h: number, gap = 0): Rect {
	return { x0: c.x - w / 2 - gap, y0: c.y - h / 2 - gap, x1: c.x + w / 2 + gap, y1: c.y + h / 2 + gap };
}

export function length(pts: Pt[]): number {
	let s = 0;
	for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
	return s;
}

/** The point at distance s along a polyline. */
export function at(pts: Pt[], s: number): Pt {
	let left = Math.max(0, s);
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1]!;
		const b = pts[i]!;
		const len = Math.hypot(b.x - a.x, b.y - a.y);
		if (left <= len || i === pts.length - 1) {
			const f = len ? Math.min(1, left / len) : 0;
			return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
		}
		left -= len;
	}
	return pts[0] ?? { x: 0, y: 0 };
}

/** The piece of a polyline between distances s0 and s1, corners included. */
export function slice(pts: Pt[], s0: number, s1: number): Pt[] {
	const out: Pt[] = [at(pts, s0)];
	let acc = 0;
	for (let i = 1; i < pts.length; i++) {
		acc += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
		if (acc > s0 && acc < s1) out.push(pts[i]!);
	}
	out.push(at(pts, s1));
	return out;
}

/** Equal steps along a polyline, each a little polyline of its own. */
export function steps(pts: Pt[], step: number): Pt[][] {
	const total = length(pts);
	const n = Math.max(3, Math.round(total / step));
	const size = total / n;
	return Array.from({ length: n }, (_, i) => slice(pts, i * size, (i + 1) * size));
}

export const toPoints = (pts: Pt[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/**
 * The cells a route passes through, in order, on a square grid. Straight runs are one cell
 * wide; 45° runs become a staircase (across, then down), so every lit cell touches the last.
 */
export function rasterize(pts: Pt[]): Pt[] {
	const out: Pt[] = [];
	const push = (x: number, y: number) => {
		const last = out[out.length - 1];
		if (!last || last.x !== x || last.y !== y) out.push({ x, y });
	};
	for (let i = 1; i < pts.length; i++) {
		let x = Math.round(pts[i - 1]!.x);
		let y = Math.round(pts[i - 1]!.y);
		const tx = Math.round(pts[i]!.x);
		const ty = Math.round(pts[i]!.y);
		push(x, y);
		while (x !== tx || y !== ty) {
			if (x !== tx) {
				x += Math.sign(tx - x);
				push(x, y);
			}
			if (y !== ty) {
				y += Math.sign(ty - y);
				push(x, y);
			}
		}
	}
	return out;
}

export const inside = (p: Pt, r: Rect) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

/** Small pixel pictures, "#" lit. */
export const GLYPHS = {
	lock: [".###.", "#...#", "#...#", "#####", "##.##", "#####"],
	up: ["..#..", ".###.", "#.#.#", "..#..", "..#.."],
} as const;

export function glyphCells(rows: readonly string[]): Pt[] {
	const out: Pt[] = [];
	rows.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && out.push({ x, y })));
	return out;
}
