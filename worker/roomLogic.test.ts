import { describe, expect, it } from "vitest";
import type { ServerMessage } from "../shared/signaling";
import {
	type Connection,
	MAX_PEERS,
	newConnectionState,
	onClose,
	onMessage,
	RATE_LIMIT_BURST,
	RATE_LIMIT_PER_SECOND,
} from "./roomLogic";

/** A connection that records what the room sends to it. */
function connection(peerId: string, now = 0) {
	const conn = {
		peerId,
		state: newConnectionState(now),
		inbox: [] as ServerMessage[],
		closed: null as null | { code: number; reason: string },
		send(message: ServerMessage) {
			conn.inbox.push(message);
		},
		close(code: number, reason: string) {
			conn.closed = { code, reason };
		},
	};
	return conn satisfies Connection;
}

type TestConnection = ReturnType<typeof connection>;

/** A room with these peers, each already joined under its own id as name. */
function roomWith(...ids: string[]) {
	const room: TestConnection[] = [];
	for (const id of ids) {
		const conn = connection(id);
		room.push(conn);
		send(conn, room, { type: "join", name: id });
	}
	for (const conn of room) conn.inbox.length = 0;
	return room;
}

function send(sender: TestConnection, room: TestConnection[], message: unknown, now = 0) {
	onMessage(sender, JSON.stringify(message), room, now);
}

function peer(room: TestConnection[], id: string): TestConnection {
	const conn = room.find((c) => c.peerId === id);
	if (!conn) throw new Error(`no peer ${id}`);
	return conn;
}

describe("joining", () => {
	it("welcomes a new peer with the peers already in the room", () => {
		const room = roomWith("a", "b");
		const c = connection("c");
		room.push(c);

		send(c, room, { type: "join", name: "Laptop" });

		expect(c.inbox).toEqual([
			{
				type: "welcome",
				id: "c",
				peers: [
					{ id: "a", name: "a" },
					{ id: "b", name: "b" },
				],
			},
		]);
	});

	it("tells everyone else that a peer joined", () => {
		const room = roomWith("a", "b");
		const c = connection("c");
		room.push(c);

		send(c, room, { type: "join", name: "Laptop" });

		const joined = { type: "peer-joined", peer: { id: "c", name: "Laptop" } };
		expect(peer(room, "a").inbox).toEqual([joined]);
		expect(peer(room, "b").inbox).toEqual([joined]);
	});

	it("doesn't list or notify connections that haven't joined", () => {
		const room = roomWith("a");
		const lurker = connection("lurker");
		const c = connection("c");
		room.push(lurker, c);

		send(c, room, { type: "join", name: "c" });

		expect(c.inbox[0]).toMatchObject({ peers: [{ id: "a", name: "a" }] });
		expect(lurker.inbox).toEqual([]);
	});

	it("refuses a second join from the same connection", () => {
		const room = roomWith("a");

		send(peer(room, "a"), room, { type: "join", name: "again" });

		expect(peer(room, "a").inbox).toEqual([{ type: "error", error: "already-joined" }]);
	});

	it("turns away a peer when the room is full", () => {
		const room = roomWith(...Array.from({ length: MAX_PEERS }, (_, i) => `p${i}`));
		const extra = connection("extra");
		room.push(extra);

		send(extra, room, { type: "join", name: "extra" });

		expect(extra.inbox).toEqual([{ type: "error", error: "room-full" }]);
		expect(extra.closed).not.toBeNull();
		expect(peer(room, "p0").inbox).toEqual([]);
	});
});

describe("leaving", () => {
	it("tells the others when a joined peer leaves", () => {
		const room = roomWith("a", "b", "c");
		const b = peer(room, "b");

		onClose(b, room.filter((c) => c !== b));

		expect(peer(room, "a").inbox).toEqual([{ type: "peer-left", id: "b" }]);
		expect(peer(room, "c").inbox).toEqual([{ type: "peer-left", id: "b" }]);
	});

	it("says nothing when a connection that never joined leaves", () => {
		const room = roomWith("a");
		const lurker = connection("lurker");

		onClose(lurker, room);

		expect(peer(room, "a").inbox).toEqual([]);
	});
});

