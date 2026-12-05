import { describe, expect, it } from "vitest";
import { apca } from "./apca";

/** Reference values from the APCA-W3 0.0.98G-4g calculator (apcacontrast.com). */
describe("APCA lightness contrast", () => {
	it("matches the reference values", () => {
		expect(apca("#000000", "#FFFFFF")).toBeCloseTo(106.04, 1);
		expect(apca("#FFFFFF", "#000000")).toBeCloseTo(-107.88, 1);
		expect(apca("#888888", "#FFFFFF")).toBeCloseTo(63.06, 1);
		expect(apca("#FFFFFF", "#888888")).toBeCloseTo(-68.54, 1);
	});

	it("is zero for colours too close to tell apart", () => {
		expect(apca("#777777", "#787878")).toBe(0);
	});
});
