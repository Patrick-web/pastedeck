import { afterEach, describe, expect, it, vi } from "vitest";
import QRCode from "qrcode";
import { qrReader, type Frame } from "./qrReader";

/** A QR code drawn as a frame: black modules on white, 4 pixels each, with a quiet zone. */
function frameOf(text: string): Frame {
	const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
	const scale = 4;
	const quiet = 4;
	const width = (modules.size + quiet * 2) * scale;
	const data = new Uint8ClampedArray(width * width * 4).fill(255);
	for (let y = 0; y < modules.size; y++) {
		for (let x = 0; x < modules.size; x++) {
			if (!modules.get(y, x)) continue;
			for (let dy = 0; dy < scale; dy++) {
				for (let dx = 0; dx < scale; dx++) {
					const at = (((y + quiet) * scale + dy) * width + (x + quiet) * scale + dx) * 4;
					data.fill(0, at, at + 3);
				}
			}
		}
	}
	return { data, width, height: width };
}

afterEach(() => vi.unstubAllGlobals());

describe("qrReader", () => {
	it("reads a QR code with jsQR when the browser has no reader of its own", async () => {
		vi.stubGlobal("BarcodeDetector", undefined);
		const read = await qrReader();
		expect(await read(frameOf("https://pastedeck.pages.dev/#maple-river"))).toBe("https://pastedeck.pages.dev/#maple-river");
	});

	it("gives null for a frame without a code", async () => {
		vi.stubGlobal("BarcodeDetector", undefined);
		const read = await qrReader();
		expect(await read({ data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 })).toBeNull();
	});

	it("uses the browser's own reader when it reads QR codes", async () => {
		const detect = vi.fn(async () => [{ rawValue: "https://pastedeck.pages.dev/#nearby" }]);
		class FakeDetector {
			static getSupportedFormats = async () => ["qr_code", "ean_13"];
			constructor(readonly options: unknown) {}
			detect = detect;
		}
		vi.stubGlobal("BarcodeDetector", FakeDetector);
		vi.stubGlobal("ImageData", class { constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {} });
		const read = await qrReader();
		expect(await read(frameOf("anything"))).toBe("https://pastedeck.pages.dev/#nearby");
		expect(detect).toHaveBeenCalledOnce();
	});

	it("falls back to jsQR when the browser's reader can't read QR codes", async () => {
		class FakeDetector {
			static getSupportedFormats = async () => ["ean_13"];
			detect = vi.fn();
		}
		vi.stubGlobal("BarcodeDetector", FakeDetector);
		const read = await qrReader();
		expect(await read(frameOf("https://pastedeck.pages.dev/#e=gdg"))).toBe("https://pastedeck.pages.dev/#e=gdg");
	});
});
