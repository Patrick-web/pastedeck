import { describe, expect, it } from "vitest";
import type { EventConnectionState } from "../../events/connection";
import { planLimits } from "../../../shared/plans";
import type { ListedPaste } from "../../pastes/types";
import { ago, endDeletesAt, endReasonText, eventTitle, expiryLine, formatDuration, meterCells, pasteIcon, postTitle, reportHref, statusLine, usageRows } from "./wording";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 4, 12, 0);

function state(over: Partial<EventConnectionState> = {}): EventConnectionState {
	return {
		status: "connected",
		host: true,
		event: "live",
		expiresAt: NOW + 7 * 24 * HOUR,
		attendees: 3,
		plan: "free",
		notice: "",
		files: "stored",
		refusal: null,
		attempt: 0,
		endReason: null,
		offline: false,
		storage: null,
		...over,
	};
}

const text = (text_content: string): ListedPaste => ({ id: "a", live_paste: true, paste_type: "text", text_content });
const file = (name: string, paste_type: "image" | "file" = "file"): ListedPaste => ({
	id: "f",
	live_paste: true,
	paste_type,
	text_content: name,
	file_name: name,
	file_type: "application/pdf",
	file_size: 10,
	file_buffer: new ArrayBuffer(10),
	file_url: "blob:x",
});

