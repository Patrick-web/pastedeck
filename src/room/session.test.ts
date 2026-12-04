import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TextPaste } from "../pastes/types";
import { FakeSocket } from "../test/roomSocket";
import { FakePeerConnection } from "../test/webrtc";
import { createRoomSession } from "./session";

function setup() {
	const sockets: FakeSocket[] = [];
	const configs: RTCIceServer[][] = [];
	const session = createRoomSession({
		url: "ws://localhost/ws/maple-river-tiger-cloud",
		name: "Laptop",
		maxBytes: 1024,
		onPaste: () => {},
		openSocket: (url) => {
			const socket = new FakeSocket(url);
			sockets.push(socket);
			return socket;
		},
		createConnection: (iceServers) => {
			configs.push(iceServers);
			return new FakePeerConnection();
		},
	});
	const socket = () => {
		const s = sockets.at(-1);
		if (!s) throw new Error("no socket");
		return s;
	};
	return { session, socket, configs };
}

const signalsSent = (socket: FakeSocket) =>
	socket.sent.filter((m): m is { type: "signal"; to: string; data: Record<string, unknown> } => (m as { type: string }).type === "signal");

const text: TextPaste = { id: crypto.randomUUID(), paste_type: "text", text_content: "hi", live_paste: true };

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe("createRoomSession", () => {
	it("offers a direct connection to a device already in the room, through the room", async () => {
		const { socket } = setup();
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }] });
		await vi.runAllTimersAsync();

		expect(signalsSent(socket())).toContainEqual({ type: "signal", to: "zz", data: { description: { type: "offer", sdp: expect.any(String) } } });
	});

	it("answers an offer that arrives through the room", async () => {
		const { socket } = setup();
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "aa", name: "Phone" }] });

		socket().receive({ type: "signal", from: "aa", data: { description: { type: "offer", sdp: "remote" } } });
		await vi.runAllTimersAsync();

		expect(signalsSent(socket())).toContainEqual({ type: "signal", to: "aa", data: { description: { type: "answer", sdp: expect.any(String) } } });
	});

	it("connects with the STUN and TURN servers the room handed out", async () => {
		const { socket, configs } = setup();
		const iceServers = [{ urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "p" }];
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }], iceServers });
		await vi.runAllTimersAsync();

		expect(configs).toEqual([iceServers]);
	});

	it("uses Cloudflare's public STUN server when the room has none", async () => {
		const { socket, configs } = setup();
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }] });
		await vi.runAllTimersAsync();

		expect(configs).toEqual([[{ urls: ["stun:stun.cloudflare.com:3478"] }]]);
	});

	it("says not-connected before it has joined, and no-peers when alone", async () => {
		const { session, socket } = setup();

		expect(session.connected).toBe(false);
		expect(await session.send(text)).toBe("not-connected");

		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [] });

		expect(session.connected).toBe(true);
		expect(await session.send(text)).toBe("no-peers");
	});

	it("closes the room and every direct connection", async () => {
		const { session, socket } = setup();
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }] });
		await vi.runAllTimersAsync();

		session.close();

		expect(socket().closed).toBe(true);
		expect(session.state.room.status).toBe("closed");
		expect(session.state.connected).toEqual([]);
	});
});
