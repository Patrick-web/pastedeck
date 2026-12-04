import { describe, expect, it } from "vitest";
import { route, wire, type Pt } from "./traces";

/** Every segment runs at 0°, 45° or 90°. */
function angled(points: Pt[]): boolean {
	return points.slice(1).every((p, i) => {
		const a = points[i]!;
		const dx = Math.abs(p.x - a.x);
		const dy = Math.abs(p.y - a.y);
		return dx < 0.01 || dy < 0.01 || Math.abs(dx - dy) < 0.01;
	});
}

describe("route", () => {
	it("runs straight when the pin is level with the row", () => {
		expect(route({ x: 0, y: 10 }, { x: 100, y: 10 }, "right")).toEqual([
			{ x: 0, y: 10 },
			{ x: 100, y: 10 },
		]);
	});

	it("uses a 45° jog to reach a row above or below a side pin", () => {
		const up = route({ x: 0, y: 100 }, { x: 200, y: 40 }, "right");
		const down = route({ x: 0, y: 40 }, { x: 200, y: 100 }, "right");
		for (const r of [up, down]) {
			expect(angled(r)).toBe(true);
			expect(r[0]).toEqual(r === up ? { x: 0, y: 100 } : { x: 0, y: 40 });
			expect(r[r.length - 1]).toEqual(r === up ? { x: 200, y: 40 } : { x: 200, y: 100 });
		}
	});

	it("turns at right angles when there is no room for 45°", () => {
		const r = route({ x: 0, y: 0 }, { x: 20, y: 100 }, "right");
		expect(angled(r)).toBe(true);
		expect(r[r.length - 1]).toEqual({ x: 20, y: 100 });
	});

	it("leaves a bottom pin downwards, then turns towards the row", () => {
		const r = route({ x: 50, y: 0 }, { x: 300, y: 200 }, "down");
		expect(angled(r)).toBe(true);
		expect(r[1]!.x).toBe(50);
		expect(r[r.length - 1]).toEqual({ x: 300, y: 200 });
	});
});

describe("wire", () => {
	const right = [10, 30, 50, 70].map((y) => ({ x: 100, y }));
	const bottom = [20, 40, 60, 80].map((x) => ({ x, y: 110 }));

	it("wires each row to its own pin: side pins beside the chip, bottom pins below it", () => {
		const traces = wire(right, bottom, [
			{ key: "count", x: 300, y: 32 },
			{ key: "latest", x: 300, y: 200 },
		], 8);
		expect(traces.map((t) => t.key)).toEqual(["count", "latest"]);
		expect(traces[0]!.points[0]).toEqual({ x: 100, y: 30 });
		expect(traces[1]!.points[0]).toEqual({ x: 80, y: 110 });
		for (const t of traces) expect(angled(t.points)).toBe(true);
	});

	it("never puts two rows on one pin", () => {
		const traces = wire(right, bottom, [
			{ key: "count", x: 300, y: 30 },
			{ key: "latest", x: 300, y: 31 },
		], 8);
		expect(traces[0]!.points[0]).not.toEqual(traces[1]!.points[0]);
	});

	it("draws nothing without pins", () => {
		expect(wire([], [], [{ key: "count", x: 300, y: 30 }], 8)).toEqual([]);
	});
});
