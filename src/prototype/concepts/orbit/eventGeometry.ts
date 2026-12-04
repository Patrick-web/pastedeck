/**
 * PROTOTYPE: layout maths for Orbit's event picture (15-visualisation §3.8, adapted to Orbit).
 *
 * The host sits in the middle, the locker (our server's encrypted store) on the inner orbit,
 * and the audience as anonymous dots on the outer rings. Dot positions only say "someone is
 * here": they're filled in a fixed order, never per person.
 */

export interface DotSlot {
	x: number;
	y: number;
	r: number;
	/** 0 = innermost audience ring. */
	ring: number;
}

export interface EventLayout {
	cx: number;
	cy: number;
	/** Horizontal radius of the outermost ring; vertical is `rx * flatten`. */
	rx: number;
	flatten: number;
	locker: { x: number; y: number; rx: number };
	/** Audience rings (x radius), inner to outer. */
	rings: number[];
	/** Every possible seat, in the order people fill them. */
	slots: DotSlot[];
}

export interface EventLayoutOptions {
	/** ry / rx: 1 is a circle, small numbers a tilted, flat orbit (the attendee strip). */
	flatten: number;
	/** Where the locker sits on its orbit, degrees, 0 = 3 o'clock, clockwise. */
	lockerAngle: number;
	pad: number;
	capacity: number;
	ringCount: number;
}

/** 0..n-1 in bit-reversed order, so the first k are spread evenly round a ring. */
function spreadOrder(n: number): number[] {
	let bits = 0;
	while (1 << bits < n) bits++;
	const out: number[] = [];
	for (let i = 0; i < 1 << bits; i++) {
		let r = 0;
		for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
		if (r < n) out.push(r);
	}
	return out;
}

export function layoutEvent(w: number, h: number, o: EventLayoutOptions): EventLayout {
	const cx = w / 2;
	const cy = h / 2;
	const rx = Math.max(20, Math.min(w / 2 - o.pad, (h / 2 - o.pad) / o.flatten));
	const lockerR = rx * 0.42;
	const a = (o.lockerAngle * Math.PI) / 180;
	const locker = { x: cx + lockerR * Math.cos(a), y: cy + lockerR * o.flatten * Math.sin(a), rx: lockerR };

	const rings = Array.from({ length: o.ringCount }, (_, i) => rx * (0.64 + (0.36 * i) / Math.max(1, o.ringCount - 1)));
	const total = rings.reduce((s, r) => s + r, 0);
	const caps = rings.map((r) => Math.round((o.capacity * r) / total));
	caps[caps.length - 1]! += o.capacity - caps.reduce((s, c) => s + c, 0);

	const orders = caps.map(spreadOrder);
	const filled = caps.map(() => 0);
	const slots: DotSlot[] = [];
	for (let k = 0; k < o.capacity; k++) {
		// The ring that is least full for its size gets the next person: all rings thicken together.
		let ring = 0;
		for (let j = 1; j < caps.length; j++) if (filled[j]! / caps[j]! < filled[ring]! / caps[ring]!) ring = j;
		const cap = caps[ring]!;
		const idx = orders[ring]![filled[ring]!]!;
		filled[ring]!++;
		// Each ring starts at a different angle so dots never line up into spokes.
		const angle = ((idx + 0.5 * (ring % 2)) / cap) * Math.PI * 2 + ring * 0.37 - Math.PI / 2;
		const rr = rings[ring]!;
		// Dots on a flat orbit's near and far side differ a little in size: depth, not distance.
		const depth = o.flatten < 0.9 ? 1 + 0.18 * Math.sin(angle) : 1;
		const spacing = (2 * Math.PI * rr * Math.max(o.flatten, 0.55)) / cap;
		slots.push({ x: cx + rr * Math.cos(angle), y: cy + rr * o.flatten * Math.sin(angle), r: Math.max(1.6, Math.min(5, spacing * 0.3)) * depth, ring });
	}
	return { cx, cy, rx, flatten: o.flatten, locker, rings, slots };
}

/** The point at fraction t of the straight line from a to b, after trimming each end. */
export function along(a: { x: number; y: number }, b: { x: number; y: number }, gapA: number, gapB: number, t: number) {
	const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
	const ux = (b.x - a.x) / len;
	const uy = (b.y - a.y) / len;
	const sx = a.x + ux * gapA;
	const sy = a.y + uy * gapA;
	const usable = Math.max(0, len - gapA - gapB);
	const k = Math.min(1, Math.max(0, t));
	return { x: sx + ux * usable * k, y: sy + uy * usable * k, x0: sx, y0: sy, x1: sx + ux * usable, y1: sy + uy * usable, angle: (Math.atan2(uy, ux) * 180) / Math.PI };
}

/**
 * Lets a number change at most once a second (M20): the first change shows at once, later
 * ones wait for the rest of the second and show the latest value.
 */
export class SecondThrottle {
	private last = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private pending = 0;
	constructor(private readonly apply: (n: number) => void) {}
	push(n: number) {
		this.pending = n;
		if (this.timer) return;
		const wait = this.last + 1000 - Date.now();
		if (wait <= 0) this.flush();
		else this.timer = setTimeout(() => this.flush(), wait);
	}
	private flush() {
		this.timer = null;
		this.last = Date.now();
		this.apply(this.pending);
	}
	stop() {
		if (this.timer) clearTimeout(this.timer);
		this.timer = null;
	}
}
