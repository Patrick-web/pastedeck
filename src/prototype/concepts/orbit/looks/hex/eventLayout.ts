/**
 * PROTOTYPE: where things go in the hex look's event picture. Host cell, a zigzag of path
 * cells, the sealed locker cell; the audience as a honeycomb of seat cells.
 */
import { honeycomb, fitHoneycomb, SQRT3 } from "./hexGrid";

export interface HexEventLayout {
	row: boolean;
	s: number;
	host: { x: number; y: number };
	path: Array<{ x: number; y: number }>;
	locker: { x: number; y: number };
	label: { x: number; y: number; w: number };
	font: number;
	seatSize: number;
	/** Seat centres, in the order people fill them (middle first). */
	seats: Array<{ x: number; y: number }>;
}

type Variant = "full" | "compact" | "strip" | "projector";

const lineCount = (text: string, width: number, font: number) => Math.max(1, Math.ceil((text.length * font * 0.6) / Math.max(40, width)));

/** Cells along a horizontal zigzag: q steps right, r keeps the row level. */
function band(x0: number, yTop: number, s: number, k: number) {
	const cells = Array.from({ length: k + 2 }, (_, q) => ({ x: x0 + s + q * 1.5 * s, y: yTop + (SQRT3 * s) / 2 + (q % 2 ? (SQRT3 * s) / 2 : 0) }));
	return { host: cells[0]!, path: cells.slice(1, -1), locker: cells[k + 1]!, width: (k + 1) * 1.5 * s + 2 * s, height: SQRT3 * s * 1.5 };
}

function seatsIn(capacity: number, x: number, y: number, w: number, h: number, max: number) {
	const size = fitHoneycomb(capacity, w, h, max);
	const all = honeycomb(x, y, w, h, size);
	const cx = x + w / 2;
	const cy = y + h / 2;
	const seats = all
		.map((c) => ({ ...c, d: Math.hypot((c.x - cx) * 0.8, c.y - cy) }))
		.sort((a, b) => a.d - b.d)
		.slice(0, capacity);
	// Close the gap above the blob, so the audience sits under the locker, not adrift.
	const lift = Math.max(0, Math.min(...seats.map((c) => c.y)) - (y + size));
	return { size, seats: seats.map((c) => ({ x: c.x, y: c.y - lift })) };
}

export function layoutHexEvent(w: number, h: number, variant: Variant, capacity: number, lines: string[]): HexEventLayout {
	const short = Math.min(w, h);
	const pad = variant === "strip" ? 6 : variant === "compact" ? 10 : variant === "projector" ? Math.round(short * 0.04) : 16;
	const font = variant === "projector" ? Math.max(12, Math.min(30, h * 0.03)) : variant === "strip" ? 9.5 : 11;
	const k = variant === "strip" ? 3 : variant === "compact" ? 4 : 5;
	const row = variant === "strip" || w / h >= 2.6;

	if (row) {
		const guessW = 170;
		const labelH = lines.reduce((n, t) => n + lineCount(t, guessW, font), 0) * font * 1.3;
		const s = Math.max(8, Math.min(20, (h - 2 * pad - labelH - 4) / (SQRT3 * 1.5)));
		const b = band(pad, pad, s, k);
		const label = { x: pad, y: pad + b.height + 4, w: Math.max(b.width, guessW) };
		const ax = pad + Math.max(b.width, guessW) + 18;
		const { size, seats } = seatsIn(capacity, ax, pad, Math.max(10, w - pad - ax), h - 2 * pad, 14);
		return { row, s, host: b.host, path: b.path, locker: b.locker, label, font, seatSize: size, seats };
	}

	const s = Math.max(12, Math.min(variant === "projector" ? 60 : 28, ((w - 2 * pad) / ((k + 1) * 1.5 + 2)) * 0.8, h * 0.075));
	const bw = (k + 1) * 1.5 * s + 2 * s;
	const top = pad + font * 1.6;
	const b = band((w - bw) / 2, top, s, k);
	const labelW = Math.max(bw, Math.min(w - 2 * pad, 260));
	const labelH = lines.reduce((n, t) => n + lineCount(t, labelW, font), 0) * font * 1.3;
	const label = { x: (w - labelW) / 2, y: top + b.height + 6, w: labelW };
	const ay = label.y + labelH + 14;
	const { size, seats } = seatsIn(capacity, pad, ay, w - 2 * pad, Math.max(10, h - pad - ay), variant === "projector" ? short * 0.04 : 12);
	return { row, s, host: b.host, path: b.path, locker: b.locker, label, font, seatSize: size, seats };
}
