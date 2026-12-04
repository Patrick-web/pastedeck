/**
 * A QR code drawn as a circuit board, in module units (one unit = one module):
 * - finder patterns kept exact (7×7 ring, 3×3 core): chip footprints;
 * - alignment patterns kept exact;
 * - every other dark module as copper: runs of adjacent dark modules joined into solid
 *   bars 0.8 wide, a lone module a solid 0.8 pad, so every module centre stays dark;
 * - a Paste Deck chip in a cleared centre square, about 10% of the symbol (level H
 *   recovers 30%). The centre alignment pattern (version 7 and up) stays, as the chip's die.
 * Black on white with a 4-module quiet zone. Everything is axis-aligned rectangles except
 * the "PD" text, whose box is given so tests can treat it as fully dark.
 */
import QRCode from "qrcode";

export const QUIET = 4;
const PAD = 0.8;
const INSET = (1 - PAD) / 2;

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
	/** "k" black, "w" white. */
	fill: "k" | "w";
	/** What it is, for styling and tests. */
	part: "trace" | "finder" | "align" | "logo";
}

export interface LogoText {
	/** Centre of the text. */
	x: number;
	y: number;
	/** Font size (cap height is about 0.7 of it). */
	size: number;
	/** The text's box, for worst-case tests. */
	box: { x: number; y: number; w: number; h: number };
}

export interface BoardQr {
	/** Width and height, quiet zone included. */
	size: number;
	version: number;
	boxes: Box[];
	/** The cleared centre square (in symbol coordinates, quiet zone included). */
	logo: { x: number; y: number; s: number };
	text: LogoText;
}

/** Centre coordinates of the alignment patterns for a version (as in the QR spec). */
export function alignmentCentres(version: number): Array<[number, number]> {
	if (version === 1) return [];
	const count = Math.floor(version / 7) + 2;
	const size = version * 4 + 17;
	const step = size === 145 ? 26 : Math.ceil((size - 13) / (2 * count - 2)) * 2;
	const coords = [size - 7];
	for (let i = 1; i < count - 1; i++) coords[i] = coords[i - 1]! - step;
	coords.push(6);
	coords.reverse();
	const last = coords.length - 1;
	const out: Array<[number, number]> = [];
	coords.forEach((r, i) =>
		coords.forEach((c, j) => {
			if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
			out.push([r, c]);
		}),
	);
	return out;
}

