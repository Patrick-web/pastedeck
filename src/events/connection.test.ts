import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSecret } from "../../shared/eventIds";
import { FakeSocket } from "../test/roomSocket";
import { createEventConnection } from "./connection";

let sockets: FakeSocket[];
const socket = () => sockets.at(-1) as FakeSocket;
const say = (message: object) => socket().receive(JSON.stringify(message));

function connect(hostToken?: string) {
	return createEventConnection({
		url: "ws://x/ws/event/abc",
		hostToken,
		openSocket: (url) => {
			const s = new FakeSocket(url);
			sockets.push(s);
			return s;
		},
	});
}

beforeEach(() => {
	sockets = [];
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

	it("closes when asked and doesn't come back", () => {
		const connection = connect();
		connection.close();
		socket().drop(1000);

		expect(socket().closed).toBe(true);
		vi.advanceTimersByTime(60_000);
		expect(sockets).toHaveLength(1);
		expect(connection.state.status).toBe("closed");
	});
});
