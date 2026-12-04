import { describe, expect, it } from "vitest";
import { CHIP, readout, silkLine } from "./marks";

describe("readout", () => {
	it("pads numbers to fixed width, like a readout", () => {
		expect(readout("5 min")).toBe("05 min");
		expect(readout("SENDING 7% · 1 OF 2")).toBe("SENDING 007% · 1 OF 2");
		expect(readout("2 KB")).toBe("002 KB");
		expect(readout("2.5 MB")).toBe("02.5 MB");
		expect(readout("512 Bytes")).toBe("512 Bytes");
		expect(readout("now")).toBe("now");
	});
});

describe("silkLine", () => {
	it("reads place, kind and size", () => {
		expect(silkLine({ number: 3, kind: "text", bytes: 2048 })).toBe("P03 · Text · 002 KB");
	});

	it("has no place for event posts", () => {
		expect(silkLine({ number: 0, kind: "image", bytes: 0 })).toBe("Image · 000 Bytes");
	});
});

describe("chip marks", () => {
	it("marks each kind", () => {
		expect(CHIP).toEqual({ text: "TXT", otp: "OTP", link: "URL", code: "CODE", markdown: "MD", image: "IMG", file: "FILE" });
	});
});
