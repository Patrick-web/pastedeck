import { describe, expect, it } from "vitest";
import { newSecret } from "./eventIds";
import { MAX_EVENT_MESSAGE_BYTES, MAX_ITEM_DATA, parseEventClientMessage, parseEventServerMessage } from "./eventMessages";

const parse = (value: unknown) => parseEventClientMessage(JSON.stringify(value));

describe("parseEventClientMessage", () => {
	it("accepts an attendee join and a host join", () => {
		const token = newSecret();
		expect(parse({ type: "join" })).toEqual({ ok: true, message: { type: "join" } });
		expect(parse({ type: "join", hostToken: token })).toEqual({ ok: true, message: { type: "join", hostToken: token } });
	});

	it("accepts a post of encrypted data with a UUID", () => {
		const item = { id: crypto.randomUUID(), data: "abc_-123" };
		expect(parse({ type: "post", item, extra: 1 })).toEqual({ ok: true, message: { type: "post", item } });
	});

	it("refuses posts that aren't base64url, are too long, or lack a UUID", () => {
		const id = crypto.randomUUID();
		expect(parse({ type: "post", item: { id, data: "<script>" } }).ok).toBe(false);
		expect(parse({ type: "post", item: { id, data: "" } }).ok).toBe(false);
		expect(parse({ type: "post", item: { id, data: "A".repeat(MAX_ITEM_DATA + 1) } }).ok).toBe(false);
		expect(parse({ type: "post", item: { id: "1", data: "abc" } }).ok).toBe(false);
	});

	it("accepts end and delete", () => {
		expect(parse({ type: "end" })).toEqual({ ok: true, message: { type: "end" } });
		expect(parse({ type: "delete" })).toEqual({ ok: true, message: { type: "delete" } });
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

	it("keeps the id of the post a refusal is about, and drops one that isn't a post id", () => {
		const id = crypto.randomUUID();
		expect(parseEventServerMessage(JSON.stringify({ type: "error", error: "too-many-posts", id }))).toEqual({ type: "error", error: "too-many-posts", id });
		expect(parseEventServerMessage(JSON.stringify({ type: "error", error: "too-many-posts", id: "<b>" }))).toEqual({ type: "error", error: "too-many-posts" });
	});

	it("reads the key check in the welcome, and refuses one that isn't base64url", () => {
		const welcome = { type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 0, keyCheck: "abc_-1" };
		expect(parseEventServerMessage(JSON.stringify(welcome))).toEqual(welcome);
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, keyCheck: "<b>" }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, keyCheck: "A".repeat(300) }))).toBeNull();
	});

	it("reads the host's storage use, in the welcome and on its own", () => {
		const welcome = { type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 0, storage: { used: 10, limit: 100 } };
		expect(parseEventServerMessage(JSON.stringify(welcome))).toEqual(welcome);
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, storage: { used: -1, limit: 100 } }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "storage", used: 10, limit: 100 }))).toEqual({ type: "storage", used: 10, limit: 100 });
		expect(parseEventServerMessage(JSON.stringify({ type: "storage", used: "10", limit: 100 }))).toBeNull();
	});

	it("reads items and history, dropping malformed entries' whole message", () => {
		const item = { id: crypto.randomUUID(), data: "abc", at: 5 };
		expect(parseEventServerMessage(JSON.stringify({ type: "item", item }))).toEqual({ type: "item", item });
		expect(parseEventServerMessage(JSON.stringify({ type: "items", items: [item, item] }))).toEqual({ type: "items", items: [item, item] });
		expect(parseEventServerMessage(JSON.stringify({ type: "items", items: [item, { id: "x", data: "abc", at: 1 }] }))).toBeNull();
	});

	it("reads the event's plan from the welcome, if it is a short name", () => {
		const welcome = { type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 0 };
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, plan: "free" }))).toEqual({ ...welcome, plan: "free" });
		expect(parseEventServerMessage(JSON.stringify(welcome))).toEqual(welcome);
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, plan: 5 }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, plan: "x".repeat(33) }))).toBeNull();
	});

	it("reads how the event shares files: stored, or live only", () => {
		const welcome = { type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 0 };
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, files: "live" }))).toEqual({ ...welcome, files: "live" });
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, files: "stored" }))).toEqual({ ...welcome, files: "stored" });
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, files: "torrent" }))).toBeNull();
	});

	it("reads state changes", () => {
		expect(parseEventServerMessage(JSON.stringify({ type: "state", state: "ended", expiresAt: 9 }))).toEqual({
			type: "state",
			state: "ended",
			expiresAt: 9,
		});
		expect(parseEventServerMessage(JSON.stringify({ type: "state", state: "gone", expiresAt: 9 }))).toBeNull();
	});

	it("reads why an expired event ended, on the welcome and on state changes", () => {
		const welcome = { type: "welcome", host: false, state: "expired", expiresAt: 1, attendees: 0 };
		for (const reason of ["deleted", "timed-out", "taken-down"]) {
			expect(parseEventServerMessage(JSON.stringify({ ...welcome, reason }))).toEqual({ ...welcome, reason });
			expect(parseEventServerMessage(JSON.stringify({ type: "state", state: "expired", expiresAt: 1, reason }))).toEqual({
				type: "state",
				state: "expired",
				expiresAt: 1,
				reason,
			});
		}
		expect(parseEventServerMessage(JSON.stringify({ ...welcome, reason: "aliens" }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "state", state: "expired", expiresAt: 1, reason: 5 }))).toBeNull();
	});

	it("is null for anything malformed", () => {
		expect(parseEventServerMessage(JSON.stringify({ type: "welcome", host: "yes", state: "live", expiresAt: 5, attendees: 2 }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "welcome", host: true, state: "party", expiresAt: 5, attendees: 2 }))).toBeNull();
		expect(parseEventServerMessage(JSON.stringify({ type: "count", attendees: -1 }))).toBeNull();
		expect(parseEventServerMessage("{")).toBeNull();
	});
});
