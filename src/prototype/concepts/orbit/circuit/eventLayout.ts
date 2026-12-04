/**
 * PROTOTYPE: where things go on the circuit look's event board. Host chip and locker chip on one
 * trace; the audience as an LED matrix fed by a bus from the locker.
 */

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface BoardLayout {
	row: boolean;
	size: number;
	host: { x: number; y: number };
	locker: { x: number; y: number };
	/** The locker's label: centred under the trace. */
	label: Rect;
	font: number;
	led: { x: number; y: number; cell: number; cols: number };
	bus: Array<{ x: number; y: number }>;
}

/** The biggest square cell that fits n cells in the box, row by row. */
export function ledGrid(n: number, w: number, h: number, max = 40): { cell: number; cols: number; rows: number } {
	let best = { cell: 2, cols: Math.max(1, Math.floor(w / 2)), rows: 1 };
	for (let cell = 2; cell <= max; cell += 0.5) {
		const cols = Math.floor(w / cell);
		if (cols < 1) break;
		const rows = Math.ceil(n / cols);
		if (rows * cell > h) break;
		best = { cell, cols: Math.min(cols, n), rows };
	}
	return best;
}

const lineCount = (text: string, width: number, font: number) => Math.max(1, Math.ceil((text.length * font * 0.62) / Math.max(40, width)));

/** "line" is the feed-first strip: one row, no labels, as short as the chips allow (about 44 px). */
export type BoardVariant = "full" | "compact" | "strip" | "line" | "projector";

export function layoutBoard(w: number, h: number, variant: BoardVariant, capacity: number, lines: string[]): BoardLayout {
	const short = Math.min(w, h);
	const line = variant === "line";
	const pad = line ? 4 : variant === "strip" ? 6 : variant === "compact" ? 10 : variant === "projector" ? Math.round(short * 0.04) : 16;
	const font = variant === "projector" ? Math.max(12, Math.min(30, h * 0.03)) : variant === "strip" || line ? 9.5 : 11;
	const lineH = font * 1.3;
	const row = variant === "strip" || line || w / h >= 2.6;

	if (row) {
		const span = line ? Math.max(60, Math.min(260, w * 0.3)) : Math.max(60, Math.min(220, w * 0.24));
		const labelW = span + 10;
		const labelH = line ? 0 : lines.reduce((s, t) => s + lineCount(t, labelW, font), 0) * lineH;
		const size = line ? Math.max(16, Math.min(32, h - 2 * pad - 8)) : Math.max(20, Math.min(44, h - 2 * pad - labelH - 8));
		const y = pad + size / 2 + 2;
		const host = { x: pad + size / 2, y };
		const locker = { x: host.x + size + span, y };
		const label = { x: host.x - size / 2, y: y + size / 2 + 6, w: locker.x + size / 2 - (host.x - size / 2), h: labelH };
		const gx = locker.x + size / 2 + 22;
		const region = { w: Math.max(10, w - pad - gx), h: Math.max(10, h - 2 * pad) };
		const g = ledGrid(capacity, region.w, region.h, line ? 7 : 14);
		const led = { x: gx, y: pad + (region.h - g.rows * g.cell) / 2, cell: g.cell, cols: g.cols };
		return { row, size, host, locker, label, font, led, bus: [{ x: locker.x + size / 2 + 4, y }, { x: gx - 4, y }] };
	}

	const size = variant === "compact" ? 40 : variant === "projector" ? Math.max(48, Math.min(150, short * 0.18)) : Math.max(44, Math.min(76, short * 0.15));
	const silk = font + 4;
	const y = pad + silk + size / 2 + 4;
	const host = { x: Math.max(pad + size / 2 + 4, w * 0.16), y };
	const locker = { x: Math.min(w - pad - size / 2 - 4, w * 0.84), y };
	const labelW = locker.x - host.x - size - 12;
	const labelH = lines.reduce((s, t) => s + lineCount(t, labelW, font), 0) * lineH;
	const label = { x: host.x + size / 2 + 6, y: y + 10, w: labelW, h: labelH };
	const top = Math.max(y + size / 2 + 8 + font * 2.2, label.y + labelH + 12);
	const region = { w: w - 2 * pad, h: Math.max(10, h - pad - top) };
	const g = ledGrid(capacity, region.w, region.h, variant === "projector" ? short * 0.06 : 16);
	const gw = g.cols * g.cell;
	const led = { x: (w - gw) / 2, y: top + Math.max(0, (region.h - g.rows * g.cell) / 2) * 0.4, cell: g.cell, cols: g.cols };
	// The bus drops from the locker; if the matrix is narrower, it bends in at 45°.
	const ex = Math.min(locker.x, led.x + gw - g.cell / 2);
	const y0 = y + size / 2 + 4;
	const y1 = led.y - 4;
	const dx = Math.min(locker.x - ex, Math.max(0, y1 - y0));
	const bus = [{ x: locker.x, y: y0 }, { x: locker.x, y: y1 - dx }, { x: locker.x - dx, y: y1 }];
	return { row, size, host, locker, label, font, led, bus };
}
