import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerInfo } from "../../shared/signaling";
import type { FilePaste, Paste, TextPaste } from "../pastes/types";
import type { IncomingProgress } from "../transfer/receive";
import { CHUNK_BYTES } from "../transfer/protocol";
import { FakePeerConnection } from "../test/webrtc";
import { createPeerMesh, LEFT_GRACE_MS, LINK_TIMEOUT_MS, MAX_LINK_ATTEMPTS, parseSignal, type PeerMesh } from "./mesh";

interface Device {
	/** Whether this device takes the pastes it gets (false: they "don't check out"). */
	accept: boolean;
	id: string;
	mesh: PeerMesh;
	received: Paste[];
	/** Who each received paste came from, in the same order. */
	senders: string[];
	progress: IncomingProgress[];
	connections: FakePeerConnection[];
}

/** Devices joined by a fake room that passes each signal to its target. */
function room(...ids: string[]) {
	const devices = new Map<string, Device>();
	/** Devices whose page is asleep (a locked phone, a tab put away): still in the room, but signals to them go nowhere. */
	const asleep = new Set<string>();
	for (const id of ids) {
		const device: Device = {
			id,
			accept: true,
			received: [],
			senders: [],
			progress: [],
			connections: [],
			mesh: createPeerMesh({
				maxBytes: 10 * 1024 * 1024,
				sendSignal: (to, data) => {
					// The room delivers asynchronously, like a real WebSocket.
					setTimeout(() => {
						if (!asleep.has(to)) devices.get(to)?.mesh.handleSignal(id, structuredClone(data));
					}, 0);
				},
				iceServers: () => turn,
				createConnection: () => {
					const pc = new FakePeerConnection();
					device.connections.push(pc);
					return pc;
				},
				onPaste: (paste, from) => {
					device.received.push(paste);
					device.senders.push(from);
					return device.accept;
				},
				onProgress: (p) => device.progress.push(p),
			}),
		};
		devices.set(id, device);
	}
	const get = (id: string) => {
		const device = devices.get(id);
		if (!device) throw new Error(`no device ${id}`);
		return device;
	};
	/** Tell every device who is in the room, as the room's welcome and peer-joined messages would. */
	const announce = () => {
		for (const device of devices.values()) {
			const peers: PeerInfo[] = ids.filter((id) => id !== device.id).map((id) => ({ id, name: id }));
			device.mesh.update(device.id, peers);
		}
	};
	return { get, announce, devices, asleep };
}

const settle = () => vi.runAllTimersAsync();
const text = (content: string): TextPaste => ({ id: crypto.randomUUID(), paste_type: "text", text_content: content, live_paste: true });
const file = (size: number): FilePaste => ({
	id: crypto.randomUUID(),
	paste_type: "file",
	text_content: "",
	file_name: "notes.pdf",
	file_type: "application/pdf",
	file_size: size,
	file_buffer: new Uint8Array(size).fill(7).buffer,
	live_paste: true,
});

/** The STUN/TURN servers the fake room handed out (null: none, as without TURN keys). */
let turn: RTCIceServer[] | null = null;

beforeEach(() => {
	vi.useFakeTimers();
	FakePeerConnection.all.clear();
	FakePeerConnection.relayNext = false;
	FakePeerConnection.unreachable = false;
	turn = null;
});
afterEach(() => {
	vi.useRealTimers();
});

