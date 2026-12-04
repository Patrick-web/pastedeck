import { describe, expect, it } from "vitest";
import { avatarFor } from "./avatar";

describe("avatarFor", () => {
	it("uses the first letter of the device name", () => {
		expect(avatarFor({ id: "a", name: "laptop" }).initial).toBe("L");
		expect(avatarFor({ id: "a", name: "  pixel" }).initial).toBe("P");
	});

	it("keeps a whole emoji or accented letter", () => {
		expect(avatarFor({ id: "a", name: "🦊 Fox" }).initial).toBe("🦊");
		expect(avatarFor({ id: "a", name: "élan" }).initial).toBe("É");
	});

	it("falls back to a question mark without a name", () => {
		expect(avatarFor({ id: "a", name: "" }).initial).toBe("?");
	});

	it("gives each device a steady colour from its id", () => {
		const hue = avatarFor({ id: "peer-1", name: "x" }).hue;

		expect(avatarFor({ id: "peer-1", name: "renamed" }).hue).toBe(hue);
		expect(hue).toBeGreaterThanOrEqual(0);
		expect(hue).toBeLessThan(360);
	});

	it("spreads colours across devices", () => {
		const hues = new Set(Array.from({ length: 50 }, (_, i) => avatarFor({ id: crypto.randomUUID(), name: `${i}` }).hue));

		expect(hues.size).toBeGreaterThan(20);
	});
});
