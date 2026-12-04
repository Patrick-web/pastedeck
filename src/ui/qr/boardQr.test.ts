import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { alignmentCentres, boardQr, QUIET, type BoardQr } from "./boardQr";

const PX = 8;

/** Paints the boxes (all axis-aligned) into an RGBA buffer, white first. `text` paints the "PD" box dark (worst case). */
function rasterise(qr: BoardQr, text: boolean): { data: Uint8ClampedArray; side: number } {
	const side = Math.round(qr.size * PX);
	const data = new Uint8ClampedArray(side * side * 4).fill(255);
	const paint = (b: { x: number; y: number; w: number; h: number }, v: number) => {
		const x0 = Math.round(b.x * PX);
		const y0 = Math.round(b.y * PX);
		const x1 = Math.round((b.x + b.w) * PX);
		const y1 = Math.round((b.y + b.h) * PX);
		for (let y = Math.max(0, y0); y < Math.min(side, y1); y++)
			for (let x = Math.max(0, x0); x < Math.min(side, x1); x++) {
				const i = (y * side + x) * 4;
				data[i] = data[i + 1] = data[i + 2] = v;
			}
	};
	for (const b of qr.boxes) paint(b, b.fill === "k" ? 0 : 255);
	if (text) paint(qr.text.box, 0);
	return { data, side };
}

const ORIGIN = "https://pastedeck.justpatrick.workers.dev";
const EVENT_ID = "Qm9hcmRRUi1ldmVudC1pZA";
const KEY = "a2V5LWtleS1rZXkta2V5LWtleS1rZXkta2V5LWtleS0";
const VALUES = {
	room: `${ORIGIN}/#maple-river-tiger-cloud`,
	attendee: `${ORIGIN}/#event=${EVENT_ID}.${KEY}`,
	host: `${ORIGIN}/#event=${EVENT_ID}.${KEY}.dG9rZW4tdG9rZW4tdG9rZW4tdG9rZW4tdG9rZW4tdG8`,
	short: "pd",
};

describe("boardQr", () => {
	for (const [name, value] of Object.entries(VALUES)) {
		it(`scans: ${name} link`, () => {
			const qr = boardQr(value);
			for (const text of [false, true]) {
				const { data, side } = rasterise(qr, text);
				expect(jsQR(data, side, side, { inversionAttempts: "dontInvert" })?.data, `${name}, text ${text ? "dark" : "light"}`).toBe(value);
			}
		});
	}

	it("keeps a 4-module quiet zone: nothing is drawn there", () => {
		const qr = boardQr(VALUES.attendee);
		for (const b of qr.boxes.filter((b) => b.fill === "k")) {
			expect(b.x).toBeGreaterThanOrEqual(QUIET);
			expect(b.y).toBeGreaterThanOrEqual(QUIET);
			expect(b.x + b.w).toBeLessThanOrEqual(qr.size - QUIET + 1e-9);
			expect(b.y + b.h).toBeLessThanOrEqual(qr.size - QUIET + 1e-9);
		}
	});

	it("keeps the logo to about a tenth of the symbol", () => {
		for (const value of Object.values(VALUES)) {
			const qr = boardQr(value);
			const n = qr.size - 2 * QUIET;
			expect((qr.logo.s * qr.logo.s) / (n * n)).toBeLessThanOrEqual(0.12);
		}
	});

	it("draws every alignment pattern exactly, the centre one included", () => {
		const qr = boardQr(VALUES.host);
		const aligns = qr.boxes.filter((b) => b.part === "align" && b.w === 5);
		expect(aligns.length).toBe(alignmentCentres(qr.version).length);
		const mid = (qr.size - 1) / 2;
		expect(aligns.some((b) => b.x + 2 === mid && b.y + 2 === mid)).toBe(true);
	});

	it("finds the same alignment centres as the encoder reserves", () => {
		for (const version of [2, 7, 10, 13, 20]) {
			const value = "x".repeat([0, 0, 7, 0, 0, 0, 0, 40, 0, 0, 100, 0, 0, 160, 0, 0, 0, 0, 0, 0, 400][version]!);
			const qr = QRCode.create(value, { errorCorrectionLevel: "H" });
			for (const [r, c] of alignmentCentres(qr.version)) expect(qr.modules.isReserved(r, c), `v${qr.version} ${r},${c}`).toBeTruthy();
		}
	});

	it("never draws a copper pad smaller than 0.7 module", () => {
		const qr = boardQr(VALUES.room);
		for (const b of qr.boxes.filter((b) => b.part === "trace")) expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(0.7);
	});
});
