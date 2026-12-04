/**
 * Traces from the projector's QR chip to the rows beside it (board detail 30): 0°/45°/90°
 * routes only, one pin per row. Pure geometry; the presenter measures the DOM.
 */

export interface Pt {
	x: number;
	y: number;
}

export interface Target extends Pt {
	key: string;
}

export interface Trace {
	key: string;
	points: Pt[];
	/** Where the trace lands: drawn as a via. */
	via: Pt;
}

/**
 * A route from a pin to the left edge of a row. "right" leaves sideways from a right-hand
 * pin; "down" leaves from a bottom pin and turns right at 45°.
 */
export function route(s: Pt, t: Pt, exit: "right" | "down"): Pt[] {
	const dx = t.x - s.x;
	const dy = t.y - s.y;
	if (exit === "down") {
		const d = Math.max(0, Math.min(dx * 0.6, dy));
		return [s, { x: s.x, y: t.y - d }, { x: s.x + d, y: t.y }, t];
	}
	if (Math.abs(dy) < 0.5) return [s, t];
	if (dx < Math.abs(dy)) {
		const mx = s.x + dx / 2;
		return [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
	}
	const a = (dx - Math.abs(dy)) / 3;
	return [s, { x: s.x + a, y: s.y }, { x: s.x + a + Math.abs(dy), y: t.y }, t];
}

/**
 * Wires each target to a free pin: a row level with the chip takes the nearest right-hand
 * pin; a row below the bottom pins' tips takes the rightmost free bottom pin.
 * `clearance` is how far below the chip's bottom pins a row must be to count as "below".
 */
export function wire(right: Pt[], bottom: Pt[], targets: Target[], clearance: number): Trace[] {
	const used = new Set<Pt>();
	const chipBottom = bottom[0]?.y ?? Infinity;
	const traces: Trace[] = [];
	for (const t of targets) {
		const free = right.filter((p) => !used.has(p));
		let points: Pt[] | null = null;
		if (free.length && t.y < chipBottom + clearance) {
			const s = free.reduce((a, b) => (Math.abs(b.y - t.y) < Math.abs(a.y - t.y) ? b : a));
			used.add(s);
			points = route(s, t, "right");
		} else {
			const s = [...bottom].reverse().find((p) => !used.has(p));
			if (s) {
				used.add(s);
				points = route(s, t, "down");
			}
		}
		if (points) traces.push({ key: t.key, points, via: { x: t.x, y: t.y } });
	}
	return traces;
}

export function polyline(points: Pt[]): string {
	return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}
