import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Paste, TextPaste } from "../pastes/types";
import { FakeSocket } from "../test/roomSocket";
import { FakePeerConnection } from "../test/webrtc";
import { createRoomSession } from "./session";
import { fakeLifecycle } from "../test/lifecycle";
import type { IncomingProgress } from "../transfer/receive";
import { encodeChunk } from "../transfer/protocol";

function setup() {
	const sockets: FakeSocket[] = [];
	const configs: RTCIceServer[][] = [];
	const received: Array<{ paste: Paste; from: string }> = [];
	const session = createRoomSession({
		url: "ws://localhost/ws/maple-river-tiger-cloud",
		name: "Laptop",
		maxBytes: 1024,
		onPaste: (paste, from) => void received.push({ paste, from }),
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
	return { session, socket, configs, received };
}

/**
 * Join this session to a fake device "zz": answer its offer by hand and
 * return the far end of the data channel, which the test can use directly.
 */
async function connectToZz(socket: () => FakeSocket) {
	socket().open();
	socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }] });
	await vi.runAllTimersAsync();
	const offer = signalsSent(socket()).find((m) => "description" in m.data);
	const remote = new FakePeerConnection();
	await remote.setRemoteDescription(offer?.data.description as RTCSessionDescriptionInit);
	const answer = await remote.createAnswer();
	socket().receive({ type: "signal", from: "zz", data: { description: answer } });
	await vi.runAllTimersAsync();
	const far = remote.channels[0];
	if (!far) throw new Error("not connected");
	return far;
}

const signalsSent = (socket: FakeSocket) =>
	socket.sent.filter((m): m is { type: "signal"; to: string; data: Record<string, unknown> } => (m as { type: string }).type === "signal");

const text: TextPaste = { id: crypto.randomUUID(), paste_type: "text", text_content: "hi", live_paste: true };

