import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerMessage } from "../../shared/signaling";
import type { FilePaste, TextPaste } from "../pastes/types";
import { createRoomConnection, type RoomSocket } from "./connection";

/** A WebSocket the test drives by hand. */
class FakeSocket implements RoomSocket {
	sent: unknown[] = [];
	closed = false;
	private listeners: Record<string, Array<(event: { data?: unknown; code?: number }) => void>> = {};

	constructor(readonly url: string) {}

	addEventListener(type: string, listener: (event: { data?: unknown; code?: number }) => void) {
		(this.listeners[type] ??= []).push(listener);
	}
	send(data: string) {
		this.sent.push(JSON.parse(data));
	}
	close() {
		this.closed = true;
	}

	// Test controls
	open() {
		this.emit("open", {});
	}
	receive(message: ServerMessage | string) {
		this.emit("message", { data: typeof message === "string" ? message : JSON.stringify(message) });
	}
	drop(code = 1006) {
		this.emit("close", { code });
	}
	private emit(type: string, event: { data?: unknown; code?: number }) {
		for (const listener of this.listeners[type] ?? []) listener(event);
	}
}

const URL_ = "ws://localhost/ws/abandon-ability-able-about";
const text: TextPaste = { id: "p1", paste_type: "text", text_content: "hi", live_paste: true };

function setup() {
	const sockets: FakeSocket[] = [];
	const received: Array<{ paste: TextPaste; from: string }> = [];
	const room = createRoomConnection({
		url: URL_,
		name: "Laptop",
		openSocket: (url) => {
			const socket = new FakeSocket(url);
			sockets.push(socket);
			return socket;
		},
		onPaste: (paste, from) => received.push({ paste, from }),
	});
	const current = () => {
		const socket = sockets.at(-1);
		if (!socket) throw new Error("no socket opened");
		return socket;
	};
	return { room, sockets, received, current };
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

		expect(current().sent).toEqual([{ type: "join", name: "Laptop" }]);
	});

	it("is connected once the room welcomes it, and lists the peers", () => {
		const { room } = joined([{ id: "a", name: "Phone" }]);

		expect(room.state.status).toBe("connected");
		expect(room.connected).toBe(true);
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

describe("sending", () => {
	it("sends a text paste to the room", () => {
		const { room, current } = joined();

		expect(room.send(text)).toBe("sent");
		expect(current().sent.at(-1)).toEqual({ type: "paste", paste: text });
	});

	it("doesn't send before it has joined", () => {
		const { room, current } = setup();
		current().open();

		expect(room.send(text)).toBe("not-connected");
		expect(current().sent).toEqual([{ type: "join", name: "Laptop" }]);
	});

	it("says when a text is too big for the room", () => {
		const { room, current } = joined();
		const big = { ...text, text_content: "x".repeat(20_000) };

		expect(room.send(big)).toBe("too-big");
		expect(current().sent).toHaveLength(1);
	});

	it("can't send files or images yet", () => {
		const { room } = joined();
		const file: FilePaste = {
			id: "f1",
			paste_type: "file",
			text_content: "",
			file_name: "a.pdf",
			file_type: "application/pdf",
			file_size: 1,
			file_buffer: new ArrayBuffer(1),
			live_paste: true,
		};

		expect(room.send(file)).toBe("files-unavailable");
	});
});

describe("receiving", () => {
	it("hands on pastes from other devices", () => {
		const { received, current } = joined();

		current().receive({ type: "paste", from: "a", paste: text });

		expect(received).toEqual([{ paste: text, from: "a" }]);
	});
});

describe("reconnecting", () => {
	it("reconnects after the connection drops, then joins again", () => {
		const { room, sockets, current } = joined([{ id: "a", name: "Phone" }]);

		current().drop();

		expect(room.state.status).toBe("reconnecting");
		expect(room.state.peers).toEqual([]);
		expect(room.connected).toBe(false);

		vi.advanceTimersByTime(1000);
		expect(sockets).toHaveLength(2);

		current().open();
		expect(current().sent).toEqual([{ type: "join", name: "Laptop" }]);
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
