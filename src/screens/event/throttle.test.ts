import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SecondThrottle } from "./throttle";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("SecondThrottle", () => {
	it("shows the first change at once and later ones at most once a second, latest value", () => {
		const shown: number[] = [];
		const t = new SecondThrottle((n) => shown.push(n));
		t.push(1);
		t.push(2);
		t.push(3);
		expect(shown).toEqual([1]);
		vi.advanceTimersByTime(1000);
		expect(shown).toEqual([1, 3]);
		t.stop();
	});

	it("stop drops a pending change", () => {
		const shown: number[] = [];
		const t = new SecondThrottle((n) => shown.push(n));
		t.push(1);
		t.push(2);
		t.stop();
		vi.advanceTimersByTime(2000);
		expect(shown).toEqual([1]);
	});
});
