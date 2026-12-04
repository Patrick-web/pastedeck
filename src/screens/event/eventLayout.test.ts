import { describe, expect, it } from "vitest";
import { layoutBoard, ledGrid } from "./eventLayout";

describe("ledGrid", () => {
	it("fits every seat in the box", () => {
		const g = ledGrid(200, 300, 120);
		expect(g.cols * g.rows).toBeGreaterThanOrEqual(200);
		expect(g.rows * g.cell).toBeLessThanOrEqual(120);
		expect(g.cols * g.cell).toBeLessThanOrEqual(300);
	});
});

describe("layoutBoard", () => {
	it("puts the host left of the locker on one trace", () => {
		for (const variant of ["full", "compact", "strip", "projector"] as const) {
			const L = layoutBoard(800, 300, variant, 200, ["Encrypted"]);
			expect(L.host.x).toBeLessThan(L.locker.x);
			expect(L.host.y).toBe(L.locker.y);
		}
	});

	it("lays a strip out in a row", () => {
		expect(layoutBoard(400, 112, "strip", 200, ["x"]).row).toBe(true);
		expect(layoutBoard(400, 400, "full", 200, ["x"]).row).toBe(false);
	});
});