describe("connecting", () => {
	it("connects two devices in the room directly", async () => {
		const r = room("a", "b");

		r.announce();
		await settle();

		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
		expect(r.get("b").mesh.state.connected).toEqual(["a"]);
	});

	it("only the device with the lower id makes the offer, so they never both do", async () => {
		const r = room("a", "b");

		r.announce();
		await settle();

		expect(r.get("a").connections.map((pc) => pc.offersMade)).toEqual([1]);
		expect(r.get("b").connections.map((pc) => pc.offersMade)).toEqual([0]);
	});

	it("passes ICE candidates once the other side is ready for them", async () => {
		const r = room("a", "b");

		r.announce();
		await settle();

		expect(r.get("b").connections[0]?.candidatesAdded).toEqual([{ candidate: expect.stringContaining("candidate:"), sdpMid: "0" }]);
	});

	it("starts every link over when this device's own id changes", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const a = r.get("a");

		a.mesh.update("a", [{ id: "b", name: "b" }]);
		expect(a.connections).toHaveLength(1);

		// Which side offers depends on the ids, so the old link can't be kept.
		a.mesh.update("c", [{ id: "b", name: "b" }]);
		expect(a.mesh.state.connected).toEqual([]);
		expect(a.connections).toHaveLength(2);
	});

	it("sends nothing new to a device the room says left, but keeps its link a while in case it comes back", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").mesh.update("a", []);

		// Not shown in the room, so it must not quietly receive what is sent to everyone.
		expect(r.get("a").mesh.state.connected).toEqual([]);
		expect(await r.get("a").mesh.send(text("not for b"))).toBe("no-peers");
		expect(await r.get("a").mesh.send(text("not for b"), undefined, { to: "b" })).toBe("no-peers");
		await vi.advanceTimersByTimeAsync(100);
		expect(r.get("b").received).toEqual([]);
		expect(r.get("a").connections[0]?.connectionState).not.toBe("closed");
	});

	it("closes the link of a device that hasn't come back after the grace period", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").mesh.update("a", []);
		await vi.advanceTimersByTimeAsync(LEFT_GRACE_MS);

		expect(r.get("a").connections[0]?.connectionState).toBe("closed");
	});

	it("lets a file already on its way finish after the room says its sender left", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const sending = r.get("b").mesh.send(file(300_000));

		r.get("a").mesh.update("a", []);
		await sending;
		await settle();

		expect(r.get("a").received).toHaveLength(1);
	});

	it("forgets a device that left once its link closes", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		r.get("a").mesh.update("a", []);

		r.get("b").mesh.close();
		await settle();

		expect(r.get("a").mesh.state.connected).toEqual([]);
		expect(r.get("a").connections[0]?.connectionState).toBe("closed");
	});

	it("forgets at once a device that left before its link opened", async () => {
		const r = room("a", "b");
		r.get("a").mesh.update("a", [{ id: "b", name: "b" }]);

		r.get("a").mesh.update("a", []);

		expect(r.get("a").connections[0]?.connectionState).toBe("closed");
	});

	it("keeps the link to a device that comes back while it is still open", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").mesh.update("a", []);
		r.get("a").mesh.update("a", [{ id: "b", name: "b" }]);
		await vi.advanceTimersByTimeAsync(LEFT_GRACE_MS);

		expect(r.get("a").connections).toHaveLength(1);
		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
		expect(await r.get("a").mesh.send(text("welcome back"))).toBe("sent");
	});

	it("starts a new link to a device that comes back after its old link died (a reloaded page)", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		// b's page reloads: its old link is gone, and a hears it rejoin.
		r.get("b").connections[0]?.close();
		r.get("a").mesh.update("a", []);
		r.get("a").mesh.update("a", [{ id: "b", name: "b" }]);

		expect(r.get("a").connections).toHaveLength(2);
	});

	it("marks a file that was arriving as failed when its link drops", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const id = crypto.randomUUID();
		// b starts sending a 2-byte file to a, then the link fails before it finishes.
		r.get("b").connections[0]?.channels[0]?.send(JSON.stringify({ id, type: "file-meta", kind: "file", name: "big.zip", mime: "application/zip", size: 2, chunks: 1 }));
		await settle();
		expect(r.get("a").progress.at(-1)).toMatchObject({ id, failed: false });

		r.get("a").connections[0]?.fail();

		expect(r.get("a").progress.at(-1)).toMatchObject({ id, failed: true, reason: "disconnected" });
	});

	it("tries again after a connection fails", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").connections[0]?.fail();
		expect(r.get("a").mesh.state.connected).toEqual([]);
		await settle();

		expect(r.get("a").connections).toHaveLength(2);
		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
	});
});

