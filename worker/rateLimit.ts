/** Messages a connection may send at once before it has to slow down. */
export const RATE_LIMIT_BURST = 30;
/** How fast that budget refills. */
export const RATE_LIMIT_PER_SECOND = 10;
/** Dropped messages in a row before the connection should be closed. */
export const MAX_STRIKES = RATE_LIMIT_BURST;

/** A token bucket per connection. Stored on the WebSocket, so it survives hibernation. */
export interface RateState {
	/** Messages left in the budget. */
	tokens: number;
	/** When `tokens` was last topped up, in ms. */
	refilledAt: number;
	/** Messages dropped in a row for going over the limit. */
	strikes: number;
}

export function newRateState(now: number): RateState {
	return { tokens: RATE_LIMIT_BURST, refilledAt: now, strikes: 0 };
}

/** The budget at `now`, without spending anything. */
export function available(state: RateState, now: number): number {
	return Math.min(RATE_LIMIT_BURST, state.tokens + ((now - state.refilledAt) / 1000) * RATE_LIMIT_PER_SECOND);
}

/** Spend one message. Returns whether it was allowed and the new state. */
export function spend(state: RateState, now: number): { allowed: boolean; state: RateState } {
	const refilled = available(state, now);
	const allowed = refilled >= 1;
	return {
		allowed,
		state: { tokens: allowed ? refilled - 1 : refilled, refilledAt: now, strikes: allowed ? 0 : state.strikes + 1 },
	};
}
