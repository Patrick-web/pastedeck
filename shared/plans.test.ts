import { describe, expect, it } from "vitest";
import { planLimits } from "./plans";

const HOUR = 3600_000;
const MB = 1024 * 1024;

describe("plans", () => {
	it("free events: 24 h after the end, 7 days at most, 100 MB files (25 MB live), 500 MB in all, 200 attendees, 500 posts", () => {
		expect(planLimits("free")).toEqual({
			retentionAfterEnd: 24 * HOUR,
			maxEventLifetime: 7 * 24 * HOUR,
			maxFileSize: 100 * MB,
			maxLiveFileSize: 25 * MB,
			maxEventStorage: 500 * MB,
			maxAttendees: 200,
			maxPosts: 500,
		});
	});

	it("allows smaller files when they are only shared live (no storage)", () => {
		expect(planLimits("free").maxLiveFileSize).toBe(25 * MB);
	});

	it("falls back to free for a plan it doesn't know", () => {
		expect(planLimits("platinum")).toEqual(planLimits("free"));
	});
});
