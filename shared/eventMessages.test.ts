import { describe, expect, it } from "vitest";
import { newSecret } from "./eventIds";
import { MAX_EVENT_MESSAGE_BYTES, parseEventClientMessage, parseEventServerMessage } from "./eventMessages";

const parse = (value: unknown) => parseEventClientMessage(JSON.stringify(value));

describe("parseEventClientMessage", () => {
	it("accepts an attendee join and a host join", () => {
		const token = newSecret();
		expect(parse({ type: "join" })).toEqual({ ok: true, message: { type: "join" } });
		expect(parse({ type: "join", hostToken: token })).toEqual({ ok: true, message: { type: "join", hostToken: token } });
	});

	it("refuses a join with a malformed host token, and unknown messages", () => {
		expect(parse({ type: "join", hostToken: "short" })).toEqual({ ok: false, error: "bad-message" });
		expect(parse({ type: "shout" })).toEqual({ ok: false, error: "bad-message" });
		expect(parseEventClientMessage("{nope")).toEqual({ ok: false, error: "bad-message" });
	});

	it("refuses a message that is too big before parsing it", () => {
		expect(parseEventClientMessage("x".repeat(MAX_EVENT_MESSAGE_BYTES + 1))).toEqual({ ok: false, error: "too-big" });
	});
});

describe("parseEventServerMessage", () => {
	it("reads a welcome, copying only known fields", () => {
		const raw = JSON.stringify({ type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 2, extra: 1 });
		expect(parseEventServerMessage(raw)).toEqual({ type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 2 });
	});

	it("reads counts, state changes and errors", () => {
		expect(parseEventServerMessage(JSON.stringify({ type: "count", attendees: 3 }))).toEqual({ type: "count", attendees: 3 });
		expect(parseEventServerMessage(JSON.stringify({ type: "error", error: "event-full" }))).toEqual({
			type: "error",
			error: "event-full",
		});
	});

	it("is null for anything malformed", () => {
		expect(parseEventServerMessage(JSON.stringify({ type: "welcome", host: "yes", state: "live", expiresAt: 5, attendees: 2 }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "welcome", host: true, state: "party", expiresAt: 5, attendees: 2 }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "count", attendees: -1 }))).toBeNull();
		expect(parseEventServerMessage("{")).toBeNull();
	});
});
