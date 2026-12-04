import { describe, expect, it } from "vitest";
import { MAX_MESSAGE_BYTES, MAX_NAME_LENGTH, parseClientMessage, parseServerMessage } from "./signaling";

const parse = (value: unknown) => parseClientMessage(typeof value === "string" ? value : JSON.stringify(value));

describe("parseClientMessage", () => {
	it("accepts a join with the device's secret key, and refuses a malformed key", () => {
		const device = "k".repeat(43);
		expect(parse({ type: "join", name: "a", device })).toEqual({ ok: true, message: { type: "join", name: "a", device } });
		expect(parse({ type: "join", name: "a", device: "short" })).toEqual({ ok: false, error: "bad-message" });
		expect(parse({ type: "join", name: "a", device: 5 })).toEqual({ ok: false, error: "bad-message" });
	});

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

	it("doesn't accept pastes: the room never carries content", () => {
		const paste = { id: "p1", paste_type: "code", text_content: "x = 1", live_paste: true };

		expect(parse({ type: "paste", paste })).toEqual({ ok: false, error: "bad-message" });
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


	it("drops unknown fields", () => {
		const result = parse({ type: "join", name: "a", admin: true });

		expect(result).toEqual({ ok: true, message: { type: "join", name: "a" } });
	});
});

describe("parseServerMessage", () => {
	const ok = (value: unknown) => parseServerMessage(JSON.stringify(value));
	it("accepts each kind of message the room sends", () => {
		const messages = [
			{ type: "welcome", id: "me", peers: [{ id: "a", name: "Phone" }] },
			{ type: "peer-joined", peer: { id: "b", name: "" } },
			{ type: "peer-left", id: "b" },
			{ type: "signal", from: "a", data: { sdp: "v=0" } },
			{ type: "error", error: "room-full" },
		];
		for (const message of messages) expect(ok(message)).toEqual(message);
	});

	it("copies only known fields", () => {
		expect(ok({ type: "peer-left", id: "b", extra: 1 })).toEqual({ type: "peer-left", id: "b" });
		expect(ok({ type: "signal", from: "a", data: { sdp: "v=0" }, file_url: "x" })).toEqual({
			type: "signal",
			from: "a",
			data: { sdp: "v=0" },
		});
	});

	it("returns null for anything else", () => {
		for (const bad of [
			"nope",
			"null",
			{ type: "welcome", id: "me", peers: "x" },
			{ type: "welcome", id: "me", peers: [{ id: 1, name: "" }] },
			{ type: "peer-joined", peer: null },
			{ type: "paste", from: "a", paste: { id: "p1", paste_type: "text", text_content: "hi", live_paste: true } },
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

describe("ICE servers in the welcome", () => {
	const turn = { urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "p" };

	it("passes on STUN and TURN servers", () => {
		const message = { type: "welcome", id: "me", peers: [], iceServers: [{ urls: ["stun:stun.cloudflare.com:3478"] }, turn] };

		expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
	});

	it("drops addresses that aren't STUN or TURN, and fields it doesn't know", () => {
		const message = {
			type: "welcome",
			id: "me",
			peers: [],
			iceServers: [{ urls: ["javascript:alert(1)", "turn:ok.example:3478"], username: "u", extra: true }],
		};

		expect(parseServerMessage(JSON.stringify(message))).toEqual({
			type: "welcome",
			id: "me",
			peers: [],
			iceServers: [{ urls: ["turn:ok.example:3478"], username: "u" }],
		});
	});

	it("leaves them out when they don't check out, but keeps the welcome", () => {
		const message = { type: "welcome", id: "me", peers: [], iceServers: "turn:x" };

		expect(parseServerMessage(JSON.stringify(message))).toEqual({ type: "welcome", id: "me", peers: [] });
	});
});

describe("device kind and renaming", () => {
	it("accepts a join that says what kind of device it is, and refuses an unknown kind", () => {
		expect(parse({ type: "join", name: "a", kind: "phone" })).toEqual({ ok: true, message: { type: "join", name: "a", kind: "phone" } });
		expect(parse({ type: "join", name: "a", kind: "toaster" })).toEqual({ ok: false, error: "bad-message" });
	});

	it("accepts a rename, trimmed and shortened like a join's name", () => {
		expect(parse({ type: "rename", name: `  ${"x".repeat(MAX_NAME_LENGTH + 5)} ` })).toEqual({
			ok: true,
			message: { type: "rename", name: "x".repeat(MAX_NAME_LENGTH) },
		});
		expect(parse({ type: "rename", name: 5 })).toEqual({ ok: false, error: "bad-message" });
	});

	it("reads each device's kind, and renames", () => {
		const ok = (value: unknown) => parseServerMessage(JSON.stringify(value));
		expect(ok({ type: "peer-joined", peer: { id: "b", name: "Pixel", kind: "phone" } })).toEqual({
			type: "peer-joined",
			peer: { id: "b", name: "Pixel", kind: "phone" },
		});
		expect(ok({ type: "peer-joined", peer: { id: "b", name: "Pixel", kind: "toaster" } })).toEqual({
			type: "peer-joined",
			peer: { id: "b", name: "Pixel" },
		});
		expect(ok({ type: "peer-renamed", id: "b", name: "Work phone" })).toEqual({ type: "peer-renamed", id: "b", name: "Work phone" });
		expect(ok({ type: "peer-renamed", id: "b" })).toBeNull();
	});
});