export function boardQr(value: string): BoardQr {
	const qr = QRCode.create(value, { errorCorrectionLevel: "H" });
	const n = qr.modules.size;
	const dark = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && qr.modules.get(r, c) === 1;
	const boxes: Box[] = [];
	const at = (v: number) => v + QUIET;

	// Function patterns drawn exactly, kept out of the copper.
	const exact = new Uint8Array(n * n);
	const finders: Array<[number, number]> = [
		[0, 0],
		[0, n - 7],
		[n - 7, 0],
	];
	for (const [r0, c0] of finders) for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) exact[(r0 + r) * n + c0 + c] = 1;
	const aligns = alignmentCentres(qr.version);
	for (const [rc, cc] of aligns) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) exact[(rc + r) * n + cc + c] = 1;

	// The centre square: odd side (centred on a module), about 10% of the symbol, never
	// over a function pattern other than one alignment pattern right at the centre.
	const mid = (n - 1) / 2;
	const centreAlign = aligns.some(([r, c]) => r === mid && c === mid);
	let side = Math.floor(Math.sqrt(0.1) * n);
	if (side % 2 === 0) side -= 1;
	const clashes = (s: number) => {
		const o = mid - (s - 1) / 2;
		for (let r = o; r < o + s; r++)
			for (let c = o; c < o + s; c++) {
				const inCentreAlign = centreAlign && Math.abs(r - mid) <= 2 && Math.abs(c - mid) <= 2;
				if (qr.modules.isReserved(r, c) && !inCentreAlign) return true;
			}
		return false;
	};
	while (side > 3 && clashes(side)) side -= 2;
	const lo = mid - (side - 1) / 2;
	const hi = lo + side - 1;
	const cleared = (r: number, c: number) => r >= lo && r <= hi && c >= lo && c <= hi;
	const copper = (r: number, c: number) => dark(r, c) && !exact[r * n + c] && !cleared(r, c);

	// Copper: horizontal runs (a lone module is a run of one), then vertical runs of two or more.
	for (let r = 0; r < n; r++) {
		for (let c = 0; c < n; c++) {
			if (!copper(r, c) || copper(r, c - 1)) continue;
			let e = c;
			while (copper(r, e + 1)) e++;
			boxes.push({ x: at(c) + INSET, y: at(r) + INSET, w: e - c + PAD, h: PAD, fill: "k", part: "trace" });
		}
	}
	for (let c = 0; c < n; c++) {
		for (let r = 0; r < n; r++) {
			if (!copper(r, c) || copper(r - 1, c)) continue;
			let e = r;
			while (copper(e + 1, c)) e++;
			if (e > r) boxes.push({ x: at(c) + INSET, y: at(r) + INSET, w: PAD, h: e - r + PAD, fill: "k", part: "trace" });
		}
	}

	// Finders: 7×7 dark, 5×5 light, 3×3 dark.
	for (const [r0, c0] of finders) {
		boxes.push({ x: at(c0), y: at(r0), w: 7, h: 7, fill: "k", part: "finder" });
		boxes.push({ x: at(c0) + 1, y: at(r0) + 1, w: 5, h: 5, fill: "w", part: "finder" });
		boxes.push({ x: at(c0) + 2, y: at(r0) + 2, w: 3, h: 3, fill: "k", part: "finder" });
	}

	// The chip: outline, pins on four sides, a pin-1 mark; white inside.
	const L = { x: at(lo), y: at(lo), s: side };
	const line = 0.5;
	const pinLen = side >= 9 ? 0.9 : 0.6;
	const body = { x: L.x + pinLen + 0.1, y: L.y + pinLen + 0.1, s: side - 2 * (pinLen + 0.1) };
	boxes.push({ x: body.x, y: body.y, w: body.s, h: body.s, fill: "k", part: "logo" });
	boxes.push({ x: body.x + line, y: body.y + line, w: body.s - 2 * line, h: body.s - 2 * line, fill: "w", part: "logo" });
	const pins = Math.max(2, Math.floor(body.s / 2.2));
	const pinW = Math.min(0.5, body.s / pins / 2);
	for (let i = 0; i < pins; i++) {
		const along = body.x + ((i + 0.5) * body.s) / pins - pinW / 2;
		boxes.push({ x: along, y: L.y + 0.1, w: pinW, h: pinLen, fill: "k", part: "logo" });
		boxes.push({ x: along, y: body.y + body.s, w: pinW, h: pinLen, fill: "k", part: "logo" });
		boxes.push({ x: L.x + 0.1, y: along - body.x + body.y, w: pinLen, h: pinW, fill: "k", part: "logo" });
		boxes.push({ x: body.x + body.s, y: along - body.x + body.y, w: pinLen, h: pinW, fill: "k", part: "logo" });
	}
	const dot = Math.max(0.4, body.s * 0.08);
	boxes.push({ x: body.x + line + 0.3, y: body.y + line + 0.3, w: dot, h: dot, fill: "k", part: "logo" });

	// Alignment patterns: 5×5 dark, 3×3 light, centre dark; drawn last so the chip never covers one.
	for (const [rc, cc] of aligns) {
		boxes.push({ x: at(cc - 2), y: at(rc - 2), w: 5, h: 5, fill: "k", part: "align" });
		boxes.push({ x: at(cc - 1), y: at(rc - 1), w: 3, h: 3, fill: "w", part: "align" });
		boxes.push({ x: at(cc), y: at(rc), w: 1, h: 1, fill: "k", part: "align" });
	}

	// "PD": below the die when the centre alignment pattern is in the chip, else centred.
	const inner = { y: body.y + line, s: body.s - 2 * line };
	let text: LogoText;
	if (centreAlign) {
		const top = at(mid) + 3.5; // under the die and a light ring
		const band = inner.y + inner.s - top;
		const size = Math.max(0.8, Math.min(band * 0.95, inner.s * 0.3));
		text = { x: at(mid) + 0.5, y: top + band / 2, size, box: { x: at(mid) + 0.5 - size * 0.7, y: top + band / 2 - size * 0.4, w: size * 1.4, h: size * 0.8 } };
	} else {
		const size = inner.s * 0.5;
		text = { x: at(mid) + 0.5, y: at(mid) + 0.5, size, box: { x: at(mid) + 0.5 - size * 0.7, y: at(mid) + 0.5 - size * 0.4, w: size * 1.4, h: size * 0.8 } };
	}

	return { size: n + 2 * QUIET, version: qr.version, boxes, logo: L, text };
}
