/**
 * Reads a QR code from a camera frame: with the browser's own reader where it has one for QR
 * codes (Chrome on Android), else with jsQR, loaded with `import()` only when scanning starts
 * (Safari has no reader of its own).
 */

/** A frame's pixels, RGBA, like ImageData. */
export interface Frame {
	data: Uint8ClampedArray<ArrayBuffer>;
	width: number;
	height: number;
}

/** The text of the QR code in a frame, or null. */
export type ReadQr = (frame: Frame) => Promise<string | null>;

/** The part of the Barcode Detection API used here (not in TypeScript's DOM types yet). */
interface Detector {
	detect(image: ImageData): Promise<Array<{ rawValue: string }>>;
}
interface DetectorClass {
	new (options: { formats: string[] }): Detector;
	getSupportedFormats(): Promise<string[]>;
}

async function browserReader(): Promise<ReadQr | null> {
	const Class = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
	if (typeof Class !== "function") return null;
	try {
		if (!(await Class.getSupportedFormats()).includes("qr_code")) return null;
		const detector = new Class({ formats: ["qr_code"] });
		return async ({ data, width, height }) => {
			const [code] = await detector.detect(new ImageData(data, width, height));
			return code?.rawValue ?? null;
		};
	} catch {
		return null;
	}
}

export async function qrReader(): Promise<ReadQr> {
	const browser = await browserReader();
	if (browser) return browser;
	const { default: jsQR } = await import("jsqr");
	return async ({ data, width, height }) => jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}
