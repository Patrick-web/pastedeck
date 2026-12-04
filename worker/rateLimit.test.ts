import { describe, expect, it } from "vitest";
import { newRateState, RATE_LIMIT_BURST, RATE_LIMIT_PER_SECOND, spend } from "./rateLimit";

describe("rate limit", () => {
	it("allows a burst, then refuses", () => {
		let state = newRateState(0);
		for (let i = 0; i < RATE_LIMIT_BURST; i++) {
			const result = spend(state, 0);
			expect(result.allowed).toBe(true);
			state = result.state;
		}
		const refused = spend(state, 0);
		expect(refused.allowed).toBe(false);
		expect(refused.state.strikes).toBe(1);
	});

	it("refills over time and forgives strikes", () => {
		let state = newRateState(0);
		for (let i = 0; i <= RATE_LIMIT_BURST; i++) state = spend(state, 0).state;

		const later = spend(state, 1000 / RATE_LIMIT_PER_SECOND);

		expect(later.allowed).toBe(true);
		expect(later.state.strikes).toBe(0);
	});

	it("takes other limits for other kinds of traffic", () => {
		const limits = { burst: 2, perSecond: 1 };
		let state = newRateState(0, limits);
		for (const expected of [true, true, false]) {
			const result = spend(state, 0, limits);
			expect(result.allowed).toBe(expected);
			state = result.state;
		}
		expect(spend(state, 1000, limits).allowed).toBe(true);
	});
});