beforeEach(() => {
	vi.useFakeTimers();
	FakePeerConnection.relayNext = false;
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

	it("tells which device each paste came from", async () => {
		const { socket, received } = setup();
		const far = await connectToZz(socket);

		far.send(JSON.stringify({ id: text.id, type: "text", content: "hi" }));
		await vi.runAllTimersAsync();

		expect(received).toEqual([{ paste: text, from: "zz" }]);
	});

	it("sends to one device with progress for it", async () => {
		const { session, socket } = setup();
		const far = await connectToZz(socket);
		const messages: unknown[] = [];
		far.addEventListener("message", (event) => messages.push(event.data));
		const states: string[] = [];

		const result = session.send(text, undefined, { to: "zz", onPeerProgress: (peer, _bytes, state) => states.push(`${peer}:${state}`) });
		await vi.runAllTimersAsync();

		expect(await result).toBe("sent");
		expect(messages).toHaveLength(1);
		expect(states).toEqual(["zz:sending", "zz:sent"]);
		expect(await session.send(text, undefined, { to: "nobody" })).toBe("no-peers");
	});

	it("says which connections go through a relay", async () => {
		FakePeerConnection.relayNext = true;
		const { session, socket } = setup();
		await connectToZz(socket);

		expect(session.state.connected).toEqual(["zz"]);
		expect(session.state.relayed).toEqual(["zz"]);
	});

	it("keeps the direct link and goes on receiving while the room connection is down", async () => {
		const { session, socket, received } = setup();
		const far = await connectToZz(socket);

		socket().drop();
		expect(session.state.room.status).toBe("reconnecting");
		expect(session.state.connected).toEqual(["zz"]);

		far.send(JSON.stringify({ id: text.id, type: "text", content: "hi" }));
		await vi.runAllTimersAsync();
		expect(received.map((r) => r.from)).toEqual(["zz"]);
	});

	it("can still send over a direct link while the room reconnects", async () => {
		const { session, socket } = setup();
		const far = await connectToZz(socket);
		const messages: unknown[] = [];
		far.addEventListener("message", (event) => messages.push(event.data));

		socket().drop();

		expect(await session.send(text)).toBe("sent");
		await vi.runAllTimersAsync();
		expect(messages).toHaveLength(1);
	});

	it("keeps the same link when the room welcomes it back", async () => {
		const { session, socket, configs } = setup();
		await connectToZz(socket);
		const links = configs.length;

		socket().drop();
		await vi.advanceTimersByTimeAsync(1000);
		socket().open();
		socket().receive({ type: "welcome", id: "me", peers: [{ id: "zz", name: "Phone" }] });
		await vi.runAllTimersAsync();

		expect(configs).toHaveLength(links);
		expect(session.state.connected).toEqual(["zz"]);
	});

	it("tells the sending device whether its paste arrived or was refused", async () => {
		let accept = true;
		const sockets: FakeSocket[] = [];
		createRoomSession({
			url: "ws://localhost/ws/x",
			name: "Laptop",
			maxBytes: 1024,
			onPaste: () => accept,
			openSocket: (url) => {
				const s = new FakeSocket(url);
				sockets.push(s);
				return s;
			},
			createConnection: () => new FakePeerConnection(),
		});
		const far = await connectToZz(() => sockets.at(-1) as FakeSocket);
		const answers: unknown[] = [];
		far.addEventListener("message", (event) => answers.push(JSON.parse(String(event.data))));

		const first = crypto.randomUUID();
		far.send(JSON.stringify({ id: first, type: "text", content: "fine" }));
		await vi.runAllTimersAsync();
		accept = false;
		const second = crypto.randomUUID();
		far.send(JSON.stringify({ id: second, type: "text", content: "not fine" }));
		await vi.runAllTimersAsync();

		expect(answers).toEqual([
			{ id: first, type: "ack" },
			{ id: second, type: "refused", reason: "invalid" },
		]);
	});

	it("stops a file arriving when the page is about to freeze, saying why", async () => {
		const life = fakeLifecycle();
		const progress: IncomingProgress[] = [];
		const sockets: FakeSocket[] = [];
		createRoomSession({
			url: "ws://localhost/ws/x",
			name: "Laptop",
			maxBytes: 1_000_000,
			onPaste: () => true,
			onProgress: (p) => progress.push(p),
			lifecycle: life,
			openSocket: (url) => {
				const s = new FakeSocket(url);
				sockets.push(s);
				return s;
			},
			createConnection: () => new FakePeerConnection(),
		});
		const far = await connectToZz(() => sockets.at(-1) as FakeSocket);
		const id = crypto.randomUUID();
		far.send(JSON.stringify({ id, type: "file-meta", kind: "file", name: "a.pdf", mime: "application/pdf", size: 100_000, chunks: 2 }));
		await vi.advanceTimersByTimeAsync(0);

		life.emit("freeze");

		expect(progress.at(-1)).toMatchObject({ id, failed: true, reason: "suspended" });
	});

	it("keeps the screen on while a file arrives or is sent, and lets it go after", async () => {
		const holds: string[] = [];
		const wakeLock = {
			hold: () => {
				holds.push("hold");
				return () => holds.push("release");
			},
		};
		const sockets: FakeSocket[] = [];
		const session = createRoomSession({
			url: "ws://localhost/ws/x",
			name: "Laptop",
			maxBytes: 1_000_000,
			onPaste: () => true,
			wakeLock,
			lifecycle: fakeLifecycle(),
			openSocket: (url) => {
				const s = new FakeSocket(url);
				sockets.push(s);
				return s;
			},
			createConnection: () => new FakePeerConnection(),
		});
		const far = await connectToZz(() => sockets.at(-1) as FakeSocket);

		const id = crypto.randomUUID();
		far.send(JSON.stringify({ id, type: "file-meta", kind: "file", name: "a.pdf", mime: "application/pdf", size: 3, chunks: 1 }));
		await vi.advanceTimersByTimeAsync(0);
		expect(holds).toEqual(["hold"]);
		far.send(encodeChunk(id, 0, new Uint8Array(3)));
		far.send(JSON.stringify({ id, type: "file-end" }));
		await vi.runAllTimersAsync();
		expect(holds).toEqual(["hold", "release"]);

		await session.send(text);
		expect(holds).toEqual(["hold", "release", "hold", "release"]);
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
