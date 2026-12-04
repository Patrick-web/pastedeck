import { describe, expect, it } from "vitest";
import { canResend, createSlotMemory, deliveryLeds, deliverySummary, relativeTime } from "./delivery";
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

	it("says ARRIVED once every device has answered that it got it", () => {
		expect(deliverySummary({ a: d("arrived", 100) })).toEqual({ label: "ARRIVED", tone: "sent", progress: 1 });
		expect(deliverySummary({ a: d("arrived", 100), b: d("arrived", 100) }).label).toBe("ARRIVED ON ALL 2");
		// A device that never answers (an older version) still counts as having it.
		expect(deliverySummary({ a: d("arrived", 100), b: d("sent", 100) }).label).toBe("SENT TO ALL 2");
	});

	it("counts a refusal as not delivered", () => {
		expect(deliverySummary({ a: { ...d("refused", 0), reason: "busy" } })).toMatchObject({ label: "REFUSED", tone: "failed" });
		expect(deliverySummary({ a: d("refused", 0), b: d("arrived", 100) }).label).toBe("SENT TO 1 OF 2");
	});

	it("waits while no device has started", () => {
		expect(deliverySummary({ a: d("waiting", 0) }).label).toBe("WAITING");
	});

	it("reports nothing sent when there was nobody to send to", () => {
		expect(deliverySummary({}).tone).toBe("failed");
	});
});

describe("canResend", () => {
	it("is true for a failed delivery or a device that was only busy, not for one that can't take it", () => {
		expect(canResend(d("failed", 0))).toBe(true);
		expect(canResend({ ...d("refused", 0), reason: "busy" })).toBe(true);
		expect(canResend({ ...d("refused", 0), reason: "too-big" })).toBe(false);
		expect(canResend(d("arrived", 100))).toBe(false);
	});
});

describe("deliveryLeds: answers", () => {
	it("lights a device fully once it arrived, and says why a device refused", () => {
		const leds = deliveryLeds(
			{ a: d("arrived", 100), b: { ...d("refused", 0), reason: "too-big" } },
			["a", "b"],
			{ a: "Phone", b: "Mac" },
			createSlotMemory(),
		);
		expect(leds.map((l) => [l.lit, l.label])).toEqual([
			[4, "D1 Phone: arrived"],
			[0, "D2 Mac: refused (too big)"],
		]);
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

describe("deliveryLeds", () => {
	const names = { a: "Phone", b: "Tablet", c: "Laptop" };

	it("gives one light per device, numbered in the board's order", () => {
		const leds = deliveryLeds({ c: d("sending", 50), a: d("sent", 100) }, ["a", "b", "c"], names, createSlotMemory());
		expect(leds.map((l) => [l.ref, l.state, l.lit])).toEqual([
			["D1", "sent", 4],
			["D3", "sending", 2],
		]);
		expect(leds[1]!.label).toBe("D3 Laptop: sending 50%");
	});

	it("never lights every step before a device has it all", () => {
		expect(deliveryLeds({ a: d("sending", 99) }, ["a"], names, createSlotMemory())[0]!.lit).toBe(3);
		expect(deliveryLeds({ a: d("waiting", 0) }, ["a"], names, createSlotMemory())[0]!.lit).toBe(0);
	});

	it("keeps a device's number after it leaves", () => {
		const memory = createSlotMemory();
		memory.remember(["a", "b", "c"]);
		const leds = deliveryLeds({ b: d("failed", 10), c: d("sent", 100) }, ["a", "c"], names, memory);
		expect(leds.map((l) => l.ref)).toEqual(["D2", "D3"]);
		expect(leds[0]!.label).toBe("D2 Tablet: failed");
	});

	it("names a device it never saw as one that left", () => {
		const leds = deliveryLeds({ z: d("failed", 0) }, ["a"], {}, createSlotMemory());
		expect(leds[0]).toMatchObject({ ref: "D–", label: "D– A device that left: failed" });
	});
});
