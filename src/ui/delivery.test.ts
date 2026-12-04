import { describe, expect, it } from "vitest";
import { deliverySummary, relativeTime } from "./delivery";
import type { Delivery } from "../timeline/types";

const d = (state: Delivery["state"], bytes: number, total = 100): Delivery => ({ state, bytes, total });

describe("deliverySummary", () => {
	it("counts progress over every device and who has it", () => {
		expect(deliverySummary({ a: d("sent", 100), b: d("sending", 50), c: d("sending", 0) })).toEqual({
			label: "SENDING 50% · 1 OF 3",
			tone: "pending",
			progress: 0.5,
		});
	});

	it("says only the percentage for one device", () => {
		expect(deliverySummary({ a: d("sending", 25) }).label).toBe("SENDING 25%");
	});

	it("never rounds up to 100% before it is sent", () => {
		expect(deliverySummary({ a: d("sending", 999, 1000) }).label).toBe("SENDING 99%");
	});

	it("says SENT once every device has it", () => {
		expect(deliverySummary({ a: d("sent", 100), b: d("sent", 100) })).toEqual({ label: "SENT TO ALL 2", tone: "sent", progress: 1 });
	});

	it("says FAILED, or how many have it when some do", () => {
		expect(deliverySummary({ a: d("failed", 10) }).label).toBe("FAILED");
		expect(deliverySummary({ a: d("failed", 10), b: d("sent", 100) })).toMatchObject({ label: "SENT TO 1 OF 2", tone: "failed" });
	});

	it("waits while no device has started", () => {
		expect(deliverySummary({ a: d("waiting", 0) }).label).toBe("WAITING");
	});

	it("reports nothing sent when there was nobody to send to", () => {
		expect(deliverySummary({}).tone).toBe("failed");
	});
});

describe("relativeTime", () => {
	const now = Date.UTC(2026, 11, 4, 12, 0, 0);
	it("is terse", () => {
		expect(relativeTime(now - 10_000, now)).toBe("now");
		expect(relativeTime(now - 5 * 60_000, now)).toBe("5 min");
		expect(relativeTime(now - 3 * 3_600_000, now)).toMatch(/\d/);
	});
});
