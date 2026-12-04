/**
 * Event limits per plan (docs/code-review.md §7.3). Every limit is read from
 * here, so offering paid plans later is a config change, not a refactor.
 * Times are in ms, sizes in bytes.
 */
const HOUR = 3600_000;
const MB = 1024 * 1024;

export interface PlanLimits {
	/** How long files and posts stay available after the host ends the event. */
	retentionAfterEnd: number;
	/** The longest an event can exist, from creation, even if never ended. */
	maxEventLifetime: number;
	maxFileSize: number;
	/** Files shared live only (the event has no file storage): everyone downloads at the same moment, so keep them smaller. */
	maxLiveFileSize: number;
	maxEventStorage: number;
	/** Live attendee connections at once. Hosts don't count. */
	maxAttendees: number;
	/** Text and link posts per event. */
	maxPosts: number;
}

export const PLANS = {
	free: {
		retentionAfterEnd: 24 * HOUR,
		maxEventLifetime: 7 * 24 * HOUR,
		maxFileSize: 100 * MB,
		maxLiveFileSize: 25 * MB,
		maxEventStorage: 500 * MB,
		maxAttendees: 200,
		maxPosts: 500,
	},
} as const satisfies Record<string, PlanLimits>;

export type PlanName = keyof typeof PLANS;

export function planLimits(plan: string): PlanLimits {
	return plan in PLANS ? PLANS[plan as PlanName] : PLANS.free;
}