describe("signals", () => {
	const offer = { type: "offer", sdp: "v=0" };

	it("passes a signal only to the peer it is addressed to", () => {
		const room = roomWith("a", "b", "c");

		send(peer(room, "a"), room, { type: "signal", to: "b", data: offer });

		expect(peer(room, "b").inbox).toEqual([{ type: "signal", from: "a", data: offer }]);
		expect(peer(room, "c").inbox).toEqual([]);
		expect(peer(room, "a").inbox).toEqual([]);
	});

	it("refuses a signal to a peer that isn't in the room", () => {
		const room = roomWith("a", "b");

		send(peer(room, "a"), room, { type: "signal", to: "someone-elsewhere", data: offer });
		send(peer(room, "a"), room, { type: "signal", to: "a", data: offer });

		expect(peer(room, "a").inbox).toEqual([
			{ type: "error", error: "unknown-peer" },
			{ type: "error", error: "unknown-peer" },
		]);
	});

	it("refuses a signal to a connection that hasn't joined", () => {
		const room = roomWith("a");
		const lurker = connection("lurker");
		room.push(lurker);

		send(peer(room, "a"), room, { type: "signal", to: "lurker", data: offer });

		expect(lurker.inbox).toEqual([]);
		expect(peer(room, "a").inbox).toEqual([{ type: "error", error: "unknown-peer" }]);
	});
});

describe("pastes (temporary, until WebRTC in step 5)", () => {
	const paste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

	it("forwards a paste to every other peer in the room", () => {
		const room = roomWith("a", "b", "c");

		send(peer(room, "a"), room, { type: "paste", paste });

		const forwarded = { type: "paste", from: "a", paste };
		expect(peer(room, "b").inbox).toEqual([forwarded]);
		expect(peer(room, "c").inbox).toEqual([forwarded]);
		expect(peer(room, "a").inbox).toEqual([]);
	});
});

describe("before joining", () => {
	it("refuses signals and pastes", () => {
		const room = roomWith("a");
		const c = connection("c");
		room.push(c);

		send(c, room, { type: "signal", to: "a", data: {} });
		send(c, room, { type: "paste", paste: { id: "p", paste_type: "text", text_content: "x", live_paste: true } });

		expect(c.inbox).toEqual([
			{ type: "error", error: "not-joined" },
			{ type: "error", error: "not-joined" },
		]);
		expect(peer(room, "a").inbox).toEqual([]);
	});
});

describe("bad messages", () => {
	it("answers a malformed message with an error", () => {
		const room = roomWith("a");

		onMessage(peer(room, "a"), "{nope", room, 0);

		expect(peer(room, "a").inbox).toEqual([{ type: "error", error: "bad-message" }]);
		expect(peer(room, "a").closed).toBeNull();
	});

	it("closes the connection on an oversized message", () => {
		const room = roomWith("a", "b");

		onMessage(peer(room, "a"), "x".repeat(100_000), room, 0);

		expect(peer(room, "a").inbox).toEqual([{ type: "error", error: "too-big" }]);
		expect(peer(room, "a").closed?.code).toBe(1009);
		expect(peer(room, "b").inbox).toEqual([]);
	});
});

describe("rate limits", () => {
	const paste = { id: "p", paste_type: "text", text_content: "x", live_paste: true };
	const flood = (from: TestConnection, room: TestConnection[], count: number, now: number) => {
		for (let i = 0; i < count; i++) send(from, room, { type: "paste", paste: { ...paste, id: `p${now}-${i}` } }, now);
	};

	// Joining spends from the budget too, so floods start once it has refilled.
	const later = 10_000;

	it("allows a burst, then drops messages over the limit", () => {
		const room = roomWith("a", "b");
		const a = peer(room, "a");

		flood(a, room, RATE_LIMIT_BURST + 5, later);

		expect(peer(room, "b").inbox).toHaveLength(RATE_LIMIT_BURST);
		expect(a.inbox).toEqual(Array(5).fill({ type: "error", error: "rate-limited" }));
		expect(a.closed).toBeNull();
	});

	it("refills the budget over time", () => {
		const room = roomWith("a", "b");
		const a = peer(room, "a");
		flood(a, room, RATE_LIMIT_BURST, later);
		peer(room, "b").inbox.length = 0;

		flood(a, room, RATE_LIMIT_PER_SECOND, later + 1000);

		expect(peer(room, "b").inbox).toHaveLength(RATE_LIMIT_PER_SECOND);
		expect(a.inbox).toEqual([]);
	});

	it("disconnects a connection that keeps flooding", () => {
		const room = roomWith("a", "b");
		const a = peer(room, "a");

		flood(a, room, RATE_LIMIT_BURST * 3, 0);

		expect(a.closed?.code).toBe(1008);
	});

	it("counts messages from connections that haven't joined", () => {
		const room = roomWith("a");
		const lurker = connection("lurker");
		room.push(lurker);

		for (let i = 0; i < RATE_LIMIT_BURST * 3; i++) onMessage(lurker, "{bad", room, 0);

		expect(lurker.closed?.code).toBe(1008);
	});
});
