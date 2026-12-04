import { describe, expect, it } from "vitest";
import { deliverySummary, relativeTime } from "./delivery";
import type { Delivery } from "../timeline/types";

const d = (state: Delivery["state"], bytes: number, total = 100): Delivery => ({ state, bytes, total });

describe("deliverySummary", () => {
	it("counts progress over every device and who has it", () => {
		expect(deliverySummary({ a: d("sent", 100), b: d("sending", 50), c: d("sending", 0) })).toEqual({
			label: "Sending 50% · 1 of 3 have it",
			tone: "pending",
			progress: 0.5,
		});
	});

	it("says only the percentage for one device", () => {
		expect(deliverySummary({ a: d("sending", 25) }).label).toBe("Sending 25%");
	});

	it("never rounds up to 100% before it is sent", () => {
		expect(deliverySummary({ a: d("sending", 999, 1000) }).label).toBe("Sending 99%");
	});

	it("says Sent once every device has it", () => {
		expect(deliverySummary({ a: d("sent", 100), b: d("sent", 100) })).toEqual({ label: "Sent", tone: "sent", progress: 1 });
	});

	it("says Failed, and how many have it when some do", () => {
		expect(deliverySummary({ a: d("failed", 10) }).label).toBe("Failed");
		expect(deliverySummary({ a: d("failed", 10), b: d("sent", 100) })).toMatchObject({ label: "Failed · 1 of 2 have it", tone: "failed" });
	});

	it("waits while no device has started", () => {
		expect(deliverySummary({ a: d("waiting", 0) }).label).toBe("Waiting…");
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