describe("a device that can't be reached", () => {
	it("gives up after a few attempts, saying there was no relay to fall back on", async () => {
		FakePeerConnection.unreachable = true;
		const r = room("a", "b");
		r.announce();
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * 5000);

		expect(r.get("a").mesh.state.unreachable).toEqual({ b: "no-relay" });
		expect(r.get("b").mesh.state.unreachable).toEqual({ a: "no-relay" });
		const made = r.get("a").connections.length;
		await vi.advanceTimersByTimeAsync(60_000);
		expect(r.get("a").connections).toHaveLength(made);
	});

	it("says it simply failed when a relay was there", async () => {
		turn = [{ urls: ["turn:turn.example:3478"], username: "u", credential: "p" }];
		FakePeerConnection.unreachable = true;
		const r = room("a", "b");
		r.announce();
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * 5000);

		expect(r.get("a").mesh.state.unreachable).toEqual({ b: "failed" });
	});

	it.each(["a", "b"])("tries again when asked, from either end (%s)", async (asker) => {
		FakePeerConnection.unreachable = true;
		const r = room("a", "b");
		r.announce();
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * 5000);
		FakePeerConnection.unreachable = false;

		r.get(asker).mesh.retryPeer(asker === "a" ? "b" : "a");
		await vi.advanceTimersByTimeAsync(1000);

		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
		expect(r.get("a").mesh.state.unreachable).toEqual({});
		expect(r.get("b").mesh.state.unreachable).toEqual({});
	});

	it("counts attempts afresh after a link has worked", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		for (let i = 0; i < MAX_LINK_ATTEMPTS + 1; i++) {
			r.get("a").connections.at(-1)?.fail();
			await vi.advanceTimersByTimeAsync(5000);
		}
		expect(r.get("a").mesh.state.unreachable).toEqual({});
		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
	});

	it.each([
		["offers", "a", "b"],
		["answers", "b", "a"],
	])("gives up on a device that never %s, instead of connecting for ever", async (_, awake, sleeper) => {
		const r = room("a", "b");
		r.asleep.add(sleeper);
		r.announce();

		await vi.advanceTimersByTimeAsync(LINK_TIMEOUT_MS - 1);
		expect(r.get(awake).mesh.state.unreachable).toEqual({});
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * (LINK_TIMEOUT_MS + 5000));

		expect(r.get(awake).mesh.state.unreachable).toEqual({ [sleeper]: "no-relay" });
		expect(r.get(awake).mesh.state.connected).toEqual([]);
	});

	it("links up when a device that didn't answer wakes and is asked again", async () => {
		const r = room("a", "b");
		r.asleep.add("b");
		r.announce();
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * (LINK_TIMEOUT_MS + 5000));
		r.asleep.delete("b");

		r.get("a").mesh.retryPeer("b");
		await vi.advanceTimersByTimeAsync(1000);

		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
		expect(r.get("b").mesh.state.connected).toEqual(["a"]);
	});

	it("doesn't time out a link that opened", async () => {
		const r = room("a", "b");
		r.announce();
		await vi.advanceTimersByTimeAsync(LINK_TIMEOUT_MS * 3);

		expect(r.get("a").connections).toHaveLength(1);
		expect(r.get("a").mesh.state.connected).toEqual(["b"]);
	});

	it("forgets a device it couldn't reach once it leaves the room", async () => {
		FakePeerConnection.unreachable = true;
		const r = room("a", "b");
		r.announce();
		await vi.advanceTimersByTimeAsync(MAX_LINK_ATTEMPTS * 5000);

		r.get("a").mesh.update("a", []);

		expect(r.get("a").mesh.state.unreachable).toEqual({});
	});
});

describe("sending", () => {
	it("sends a paste to every connected device", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const paste = text("hello everyone");

		const result = r.get("b").mesh.send(paste);
		await settle();

		expect(await result).toBe("sent");
		expect(r.get("a").received).toEqual([paste]);
		expect(r.get("c").received).toEqual([paste]);
		expect(r.get("b").received).toEqual([]);
	});

	it("sends files with progress on both ends", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const size = CHUNK_BYTES * 2 + 1;
		const file: FilePaste = {
			id: crypto.randomUUID(),
			paste_type: "file",
			text_content: "",
			file_name: "notes.pdf",
			file_type: "application/pdf",
			file_size: size,
			file_buffer: new Uint8Array(size).fill(7).buffer,
			live_paste: true,
		};
		const sent: number[] = [];

		const result = r.get("a").mesh.send(file, (bytes) => sent.push(bytes));
		await settle();

		expect(await result).toBe("sent");
		expect(sent.at(-1)).toBe(size);
		expect((r.get("b").received[0] as FilePaste).file_size).toBe(size);
		expect(r.get("b").progress.at(-1)).toMatchObject({ name: "notes.pdf", done: true });
	});

	it("says when no other device is connected", async () => {
		const r = room("a");
		r.announce();

		expect(await r.get("a").mesh.send(text("anyone?"))).toBe("no-peers");
	});

	it("says when a text is too big for one message", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		expect(await r.get("a").mesh.send(text("x".repeat(300_000)))).toBe("too-big");
	});
});

describe("who a paste is from", () => {
	it("tells which device sent each paste", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();

		const fromB = r.get("b").mesh.send(text("from b"));
		const fromC = r.get("c").mesh.send(file(10));
		await settle();
		await Promise.all([fromB, fromC]);

		expect(r.get("a").senders.sort()).toEqual(["b", "c"]);
		const fromIndex = r.get("a").received.findIndex((p) => p.paste_type === "text");
		expect(r.get("a").senders[fromIndex]).toBe("b");
	});

	it("tells which device a file is arriving from", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		const result = r.get("b").mesh.send(file(CHUNK_BYTES + 1));
		await settle();
		await result;

		expect(r.get("a").progress.length).toBeGreaterThan(0);
		expect(r.get("a").progress.every((p) => p.from === "b")).toBe(true);
	});
});

