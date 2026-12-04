/**
 * PROTOTYPE: flat-topped hexagon maths for the hex look (axial coordinates q, r).
 */

export interface Hex {
	q: number;
	r: number;
}

export const SQRT3 = Math.sqrt(3);

/** Neighbour directions, flat-topped. */
export const DIRS: Hex[] = [
	{ q: 1, r: 0 },
	{ q: 1, r: -1 },
	{ q: 0, r: -1 },
	{ q: -1, r: 0 },
	{ q: -1, r: 1 },
	{ q: 0, r: 1 },
];

export const hexKey = (h: Hex) => `${h.q},${h.r}`;

export function toPixel(h: Hex, s: number): { x: number; y: number } {
	return { x: s * 1.5 * h.q, y: s * SQRT3 * (h.r + h.q / 2) };
}

export function distance(a: Hex, b: Hex): number {
	const dq = a.q - b.q;
	const dr = a.r - b.r;
	return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function ring(radius: number): Hex[] {
	if (radius === 0) return [{ q: 0, r: 0 }];
	const out: Hex[] = [];
	let h = { q: DIRS[4]!.q * radius, r: DIRS[4]!.r * radius };
	for (let side = 0; side < 6; side++) {
		for (let step = 0; step < radius; step++) {
			out.push(h);
			h = { q: h.q + DIRS[side]!.q, r: h.r + DIRS[side]!.r };
		}
	}
	return out;
}

function round(q: number, r: number): Hex {
	const s = -q - r;
	let rq = Math.round(q);
	let rr = Math.round(r);
	const rs = Math.round(s);
	const dq = Math.abs(rq - q);
	const dr = Math.abs(rr - r);
	const ds = Math.abs(rs - s);
	if (dq > dr && dq > ds) rq = -rr - rs;
	else if (dr > ds) rr = -rq - rs;
	return { q: rq + 0, r: rr + 0 };
}

/** Every cell on the straight line from a to b, both ends included. */
export function line(a: Hex, b: Hex): Hex[] {
	const n = distance(a, b);
	const out: Hex[] = [];
	for (let i = 0; i <= n; i++) {
		const t = n === 0 ? 0 : i / n;
		// A tiny nudge keeps ties from flipping between neighbours.
		out.push(round(a.q + (b.q - a.q) * t + 1e-6, a.r + (b.r - a.r) * t + 1e-6));
	}
	return out;
}

/** The outline of a flat-topped hexagon, as SVG points. */
export function hexPoints(x: number, y: number, s: number): string {
	const pts: string[] = [];
	for (let i = 0; i < 6; i++) {
		const a = (Math.PI / 3) * i;
		pts.push(`${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`);
	}
	return pts.join(" ");
}

/** One SVG path for many outlines (the background honeycomb). */
export function hexPath(centres: Array<{ x: number; y: number }>, s: number): string {
	return centres.map((c) => `M${hexPoints(c.x, c.y, s).split(" ").join("L")}Z`).join("");
}

/** A rectangle of honeycomb (offset columns) with cell size s, as centres. */
export function honeycomb(x0: number, y0: number, w: number, h: number, s: number): Array<{ x: number; y: number }> {
	const out: Array<{ x: number; y: number }> = [];
	const cols = Math.floor((w - 2 * s) / (1.5 * s)) + 1;
	const rows = Math.floor((h - SQRT3 * s * 1.5) / (SQRT3 * s)) + 1;
	for (let c = 0; c < cols; c++) {
		for (let r = 0; r < rows; r++) {
			out.push({ x: x0 + s + c * 1.5 * s, y: y0 + (SQRT3 * s) / 2 + r * SQRT3 * s + (c % 2 ? (SQRT3 * s) / 2 : 0) });
		}
	}
	return out;
}

/** The biggest cell size whose honeycomb in the box holds at least n cells. */
export function fitHoneycomb(n: number, w: number, h: number, max: number): number {
	let best = 1.5;
	for (let s = 1.5; s <= max; s += 0.25) {
		if (w < 2 * s || h < SQRT3 * s * 1.5) break;
		if (honeycomb(0, 0, w, h, s).length >= n) best = s;
		else break;
	}
	return best;
}
