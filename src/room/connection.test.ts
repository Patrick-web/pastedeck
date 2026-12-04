import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoomConnection } from "./connection";
import { FakeSocket } from "../test/roomSocket";
import { fakeLifecycle } from "../test/lifecycle";
import { CLOSE_NOT_ALLOWED, CLOSE_REPLACED, CLOSE_TOO_MANY } from "../../shared/closeCodes";

const URL_ = "ws://localhost/ws/abandon-ability-able-about";

const KEY_1 = "1".repeat(43);
const KEY_2 = "2".repeat(43);

let life = fakeLifecycle();

function setup() {
	const sockets: FakeSocket[] = [];
	const keys = [KEY_1, KEY_2];
	const device = { key: () => keys[0] ?? "", renew: () => void keys.shift() };
	const signals: Array<{ from: string; data: unknown }> = [];
	const peerUpdates: Array<{ selfId: string | null; peers: string[] }> = [];
	const room = createRoomConnection({
		url: URL_,
		name: "Laptop",
		kind: "computer",
		device,
		lifecycle: life,
		openSocket: (url) => {
			const socket = new FakeSocket(url);
			sockets.push(socket);
			return socket;
		},
		onSignal: (from, data) => signals.push({ from, data }),
		onPeers: (selfId, peers) => peerUpdates.push({ selfId, peers: peers.map((p) => p.id) }),
	});
	const current = () => {
		const socket = sockets.at(-1);
		if (!socket) throw new Error("no socket opened");
		return socket;
	};
	return { room, sockets, signals, peerUpdates, current };
}

/** Open the socket and receive a welcome with these peers. */
function joined(peers: Array<{ id: string; name: string }> = []) {
	const ctx = setup();
	ctx.current().open();
	ctx.current().receive({ type: "welcome", id: "me", peers });
	return ctx;
}

