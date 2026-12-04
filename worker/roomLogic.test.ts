import { describe, expect, it } from "vitest";
import { CLOSE_REPLACED } from "../shared/closeCodes";
import type { ServerMessage } from "../shared/signaling";
import {
	acceptsJoin,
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

describe("device identity", () => {
	/** Join `conn` as the device whose key gives `deviceId`. */
	function joinAs(conn: TestConnection, room: TestConnection[], deviceId: string) {
		onMessage(conn, JSON.stringify({ type: "join", name: "phone", device: "k".repeat(43) }), room, 0, { deviceId });
	}

	it("joins under the id worked out from the device's key", () => {
		const room = roomWith("a");
		const phone = connection("temporary");
		room.push(phone);

		joinAs(phone, room, "phone-id");

		expect(phone.peerId).toBe("phone-id");
		expect(phone.inbox).toEqual([{ type: "welcome", id: "phone-id", peers: [{ id: "a", name: "a" }] }]);
		expect(peer(room, "a").inbox).toEqual([{ type: "peer-joined", peer: { id: "phone-id", name: "phone" } }]);
	});

	it("replaces the device's old connection when it comes back, without telling the others it left", () => {
		const room = roomWith("a");
		const before = connection("t1");
		room.push(before);
		joinAs(before, room, "phone-id");
		peer(room, "a").inbox.length = 0;

		const after = connection("t2");
		room.push(after);
		joinAs(after, room, "phone-id");

		expect(before.closed?.code).toBe(CLOSE_REPLACED);
		expect(after.inbox).toEqual([{ type: "welcome", id: "phone-id", peers: [{ id: "a", name: "a" }] }]);
		expect(peer(room, "a").inbox).toEqual([{ type: "peer-joined", peer: { id: "phone-id", name: "phone" } }]);

		// The old socket closing later says nothing: the device is still here.
		onClose(before, room.filter((c) => c !== before));
		expect(peer(room, "a").inbox).toHaveLength(1);
	});

	it("lets a device back into a full room in place of its old connection", () => {
		const room = roomWith(...Array.from({ length: MAX_PEERS - 1 }, (_, i) => `p${i}`));
		const before = connection("t1");
		room.push(before);
		joinAs(before, room, "phone-id");

		const after = connection("t2");
		room.push(after);
		const raw = JSON.stringify({ type: "join", name: "phone", device: "k".repeat(43) });
		expect(acceptsJoin(after, raw, room, 0, "phone-id")).toBe(true);
		joinAs(after, room, "phone-id");

		expect(after.inbox[0]).toMatchObject({ type: "welcome", id: "phone-id" });
	});

	it("keeps the random id for a device that sends no key", () => {
		const room: TestConnection[] = [];
		const old = connection("random-id");
		room.push(old);

		send(old, room, { type: "join", name: "old app" });

		expect(old.inbox).toEqual([{ type: "welcome", id: "random-id", peers: [] }]);
	});
});

describe("device kind and renaming", () => {
	it("tells the others what kind of device joined", () => {
		const room = roomWith("a");
		const phone = connection("p");
		room.push(phone);

		send(phone, room, { type: "join", name: "Pixel", kind: "phone" });

		expect(peer(room, "a").inbox).toEqual([{ type: "peer-joined", peer: { id: "p", name: "Pixel", kind: "phone" } }]);
		const late = connection("late");
		room.push(late);
		send(late, room, { type: "join", name: "Mac", kind: "computer" });
		expect(late.inbox[0]).toMatchObject({ peers: expect.arrayContaining([{ id: "p", name: "Pixel", kind: "phone" }]) });
	});

	it("passes a new name to the others, and to devices joining later", () => {
		const room = roomWith("a", "b");

		send(peer(room, "a"), room, { type: "rename", name: "Work laptop" });

		expect(peer(room, "b").inbox).toEqual([{ type: "peer-renamed", id: "a", name: "Work laptop" }]);
		expect(peer(room, "a").inbox).toEqual([]);
		const late = connection("c");
		room.push(late);
		send(late, room, { type: "join", name: "c" });
		expect(late.inbox[0]).toMatchObject({ peers: expect.arrayContaining([{ id: "a", name: "Work laptop" }]) });
	});

	it("refuses a rename before joining", () => {
		const room: TestConnection[] = [];
		const a = connection("a");
		room.push(a);
		send(a, room, { type: "rename", name: "x" });
		expect(a.inbox).toEqual([{ type: "error", error: "not-joined" }]);
	});
});

describe("ICE servers", () => {
	it("gives a joining device the room's STUN and TURN servers", () => {
		const room: TestConnection[] = [];
		const a = connection("a");
		room.push(a);
		const iceServers = [{ urls: ["turn:turn.cloudflare.com:3478"], username: "u", credential: "p" }];

		onMessage(a, JSON.stringify({ type: "join", name: "a" }), room, 0, { iceServers });

		expect(a.inbox).toEqual([{ type: "welcome", id: "a", peers: [], iceServers }]);
	});

	it("leaves them out when the room has none", () => {
		const room: TestConnection[] = [];
		const a = connection("a");
		room.push(a);

		onMessage(a, JSON.stringify({ type: "join", name: "a" }), room, 0, { iceServers: null });

		expect(a.inbox).toEqual([{ type: "welcome", id: "a", peers: [] }]);
	});
});

describe("acceptsJoin (whether to fetch TURN credentials)", () => {
	const join = JSON.stringify({ type: "join", name: "x" });

	it("is true only for a join the room will accept", () => {
		const room = roomWith("a");
		const newcomer = connection("new");
		room.push(newcomer);

		expect(acceptsJoin(newcomer, join, room, 0)).toBe(true);
		expect(acceptsJoin(peer(room, "a"), join, room, 0)).toBe(false);
		expect(acceptsJoin(newcomer, JSON.stringify({ type: "signal", to: "a", data: {} }), room, 0)).toBe(false);
		expect(acceptsJoin(newcomer, "{bad", room, 0)).toBe(false);
	});

	it("is false when the room is full or the device is over its rate limit", () => {
		const full = roomWith(...Array.from({ length: MAX_PEERS }, (_, i) => `p${i}`));
		const extra = connection("extra");
		full.push(extra);
		expect(acceptsJoin(extra, join, full, 0)).toBe(false);

		const room = roomWith("a");
		const flooder = connection("flooder");
		room.push(flooder);
		for (let i = 0; i < RATE_LIMIT_BURST; i++) onMessage(flooder, "{bad", room, 0);
		expect(acceptsJoin(flooder, join, room, 0)).toBe(false);
	});

	it("doesn't spend from the rate limit itself", () => {
		const room: TestConnection[] = [];
		const a = connection("a");
		room.push(a);
		const before = a.state.tokens;

		acceptsJoin(a, join, room, 0);

		expect(a.state.tokens).toBe(before);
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

describe("pastes", () => {
	it("are not carried by the room: content goes device to device", () => {
		const room = roomWith("a", "b");
		const paste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

		send(peer(room, "a"), room, { type: "paste", paste });

		expect(peer(room, "b").inbox).toEqual([]);
		expect(peer(room, "a").inbox).toEqual([{ type: "error", error: "bad-message" }]);
	});
});

describe("before joining", () => {
	it("refuses signals", () => {
		const room = roomWith("a");
		const c = connection("c");
		room.push(c);

		send(c, room, { type: "signal", to: "a", data: {} });

		expect(c.inbox).toEqual([{ type: "error", error: "not-joined" }]);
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
	const flood = (from: TestConnection, room: TestConnection[], count: number, now: number) => {
		for (let i = 0; i < count; i++) send(from, room, { type: "signal", to: "b", data: { n: i } }, now);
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