describe("statusLine", () => {
	it("says live and how many are connected", () => {
		expect(statusLine(state(), "host")).toBe("Live · 3 connected");
		expect(statusLine(state({ attendees: 0 }), "host")).toBe("Live · 0 connected");
		expect(statusLine(state({ attendees: 0 }), "attendee")).toBe("Live");
	});

	it("says ended and deleted", () => {
		expect(statusLine(state({ event: "ended" }), "attendee")).toBe("Ended");
		expect(statusLine(state({ event: "ended" }), "host")).toBe("Ended · 3 connected");
		expect(statusLine(state({ event: "expired" }), "host")).toBe("Deleted");
		expect(statusLine(state({ status: "expired", event: null }), "attendee")).toBe("Deleted");
	});

	it("says why a deleted event ended, when the event says", () => {
		expect(statusLine(state({ event: "expired", endReason: "deleted" }), "attendee")).toBe("Deleted by the host");
		expect(statusLine(state({ event: "expired", endReason: "timed-out" }), "attendee")).toBe("Time's up · deleted");
		expect(statusLine(state({ status: "expired", event: null, endReason: "taken-down" }), "host")).toBe("Taken down for breaking the rules");
	});

	it.each([
		["connecting", /connecting/i],
		["reconnecting", /reconnecting/i],
		["closed", /left/i],
		["wrong-host-link", /host link doesn't match/i],
		["not-found", /no event at this link, or it ended over 30 days ago/i],
		["full", /full/i],
	] as const)("describes the %s state", (status, wording) => {
		expect(statusLine(state({ status }), "host")).toMatch(wording);
	});

	it("names the reconnect attempt and tells refusals apart", () => {
		expect(statusLine(state({ status: "reconnecting", attempt: 2 }), "host")).toMatch(/attempt 2/);
		expect(statusLine(state({ status: "refused", refusal: "too-many" }), "host")).toMatch(/too many/i);
		expect(statusLine(state({ status: "refused", refusal: "not-allowed" }), "host")).toMatch(/can't open events/i);
	});
});

describe("expiryLine", () => {
	const plan = planLimits("free");

	it("while live, says how long after the end it is deleted", () => {
		expect(expiryLine(state(), plan, NOW)).toEqual({ text: "Deleted 24 hours after it ends", urgent: false });
	});

	it("once ended, says when, urgently in the last hour", () => {
		expect(expiryLine(state({ event: "ended", expiresAt: NOW + 20 * HOUR }), plan, NOW)?.text).toMatch(/^Deleted tomorrow, /);
		expect(expiryLine(state({ event: "ended", expiresAt: NOW + 3 * 24 * HOUR }), plan, NOW)?.text).toMatch(/^Deleted in 3 days, /);
		expect(expiryLine(state({ event: "ended", expiresAt: NOW + 40 * 60_000 }), plan, NOW)).toEqual({ text: "Deleted in 40 min", urgent: true });
		expect(expiryLine(state({ event: "ended", expiresAt: NOW - 1000 }), plan, NOW)).toEqual({ text: "Deleted in 1 min", urgent: true });
	});

	it("has nothing to say once deleted or before the event says", () => {
		expect(expiryLine(state({ event: "expired" }), plan, NOW)).toBeNull();
		expect(expiryLine(state({ status: "expired" }), plan, NOW)).toBeNull();
		expect(expiryLine(state({ expiresAt: null, event: null, status: "connecting" }), plan, NOW)).toBeNull();
	});
});

describe("endDeletesAt", () => {
	it("is the retention period from now, but never past the event's own end", () => {
		const plan = planLimits("free");
		expect(endDeletesAt(NOW + 7 * 24 * HOUR, plan, NOW)).toBe(NOW + 24 * HOUR);
		expect(endDeletesAt(NOW + HOUR, plan, NOW)).toBe(NOW + HOUR);
		expect(endDeletesAt(null, plan, NOW)).toBe(NOW + 24 * HOUR);
	});
});

describe("formatDuration", () => {
	it("uses hours up to two days, then whole days", () => {
		expect(formatDuration(24 * HOUR)).toBe("24 hours");
		expect(formatDuration(7 * 24 * HOUR)).toBe("7 days");
		expect(formatDuration(HOUR)).toBe("1 hour");
	});
});

describe("postTitle", () => {
	it("takes a file's name, or a text's first line without heading marks or scheme", () => {
		expect(postTitle(file("slides.pdf"))).toBe("slides.pdf");
		expect(postTitle(text("## Notes\nmore"))).toBe("Notes");
		expect(postTitle(text("  https://example.com/a  "))).toBe("example.com/a");
	});
});

describe("pasteIcon", () => {
	it("tells links, code, images and files apart", () => {
		expect(pasteIcon(text("example.com"))).toBe("link");
		expect(pasteIcon(text("hello there"))).toBe("text");
		expect(pasteIcon({ ...text("x"), paste_type: "code" })).toBe("code");
		expect(pasteIcon(file("a.pdf"))).toBe("file");
		expect(pasteIcon(file("a.png", "image"))).toBe("image");
	});
});

describe("ago", () => {
	it("says just now, minutes, then the time", () => {
		expect(ago(NOW - 10_000, NOW)).toBe("just now");
		expect(ago(NOW - 5 * 60_000, NOW)).toBe("5 min ago");
		expect(ago(NOW - 2 * HOUR, NOW)).toMatch(/\d/);
	});
});

describe("meterCells", () => {
	it("lights round(share × 20) cells", () => {
		expect(meterCells(0, 500)).toBe(0);
		expect(meterCells(1, 500)).toBe(0);
		expect(meterCells(13, 500)).toBe(1);
		expect(meterCells(250, 500)).toBe(10);
		expect(meterCells(500, 500)).toBe(20);
		expect(meterCells(900, 500)).toBe(20);
	});
});

describe("usageRows", () => {
	it("counts posts and people against the plan, warning near the limit", () => {
		const [posts, people] = usageRows({ posts: 452, attendees: 12, plan: planLimits("free") });
		expect(posts).toMatchObject({ label: "Posts", text: "452 of 500", cells: 18, warn: true, warning: "48 posts left" });
		expect(people).toMatchObject({ label: "Connected", text: "12 of 200", warn: false });
	});

	it("says when nothing is left", () => {
		const [posts, people] = usageRows({ posts: 500, attendees: 200, plan: planLimits("free") });
		expect(posts?.warning).toBe("No posts left");
		expect(people?.warning).toBe("Full");
	});
});

describe("reportHref", () => {
	it("mails the event id only", () => {
		const href = reportHref("reports@example.com", "abc123");
		expect(href).toMatch(/^mailto:reports@example\.com\?subject=/);
		expect(decodeURIComponent(href)).toContain("abc123");
	});

	it("is empty without an address", () => {
		expect(reportHref(null, "abc123")).toBe("");
	});
});

describe("eventTitle", () => {
	it("is a named event's name as words, or just Event", () => {
		expect(eventTitle({ name: "gdg-ke-2027-speaker1" })).toBe("gdg ke 2027 speaker1");
		expect(eventTitle({})).toBe("Event");
	});
});

describe("endReasonText", () => {
	it("says why, in a sentence, or nothing when the event didn't say", () => {
		expect(endReasonText("deleted")).toMatch(/host deleted/i);
		expect(endReasonText("timed-out")).toMatch(/time is up/i);
		expect(endReasonText("taken-down")).toMatch(/taken down/i);
		expect(endReasonText(null)).toBe("");
	});
});