describe("sending to each device", () => {
	it("reports progress for each device separately", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const size = CHUNK_BYTES * 2 + 1;
		const events: Array<[string, number, string]> = [];

		const result = r.get("a").mesh.send(file(size), undefined, { onPeerProgress: (peer, bytes, state) => events.push([peer, bytes, state]) });
		await settle();

		expect(await result).toBe("sent");
		for (const peer of ["b", "c"]) {
			const mine = events.filter(([id]) => id === peer);
			expect(mine[0]).toEqual([peer, 0, "sending"]);
			expect(mine.at(-2)).toEqual([peer, size, "sent"]);
			expect(mine.at(-1)).toEqual([peer, size, "arrived"]);
			expect(mine.filter(([, , state]) => state === "sent")).toHaveLength(1);
		}
	});

	it("reports a text as sent in full, by its UTF-8 size", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const events: Array<[string, number, string]> = [];

		const result = r.get("a").mesh.send(text("héllo"), undefined, { onPeerProgress: (peer, bytes, state) => events.push([peer, bytes, state]) });
		await settle();
		await result;

		expect(events.slice(-2)).toEqual([
			["b", 6, "sent"],
			["b", 6, "arrived"],
		]);
	});

	it("says which device failed when its link drops part way", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const states = new Map<string, string>();

		const result = r.get("a").mesh.send(file(CHUNK_BYTES * 40), undefined, { onPeerProgress: (peer, _bytes, state) => states.set(peer, state) });
		// b's link drops while the file is on its way.
		r.get("a").connections[0]?.fail();
		await settle();

		// c got all of it, so the paste went: b's failure shows on b alone.
		expect(await result).toBe("sent");
		expect(states.get("b")).toBe("failed");
		expect(states.get("c")).toBe("arrived");
	});

	it("cancels a file it is sending, to one device or all, and both ends say so", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const states = new Map<string, [string, string | undefined]>();
		const paste = file(CHUNK_BYTES * 80);

		const sending = r.get("a").mesh.send(paste, undefined, { onPeerProgress: (peer, _b, state, reason) => states.set(peer, [state, reason]) });
		await vi.advanceTimersByTimeAsync(0);
		r.get("a").mesh.cancel(paste.id, "b");
		await settle();

		expect(states.get("b")).toEqual(["failed", "cancelled"]);
		expect(states.get("c")?.[0]).toBe("arrived");
		expect(r.get("b").received).toEqual([]);
		expect(r.get("b").progress.at(-1)).toMatchObject({ failed: true, reason: "cancelled" });
		expect(await sending).toBe("sent");
	});

	it("lets a receiver cancel a file on its way, which stops the sender", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const states: Array<[string, string | undefined]> = [];
		const paste = file(CHUNK_BYTES * 80);

		const sending = r.get("a").mesh.send(paste, undefined, { onPeerProgress: (_peer, _b, state, reason) => states.push([state, reason]) });
		await vi.advanceTimersByTimeAsync(0);
		r.get("b").mesh.cancel(paste.id);
		await settle();

		expect(states.at(-1)).toEqual(["refused", "cancelled"]);
		expect(await sending).toBe("failed");
		expect(r.get("b").received).toEqual([]);
	});

	it("stops every transfer when the page is put away, both ways, saying why", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const states: Array<[string, string | undefined]> = [];
		const paste = file(CHUNK_BYTES * 80);

		void r.get("a").mesh.send(paste, undefined, { onPeerProgress: (_p, _b, state, reason) => states.push([state, reason]) });
		await vi.advanceTimersByTimeAsync(0);
		r.get("b").mesh.suspend();
		await settle();

		expect(r.get("b").progress.at(-1)).toMatchObject({ failed: true, reason: "suspended" });

		const again = file(CHUNK_BYTES * 80);
		void r.get("a").mesh.send(again, undefined, { onPeerProgress: (_p, _b, state, reason) => states.push([state, reason]) });
		await vi.advanceTimersByTimeAsync(0);
		r.get("a").mesh.suspend();
		await settle();
		expect(states.at(-1)).toEqual(["failed", "suspended"]);
	});

	it("says failed only when no device got it", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		const result = r.get("a").mesh.send(file(CHUNK_BYTES * 40));
		r.get("a").connections[0]?.fail();
		await settle();

		expect(await result).toBe("failed");
	});

	it("says when a device refused a paste, and why", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		r.get("b").accept = false;
		const states: Array<[string, string, string | undefined]> = [];

		await r.get("a").mesh.send(text("not for you"), undefined, { onPeerProgress: (peer, _bytes, state, reason) => states.push([peer, state, reason]) });
		await settle();

		expect(states.at(-1)).toEqual(["b", "refused", "invalid"]);
	});

	it("never reports a paste as sent after the device answered", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		const states: string[] = [];

		await r.get("a").mesh.send(file(CHUNK_BYTES * 3), undefined, { onPeerProgress: (_peer, _bytes, state) => states.push(state) });
		await settle();

		expect(states.slice(states.indexOf("arrived"))).toEqual(["arrived"]);
	});

	it("reports devices in the room that it couldn't reach, instead of skipping them quietly", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();
		// c is in the room but has no link yet.
		r.get("a").mesh.update("a", [
			{ id: "b", name: "b" },
			{ id: "c", name: "c" },
		]);
		const states = new Map<string, [string, string | undefined]>();

		await r.get("a").mesh.send(text("hi"), undefined, { onPeerProgress: (peer, _bytes, state, reason) => states.set(peer, [state, reason]) });

		expect(states.get("c")).toEqual(["failed", "not-connected"]);
	});

	it("keeps the averaged progress across devices", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const size = CHUNK_BYTES * 2;
		const sent: number[] = [];

		const result = r.get("a").mesh.send(file(size), (bytes) => sent.push(bytes), { onPeerProgress: () => {} });
		await settle();
		await result;

		expect(sent.at(-1)).toBe(size);
	});

	it("sends to one device only when asked", async () => {
		const r = room("a", "b", "c");
		r.announce();
		await settle();
		const paste = text("just for c");
		const peers: string[] = [];

		const result = r.get("a").mesh.send(paste, undefined, { to: "c", onPeerProgress: (peer) => peers.push(peer) });
		await settle();

		expect(await result).toBe("sent");
		expect(r.get("c").received).toEqual([paste]);
		expect(r.get("b").received).toEqual([]);
		expect(new Set(peers)).toEqual(new Set(["c"]));
	});

	it("says no-peers when the one device asked for isn't connected", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		expect(await r.get("a").mesh.send(text("hi"), undefined, { to: "zz" })).toBe("no-peers");
	});
});

