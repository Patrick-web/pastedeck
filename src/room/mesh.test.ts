import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerInfo } from "../../shared/signaling";
import type { FilePaste, Paste, TextPaste } from "../pastes/types";
import type { Progress } from "../transfer/receive";
import { CHUNK_BYTES } from "../transfer/protocol";
import { FakePeerConnection } from "../test/webrtc";
import { createPeerMesh, parseSignal, type PeerMesh } from "./mesh";

interface Device {
	id: string;
	mesh: PeerMesh;
	received: Paste[];
	progress: Progress[];
	connections: FakePeerConnection[];
}

/** Devices joined by a fake room that passes each signal to its target. */
function room(...ids: string[]) {
	const devices = new Map<string, Device>();
	for (const id of ids) {
		const device: Device = {
			id,
			received: [],
			progress: [],
			connections: [],
			mesh: createPeerMesh({
				maxBytes: 10 * 1024 * 1024,
				sendSignal: (to, data) => {
					// The room delivers asynchronously, like a real WebSocket.
					setTimeout(() => devices.get(to)?.mesh.handleSignal(id, structuredClone(data)), 0);
				},
				createConnection: () => {
					const pc = new FakePeerConnection();
					device.connections.push(pc);
					return pc;
				},
				onPaste: (paste) => device.received.push(paste),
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
	return { get, announce, devices };
}

const settle = () => vi.runAllTimersAsync();
const text = (content: string): TextPaste => ({ id: crypto.randomUUID(), paste_type: "text", text_content: content, live_paste: true });

beforeEach(() => {
	vi.useFakeTimers();
	FakePeerConnection.all.clear();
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

	it("forgets a device that leaves", async () => {
		const r = room("a", "b");
		r.announce();
		await settle();

		r.get("a").mesh.update("a", []);

		expect(r.get("a").mesh.state.connected).toEqual([]);
		expect(r.get("a").connections[0]?.connectionState).toBe("closed");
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
