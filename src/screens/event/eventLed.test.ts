import { describe, expect, it } from "vitest";
import { eventLed, ledRest } from "./eventLed";

const base = { status: "connected" as const, event: "live" as const, attendees: 3, refusal: null, attempt: 0 };

describe("eventLed", () => {
	it("is live while the event runs, ended once it ends or is gone", () => {
		expect(eventLed(base)).toBe("live");
		expect(eventLed({ ...base, event: "ended" })).toBe("ended");
		expect(eventLed({ ...base, event: "expired" })).toBe("ended");
		expect(eventLed({ ...base, status: "expired" })).toBe("ended");
	});

	it("shows connecting, and offline when the connection is lost or refused", () => {
		expect(eventLed({ ...base, status: "connecting" })).toBe("connecting");
		expect(eventLed({ ...base, status: "reconnecting" })).toBe("offline");
		expect(eventLed({ ...base, status: "refused", refusal: "too-many" })).toBe("offline");
	});
});

describe("ledRest", () => {
	it("leaves out the words the LED already says", () => {
		expect(ledRest({ ...base, status: "connecting" }, "host")).toBe("");
		expect(ledRest({ ...base, attendees: 0 }, "attendee")).toBe("");
		expect(ledRest({ ...base, event: "ended" }, "attendee")).toBe("");
		expect(ledRest({ ...base, status: "reconnecting", attempt: 2 }, "host")).toBe("Reconnecting (attempt 2)…");
	});
});