describe("relayed connections", () => {
	it("knows a connection is direct", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		expect(r.get("a").mesh.state.relayed).toEqual([]);
		expect(r.get("b").mesh.state.relayed).toEqual([]);
	});

	it("knows when a connection goes through a relay (TURN)", async () => {
		const r = room("a", "b");
		FakePeerConnection.relayNext = true;
		r.announce();
		await settle();

		expect(r.get("a").mesh.state.relayed).toEqual(["b"]);
		expect(r.get("b").mesh.state.relayed).toEqual(["a"]);
	});

	it("checks again when the connection changes path", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").connections[0]?.switchPath(true);
		await settle();
		expect(r.get("a").mesh.state.relayed).toEqual(["b"]);

		r.get("a").connections[0]?.switchPath(false);
		await settle();
		expect(r.get("a").mesh.state.relayed).toEqual([]);
	});

	it("forgets a relayed device that leaves", async () => {
		const r = room("a", "b");
		FakePeerConnection.relayNext = true;
		r.announce();
		await settle();

		r.get("a").mesh.update("a", []);
		r.get("b").mesh.close();
		await settle();

		expect(r.get("a").mesh.state.relayed).toEqual([]);
	});
});

describe("signals from other devices", () => {
	it("ignores signals from devices that aren't in the room", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").mesh.handleSignal("stranger", { description: { type: "offer", sdp: "x" } });
		await settle();

		expect(r.get("a").connections).toHaveLength(1);
	});

	it("only accepts well-formed offers, answers and candidates", () => {
		expect(parseSignal({ description: { type: "offer", sdp: "v=0" } })).toEqual({ description: { type: "offer", sdp: "v=0" } });
		expect(parseSignal({ candidate: { candidate: "c", sdpMid: "0", sdpMLineIndex: 0, extra: 1 } })).toEqual({
			candidate: { candidate: "c", sdpMid: "0", sdpMLineIndex: 0 },
		});
		for (const bad of [{}, { description: { type: "rollback", sdp: "" } }, { description: { type: "offer" } }, { candidate: { candidate: 5 } }]) {
			expect(parseSignal(bad)).toBeNull();
		}
	});
});
