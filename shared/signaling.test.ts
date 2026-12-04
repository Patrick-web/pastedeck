import { describe, expect, it } from "vitest";
import { MAX_MESSAGE_BYTES, MAX_NAME_LENGTH, parseClientMessage, parseServerMessage } from "./signaling";

const parse = (value: unknown) => parseClientMessage(typeof value === "string" ? value : JSON.stringify(value));

describe("parseClientMessage", () => {
	it("accepts a join with a device name", () => {
		expect(parse({ type: "join", name: "Pixel 9" })).toEqual({ ok: true, message: { type: "join", name: "Pixel 9" } });
	});

	it("trims and shortens device names, and allows none", () => {
		const long = "x".repeat(MAX_NAME_LENGTH + 10);

		expect(parse({ type: "join", name: `  ${long}  ` })).toEqual({
			ok: true,
			message: { type: "join", name: "x".repeat(MAX_NAME_LENGTH) },
		});
		expect(parse({ type: "join" })).toEqual({ ok: true, message: { type: "join", name: "" } });
	});

	it("accepts a signal addressed to a peer", () => {
		const data = { type: "offer", sdp: "v=0..." };

		expect(parse({ type: "signal", to: "peer-1", data })).toEqual({
			ok: true,
			message: { type: "signal", to: "peer-1", data },
		});
	});

	it("accepts a text or code paste", () => {
		const paste = { id: "p1", paste_type: "code", text_content: "x = 1", live_paste: true };

		expect(parse({ type: "paste", paste })).toEqual({ ok: true, message: { type: "paste", paste } });
	});

	it("rejects messages that are too big", () => {
		const big = { type: "join", name: "x".repeat(MAX_MESSAGE_BYTES) };

		expect(parse(big)).toEqual({ ok: false, error: "too-big" });
	});

	it("rejects anything that isn't a known message", () => {
		for (const bad of ["not json", "null", "[]", "42", { type: "hack" }, { type: "join", name: 5 }]) {
			expect(parse(bad)).toEqual({ ok: false, error: "bad-message" });
		}
	});

	it("rejects signals without a target or with non-object data", () => {
		expect(parse({ type: "signal", data: {} })).toEqual({ ok: false, error: "bad-message" });
		expect(parse({ type: "signal", to: "", data: {} })).toEqual({ ok: false, error: "bad-message" });
		expect(parse({ type: "signal", to: "p", data: "x" })).toEqual({ ok: false, error: "bad-message" });
	});

	it("rejects pastes that aren't small text pastes", () => {
		const base = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

		expect(parse({ type: "paste", paste: { ...base, paste_type: "file" } }).ok).toBe(false);
		expect(parse({ type: "paste", paste: { ...base, text_content: "" } }).ok).toBe(false);
		expect(parse({ type: "paste", paste: { ...base, id: undefined } }).ok).toBe(false);
	});

	it("drops unknown fields", () => {
		const result = parse({ type: "join", name: "a", admin: true });

		expect(result).toEqual({ ok: true, message: { type: "join", name: "a" } });
	});
});

describe("parseServerMessage", () => {
	const ok = (value: unknown) => parseServerMessage(JSON.stringify(value));
	const paste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

	it("accepts each kind of message the room sends", () => {
		const messages = [
			{ type: "welcome", id: "me", peers: [{ id: "a", name: "Phone" }] },
			{ type: "peer-joined", peer: { id: "b", name: "" } },
			{ type: "peer-left", id: "b" },
			{ type: "signal", from: "a", data: { sdp: "v=0" } },
			{ type: "paste", from: "a", paste },
			{ type: "error", error: "room-full" },
		];
		for (const message of messages) expect(ok(message)).toEqual(message);
	});

	it("copies only known fields", () => {
		expect(ok({ type: "peer-left", id: "b", extra: 1 })).toEqual({ type: "peer-left", id: "b" });
		expect(ok({ type: "paste", from: "a", paste: { ...paste, file_url: "https://evil.example" } })).toEqual({
			type: "paste",
			from: "a",
			paste,
		});
	});

	it("returns null for anything else", () => {
		for (const bad of [
			"nope",
			"null",
			{ type: "welcome", id: "me", peers: "x" },
			{ type: "welcome", id: "me", peers: [{ id: 1, name: "" }] },
			{ type: "peer-joined", peer: null },
			{ type: "paste", from: "a", paste: { ...paste, paste_type: "file" } },
			{ type: "error", error: "made-up" },
			{ type: "unknown" },
		]) {
			expect(parseServerMessage(typeof bad === "string" ? bad : JSON.stringify(bad))).toBeNull();
		}
	});

	it("shortens names the room sends, in case the room is not ours", () => {
		const long = "n".repeat(500);

		expect(ok({ type: "peer-joined", peer: { id: "b", name: long } })).toEqual({
			type: "peer-joined",
			peer: { id: "b", name: "n".repeat(MAX_NAME_LENGTH) },
		});
	});
});
