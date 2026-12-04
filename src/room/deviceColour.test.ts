import { describe, expect, it } from "vitest";
import { deviceColour, DEVICE_COLOURS } from "./deviceColour";

describe("deviceColour", () => {
	it("gives each device one of the eight device colours, the same every time", () => {
		expect(DEVICE_COLOURS).toBe(8);
		for (const id of ["a", "b", "Xy3_9-kQ", "0000000000000000000000"]) {
			const n = deviceColour(id);
			expect(Number.isInteger(n) && n >= 0 && n < 8).toBe(true);
			expect(deviceColour(id)).toBe(n);
		}
	});

	it("spreads devices across the colours", () => {
		const ids = Array.from({ length: 64 }, (_, i) => `device-${i}-${i * 7919}`);
		expect(new Set(ids.map(deviceColour)).size).toBeGreaterThanOrEqual(7);
	});
});
