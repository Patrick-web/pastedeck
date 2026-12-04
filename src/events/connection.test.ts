import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSecret } from "../../shared/eventIds";
import { FakeSocket } from "../test/roomSocket";
import { createEventConnection } from "./connection";
import { CLOSE_NOT_ALLOWED, CLOSE_TOO_MANY } from "../../shared/closeCodes";
import { fakeLifecycle } from "../test/lifecycle";

let sockets: FakeSocket[];
const socket = () => sockets.at(-1) as FakeSocket;
const say = (message: object) => socket().receive(JSON.stringify(message));

let received: unknown[][];
let life = fakeLifecycle();
let live: boolean[];
let frames: ArrayBuffer[];

function connect(hostToken?: string) {
	return createEventConnection({
		url: "ws://x/ws/event/abc",
		hostToken,
		onItems: (items, isLive) => {
			received.push(items);
			live.push(isLive);
		},
		onFrame: (frame) => frames.push(frame),
		lifecycle: life,
		openSocket: (url) => {
			const s = new FakeSocket(url);
			sockets.push(s);
			return s;
		},
	});
}

beforeEach(() => {
	sockets = [];
	received = [];
	live = [];
	frames = [];
	life = fakeLifecycle();
	vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("event connection", () => {
	it("joins as an attendee, or as host with the host token", () => {
		connect();
		socket().open();
		expect(socket().sent).toEqual([{ type: "join" }]);

		const token = newSecret();
		connect(token);
		socket().open();
		expect(socket().sent).toEqual([{ type: "join", hostToken: token }]);
	});

	it("keeps the event's state from the welcome and count updates", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 1234, attendees: 4 });
		expect(connection.state).toMatchObject({ status: "connected", host: false, event: "live", expiresAt: 1234, attendees: 4 });

		say({ type: "count", attendees: 5 });
		expect(connection.state.attendees).toBe(5);
	});

	it("ignores messages that don't check out", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: "yes", state: "live", expiresAt: 1, attendees: 1 });

		expect(connection.state.status).toBe("connecting");
	});

	it("reconnects after the connection drops", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });

		socket().drop();
		expect(connection.state.status).toBe("reconnecting");
		vi.advanceTimersByTime(1000);
		expect(sockets).toHaveLength(2);
	});

	it.each([
		["not-host", "wrong-host-link"],
		["unknown-event", "not-found"],
		["event-full", "full"],
	] as const)("stops for good on %s", (error, status) => {
		const connection = connect();
		socket().open();
		say({ type: "error", error });
		socket().drop(4403);

		expect(connection.state.status).toBe(status);
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(1);
	});

	it.each([
		[CLOSE_NOT_ALLOWED, "not-allowed"],
		[CLOSE_TOO_MANY, "too-many"],
	] as const)("stops retrying when the Worker refuses with close code %i, until asked", (code, refusal) => {
		const connection = connect();

		socket().drop(code);
		vi.advanceTimersByTime(60_000);

		expect(connection.state.status).toBe("refused");
		expect(connection.state.refusal).toBe(refusal);
		expect(sockets).toHaveLength(1);

		connection.retryNow();
		expect(sockets).toHaveLength(2);
		expect(connection.state.status).toBe("connecting");
	});

	it("reconnects at once when the network or the page comes back, and says when offline", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
		socket().drop();

		life.emit("offline");
		expect(connection.state.offline).toBe(true);
		life.emit("online");
		expect(connection.state.offline).toBe(false);
		expect(sockets).toHaveLength(2);

		socket().drop();
		life.emit("visible");
		expect(sockets).toHaveLength(3);
	});

	it("keeps the host's storage use from the welcome and each update", () => {
		const connection = connect(newSecret());
		socket().open();
		expect(connection.state.storage).toBeNull();
		say({ type: "welcome", host: true, state: "live", expiresAt: 1, attendees: 0, storage: { used: 10, limit: 100 } });
		expect(connection.state.storage).toEqual({ used: 10, limit: 100 });
		say({ type: "storage", used: 60, limit: 100 });
		expect(connection.state.storage).toEqual({ used: 60, limit: 100 });
	});

	it("counts reconnect attempts and can try again at once", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
		socket().drop();
		expect(connection.state.attempt).toBe(1);

		connection.retryNow();

		expect(sockets).toHaveLength(2);
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(2);
	});

	it("follows the event ending, and lets only the host end or delete it", () => {
		const attendee = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 1 });
		expect(attendee.end()).toBe(false);
		expect(attendee.deleteEvent()).toBe(false);

		const host = connect(newSecret());
		socket().open();
		say({ type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 1 });
		expect(host.end()).toBe(true);
		expect(host.deleteEvent()).toBe(true);
		expect(socket().sent.slice(-2)).toEqual([{ type: "end" }, { type: "delete" }]);

		say({ type: "state", state: "ended", expiresAt: 99 });
		expect(host.state).toMatchObject({ event: "ended", expiresAt: 99, status: "connected" });
	});

	it("remembers why the event ended", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 0 });
		expect(connection.state.endReason).toBeNull();

		say({ type: "state", state: "expired", expiresAt: 5, reason: "deleted" });

		expect(connection.state.endReason).toBe("deleted");
	});

	it("stops for good once the event has expired", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "expired", expiresAt: 5, attendees: 0 });
		socket().drop(4410);

		expect(connection.state).toMatchObject({ status: "expired", event: "expired" });
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(1);
	});

	it("stops when the event expires while connected", () => {
		const connection = connect();
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 0 });
		say({ type: "state", state: "expired", expiresAt: 5 });
		socket().drop(4410);

		expect(connection.state.status).toBe("expired");
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(1);
	});

	it("remembers the event's plan, free if the event doesn't say", () => {
		const connection = connect();
		socket().open();
		expect(connection.state.plan).toBe("free");
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 1, plan: "free" });
		expect(connection.state.plan).toBe("free");
	});

	it.each([
		["too-many-posts", /no more posts/i],
		["event-ended", /ended/i],
		["rate-limited", /too fast/i],
	] as const)("explains a refused post (%s) and clears it on the next post", (error, text) => {
		const host = connect(newSecret());
		socket().open();
		say({ type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 0 });

		say({ type: "error", error });
		expect(host.state.notice).toMatch(text);

		host.post({ id: crypto.randomUUID(), data: "x" });
		expect(host.state.notice).toBe("");
	});

	it("tells history apart from new posts", () => {
		connect();
		socket().open();
		const item = { id: crypto.randomUUID(), data: "x", at: 1 };
		say({ type: "items", items: [item] });
		say({ type: "item", item });

		expect(live).toEqual([false, true]);
	});

	it("knows whether files are stored or only shared live", () => {
		const connection = connect();
		socket().open();
		expect(connection.state.files).toBe("stored");
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 1, files: "live" });
		expect(connection.state.files).toBe("live");
	});

	it("receives binary frames as bytes, and lets only the host send them", () => {
		const attendee = connect();
		expect(socket().binaryType).toBe("arraybuffer");
		socket().open();
		say({ type: "welcome", host: false, state: "live", expiresAt: 5, attendees: 1, files: "live" });
		const data = new Uint8Array([1, 2, 3]).buffer;
		socket().receiveBinary(data);
		expect(frames).toEqual([data]);
		expect(attendee.sendFrame(new Uint8Array(3))).toBe(false);

		const host = connect(newSecret());
		socket().open();
		say({ type: "welcome", host: true, state: "live", expiresAt: 5, attendees: 1, files: "live" });
		socket().bufferedAmount = 123;
		expect(host.sendFrame(new Uint8Array([9]))).toBe(true);
		expect(socket().sent.at(-1)).toEqual(new Uint8Array([9]));
		expect(host.buffered()).toBe(123);
	});

	it("closes when asked and doesn't come back", () => {
		const connection = connect();
		connection.close();
		socket().drop(1000);

		expect(socket().closed).toBe(true);
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(1);
		expect(connection.state.status).toBe("closed");
	});

	it("passes on history and new posts", () => {
		connect();
		socket().open();
		const item = { id: crypto.randomUUID(), data: "abc", at: 1 };
		say({ type: "welcome", host: false, state: "live", expiresAt: 1, attendees: 1 });
		say({ type: "items", items: [item] });
		say({ type: "item", item });

		expect(received).toEqual([[item], [item]]);
	});

	it("posts only once connected as host", async () => {
		const connection = connect(newSecret());
		const item = { id: crypto.randomUUID(), data: "abc" };
		expect(await connection.post(item)).toBe("not-connected");

		socket().open();
		say({ type: "welcome", host: true, state: "live", expiresAt: 1, attendees: 0 });

		const result = connection.post(item);
		expect(socket().sent.at(-1)).toEqual({ type: "post", item });
		say({ type: "item", item: { ...item, at: 2 } });
		expect(await result).toBe("posted");
	});

	describe("a post the event refuses", () => {
		function host() {
			const connection = connect(newSecret());
			socket().open();
			say({ type: "welcome", host: true, state: "live", expiresAt: 1, attendees: 0 });
			return connection;
		}

		it.each([
			["too-many-posts", "full"],
			["event-ended", "ended"],
			["rate-limited", "rate-limited"],
			["too-big", "too-big"],
			["bad-message", "failed"],
		] as const)("answers %s as %s, instead of a notice after the fact", async (error, outcome) => {
			const connection = host();
			const result = connection.post({ id: crypto.randomUUID(), data: "abc" });

			say({ type: "error", error });

			expect(await result).toBe(outcome);
			expect(connection.state.notice).toBe("");
		});

		it("gives a refusal that names its post to that post, not the oldest waiting", async () => {
			const connection = host();
			const first = connection.post({ id: crypto.randomUUID(), data: "abc" });
			const secondId = crypto.randomUUID();
			const second = connection.post({ id: secondId, data: "def" });

			say({ type: "error", error: "too-many-posts", id: secondId });
			say({ type: "error", error: "event-ended" });

			expect(await second).toBe("full");
			expect(await first).toBe("ended");
		});

		it("says failed if the connection drops before the event answers", async () => {
			const connection = host();
			const result = connection.post({ id: crypto.randomUUID(), data: "abc" });

			socket().drop();

			expect(await result).toBe("failed");
		});

		it("says failed if the event never answers", async () => {
			const connection = host();
			const result = connection.post({ id: crypto.randomUUID(), data: "abc" });

			vi.advanceTimersByTime(30_000);

			expect(await result).toBe("failed");
		});
	});
});