beforeEach(() => {
	vi.useFakeTimers();
	life = fakeLifecycle();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("joining", () => {
	it("connects to the room and joins with the device name", () => {
		const { room, current } = setup();

		expect(current().url).toBe(URL_);
		expect(room.state.status).toBe("connecting");

		current().open();

		expect(current().sent).toEqual([{ type: "join", name: "Laptop", device: KEY_1, kind: "computer" }]);
	});

	it("when another tab takes over its identity, comes back at once as a new device", () => {
		const { room, sockets, current } = joined();

		current().drop(CLOSE_REPLACED);

		expect(room.state.status).toBe("connecting");
		expect(sockets).toHaveLength(2);
		current().open();
		expect(current().sent).toEqual([{ type: "join", name: "Laptop", device: KEY_2, kind: "computer" }]);
	});

	it("starts over with a device that comes back on a new connection", () => {
		const { current, peerUpdates } = joined([{ id: "a", name: "Phone" }]);
		peerUpdates.length = 0;

		current().receive({ type: "peer-joined", peer: { id: "a", name: "Phone" } });

		// Gone, then back: so this device drops its old direct link to it and makes a new one.
		expect(peerUpdates).toEqual([
			{ selfId: "me", peers: [] },
			{ selfId: "me", peers: ["a"] },
		]);
	});

	it("is connected once the room welcomes it, and lists the peers", () => {
		const { room } = joined([{ id: "a", name: "Phone" }]);

		expect(room.state.status).toBe("connected");
		expect(room.state.peers).toEqual([{ id: "a", name: "Phone" }]);
	});

	it("keeps the peer list up to date", () => {
		const { room, current } = joined([{ id: "a", name: "Phone" }]);

		current().receive({ type: "peer-joined", peer: { id: "b", name: "Tablet" } });
		current().receive({ type: "peer-left", id: "a" });

		expect(room.state.peers).toEqual([{ id: "b", name: "Tablet" }]);
	});

	it("ignores messages that don't check out", () => {
		const { room, current } = joined();

		current().receive("not json");
		current().receive(JSON.stringify({ type: "peer-joined", peer: { id: 5 } }));

		expect(room.state.peers).toEqual([]);
	});
});

describe("signals", () => {
	it("sends connection details to one peer through the room", () => {
		const { room, current } = joined([{ id: "a", name: "Phone" }]);

		room.sendSignal("a", { description: { type: "offer", sdp: "v=0" } });

		expect(current().sent.at(-1)).toEqual({ type: "signal", to: "a", data: { description: { type: "offer", sdp: "v=0" } } });
	});

	it("doesn't send signals before it has joined", () => {
		const { room, current } = setup();
		current().open();

		room.sendSignal("a", {});

		expect(current().sent).toEqual([{ type: "join", name: "Laptop", device: KEY_1, kind: "computer" }]);
	});

	it("hands on signals from other devices", () => {
		const { signals, current } = joined();

		current().receive({ type: "signal", from: "a", data: { candidate: { candidate: "c" } } });

		expect(signals).toEqual([{ from: "a", data: { candidate: { candidate: "c" } } }]);
	});
});

describe("peer updates", () => {
	it("reports who is in the room whenever it changes", () => {
		const { peerUpdates, current } = joined([{ id: "a", name: "Phone" }]);

		current().receive({ type: "peer-joined", peer: { id: "b", name: "Tablet" } });
		current().receive({ type: "peer-left", id: "a" });

		expect(peerUpdates).toEqual([
			{ selfId: "me", peers: ["a"] },
			{ selfId: "me", peers: ["a", "b"] },
			{ selfId: "me", peers: ["b"] },
		]);
	});

	it("keeps the devices through a dropped room connection, then takes the list from the next welcome", () => {
		const { room, peerUpdates, current } = joined([
			{ id: "a", name: "Phone" },
			{ id: "b", name: "Tablet" },
		]);
		peerUpdates.length = 0;

		current().drop();

		// Direct links don't need the room once they are up: nobody is dropped for this.
		expect(peerUpdates).toEqual([]);
		expect(room.state.peers.map((p) => p.id)).toEqual(["a", "b"]);
		expect(room.state.selfId).toBe("me");

		vi.advanceTimersByTime(1000);
		current().open();
		current().receive({ type: "welcome", id: "me", peers: [{ id: "a", name: "Phone" }] });

		expect(peerUpdates).toEqual([{ selfId: "me", peers: ["a"] }]);
	});

	it("lets go of everyone when the room is full on the way back", () => {
		const { room, peerUpdates, current } = joined([{ id: "a", name: "Phone" }]);
		current().drop();
		vi.advanceTimersByTime(1000);
		current().open();
		current().receive({ type: "error", error: "room-full" });
		current().drop(1008);

		expect(room.state.status).toBe("full");
		expect(peerUpdates.at(-1)).toEqual({ selfId: null, peers: [] });
	});
});

describe("reconnecting", () => {
	it("reconnects after the connection drops, then joins again", () => {
		const { room, sockets, current } = joined([{ id: "a", name: "Phone" }]);

		current().drop();

		expect(room.state.status).toBe("reconnecting");

		vi.advanceTimersByTime(1000);
		expect(sockets).toHaveLength(2);

		current().open();
		expect(current().sent).toEqual([{ type: "join", name: "Laptop", device: KEY_1, kind: "computer" }]);
	});

	it("waits longer after each failed attempt", () => {
		const { sockets, current } = joined();

		current().drop();
		vi.advanceTimersByTime(1000);
		current().drop();
		vi.advanceTimersByTime(1000);

		expect(sockets).toHaveLength(2);
		vi.advanceTimersByTime(1000);
		expect(sockets).toHaveLength(3);
	});

	it("doesn't reconnect to a full room", () => {
		const { room, sockets, current } = setup();
		current().open();
		current().receive({ type: "error", error: "room-full" });
		current().drop(1008);

		vi.advanceTimersByTime(60_000);

		expect(room.state.status).toBe("full");
		expect(sockets).toHaveLength(1);
	});

	it("counts reconnect attempts, and starts again from zero once back in", () => {
		const { room, current } = joined();
		expect(room.state.attempt).toBe(0);

		current().drop();
		expect(room.state.attempt).toBe(1);
		vi.advanceTimersByTime(1000);
		current().drop();
		expect(room.state.attempt).toBe(2);

		vi.advanceTimersByTime(2000);
		current().open();
		current().receive({ type: "welcome", id: "me", peers: [] });
		expect(room.state.attempt).toBe(0);
	});

	it("tries again at once when asked, instead of waiting", () => {
		const { room, sockets, current } = joined();
		current().drop();
		expect(sockets).toHaveLength(1);

		room.retryNow();

		expect(sockets).toHaveLength(2);
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(2);
	});

	it.each([
		[CLOSE_NOT_ALLOWED, "not-allowed"],
		[CLOSE_TOO_MANY, "too-many"],
	] as const)("stops retrying when the Worker refuses with close code %i, and says why", (code, refusal) => {
		const { room, sockets, current } = setup();

		current().drop(code);
		vi.advanceTimersByTime(60_000);

		expect(room.state.status).toBe("refused");
		expect(room.state.refusal).toBe(refusal);
		expect(sockets).toHaveLength(1);

		room.retryNow();
		expect(sockets).toHaveLength(2);
		expect(room.state.status).toBe("connecting");
		expect(room.state.refusal).toBeNull();
	});

	it("passes on the room's rate-limit error instead of dropping it", () => {
		const { room, current } = joined();

		current().receive({ type: "error", error: "rate-limited" });

		expect(room.state.error).toBe("rate-limited");
	});

	it("stops for good when closed", () => {
		const { room, sockets, current } = joined();

		room.close();
		current().drop(1000);
		vi.advanceTimersByTime(60_000);

		expect(current().closed).toBe(true);
		expect(room.state.status).toBe("closed");
		expect(sockets).toHaveLength(1);
	});
});

describe("renaming", () => {
	it("tells the room this device's new name, and joins with it next time", () => {
		const { room, current, sockets } = joined();

		room.rename("Work laptop");
		expect(current().sent.at(-1)).toEqual({ type: "rename", name: "Work laptop" });

		current().drop();
		vi.advanceTimersByTime(1000);
		current().open();
		expect(sockets).toHaveLength(2);
		expect(current().sent[0]).toMatchObject({ type: "join", name: "Work laptop" });
	});

	it("keeps the new name for the join when not connected", () => {
		const { room, current } = setup();
		room.rename("Work laptop");
		current().open();
		expect(current().sent).toEqual([{ type: "join", name: "Work laptop", device: KEY_1, kind: "computer" }]);
	});

	it("follows other devices' new names", () => {
		const { room, peerUpdates, current } = joined([{ id: "a", name: "Phone" }]);

		current().receive({ type: "peer-renamed", id: "a", name: "Work phone" });

		expect(room.state.peers).toEqual([{ id: "a", name: "Work phone" }]);
		expect(peerUpdates.at(-1)).toEqual({ selfId: "me", peers: ["a"] });
	});
});

describe("background, offline and sleep", () => {
	it("reconnects at once when the network comes back, instead of waiting", () => {
		const { room, sockets, current } = joined();
		current().drop();
		current().drop();
		vi.advanceTimersByTime(1000);
		current().drop();
		const before = sockets.length;

		life.emit("online");

		expect(sockets).toHaveLength(before + 1);
		expect(room.state.status).toBe("connecting");
	});

	it("reconnects at once when the page comes back to the front", () => {
		const { sockets, current } = joined();
		current().drop();
		const before = sockets.length;

		life.emit("visible");

		expect(sockets).toHaveLength(before + 1);
	});

	it("leaves a working connection alone when the page comes back", () => {
		const { sockets } = joined();
		life.emit("visible");
		life.emit("online");
		expect(sockets).toHaveLength(1);
	});

	it("says plainly when the device is offline", () => {
		life.setOnline(false);
		const { room } = setup();
		expect(room.state.offline).toBe(true);

		life.emit("online");
		expect(room.state.offline).toBe(false);
		life.emit("offline");
		expect(room.state.offline).toBe(true);
	});

	it("stops listening once closed", () => {
		const { room, sockets } = joined();
		room.close();
		life.emit("online");
		life.emit("visible");
		expect(sockets).toHaveLength(1);
	});
});
