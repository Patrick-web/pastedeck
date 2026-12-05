import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import type { ServerMessage } from "../shared/signaling";
import { CLOSE_NOT_ALLOWED, CLOSE_REPLACED } from "../shared/closeCodes";
import { newDeviceKey } from "../shared/deviceId";
import { phraseId } from "../shared/phrase";

// Runs the real Worker and Room Durable Object in workerd, the Cloudflare
// runtime, and talks to it over real WebSockets.

const ORIGIN = "http://localhost:5173";
const NAME_A = "abandon-ability-able-about";
const NAME_B = "gdg-ke-2027-speaker1";
/** Rooms are reached by the hash of their name; the server never sees the name. */
let ROOM_A: string;
let ROOM_B: string;

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: URL;

beforeAll(async () => {
	if (!existsSync("dist/index.html")) throw new Error("Run `bun run build` first: the Worker serves dist/.");
	[ROOM_A, ROOM_B] = await Promise.all([phraseId("room", NAME_A), phraseId("room", NAME_B)]);
	worker = await unstable_startWorker({
		config: "wrangler.jsonc",
		// In-memory storage: test runs and the dev Worker don't share .wrangler/state.
		dev: { server: { port: 0 }, inspector: false, watch: false, persist: false },
	});
	base = await worker.url;
}, 60_000);

afterAll(async () => {
	await worker?.dispose();
});

interface Client {
	inbox: ServerMessage[];
	send(message: unknown): void;
	next(type: ServerMessage["type"]): Promise<ServerMessage>;
	/** Resolves with the close code once the socket closes. */
	closed: Promise<number>;
	close(): void;
}

function connect(room: string, origin = ORIGIN): Promise<Client> {
	const url = new URL(room === "near" ? "/ws/near" : `/ws/${room}`, base);
	url.protocol = url.protocol.replace("http", "ws");
	// Node's WebSocket (undici) accepts extra headers, which browsers set themselves.
	const ws = new WebSocket(url.href, { headers: { Origin: origin } } as unknown as string[]);
	const inbox: ServerMessage[] = [];
	const waiting: Array<{ type: string; resolve: (m: ServerMessage) => void }> = [];

	ws.addEventListener("message", (event) => {
		const message = JSON.parse(String(event.data)) as ServerMessage;
		inbox.push(message);
		const i = waiting.findIndex((w) => w.type === message.type);
		if (i >= 0) waiting.splice(i, 1)[0]?.resolve(message);
	});

	const closed = new Promise<number>((resolve) => ws.addEventListener("close", (event) => resolve(event.code)));

	return new Promise((resolve, reject) => {
		ws.addEventListener("open", () =>
			resolve({
				inbox,
				closed,
				send: (message) => ws.send(JSON.stringify(message)),
				next: (type) =>
					new Promise((res, rej) => {
						const found = inbox.find((m) => m.type === type);
						if (found) return res(found);
						waiting.push({ type, resolve: res });
						setTimeout(() => rej(new Error(`no ${type} message`)), 3000);
					}),
				close: () => ws.close(),
			}),
		);
		ws.addEventListener("error", () => reject(new Error("connection refused")));
	});
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

/** Open a socket and resolve with the close code it ends with. */
function closeCodeFor(room: string, origin: string): Promise<number> {
	const url = new URL(`/ws/${room}`, base);
	url.protocol = url.protocol.replace("http", "ws");
	const ws = new WebSocket(url.href, { headers: { Origin: origin } } as unknown as string[]);
	return new Promise((resolve) => ws.addEventListener("close", (event) => resolve(event.code)));
}

describe("Room over real WebSockets", () => {
	it("knows rooms only by id, never by name", async () => {
		const byName = await fetch(new URL(`/ws/${NAME_A}`, base), { headers: { Origin: ORIGIN } });
		expect(byName.status).toBe(400);
	});

	it("refuses a page from another site with a close code the page can read", async () => {
		expect(await closeCodeFor(ROOM_A, "https://evil.example")).toBe(CLOSE_NOT_ALLOWED);
	});

	it("lets two devices in a room find each other and exchange signals", async () => {
		const phone = await connect(ROOM_A);
		phone.send({ type: "join", name: "Phone" });
		const welcome = await phone.next("welcome");
		expect(welcome).toMatchObject({ type: "welcome", peers: [] });

		const laptop = await connect(ROOM_A);
		laptop.send({ type: "join", name: "Laptop" });
		expect(await laptop.next("welcome")).toMatchObject({ peers: [{ name: "Phone" }] });
		expect(await phone.next("peer-joined")).toMatchObject({ peer: { name: "Laptop" } });

		const laptopWelcome = await laptop.next("welcome");
		const id = laptopWelcome.type === "welcome" ? laptopWelcome.id : "";
		phone.send({ type: "signal", to: id, data: { description: { type: "offer", sdp: "v=0" } } });
		expect(await laptop.next("signal")).toMatchObject({ data: { description: { type: "offer", sdp: "v=0" } } });

		laptop.close();
		expect(await phone.next("peer-left")).toMatchObject({ type: "peer-left" });
		phone.close();
	});

	it("keeps a device's id when it comes back, replacing its old connection", async () => {
		const room = await phraseId("room", "maple-river-tiger-cloud");
		const key = newDeviceKey();
		const other = await connect(room);
		other.send({ type: "join", name: "laptop" });
		await other.next("welcome");

		const first = await connect(room);
		first.send({ type: "join", name: "phone", device: key });
		const { id } = (await first.next("welcome")) as { id: string };
		expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);

		const second = await connect(room);
		second.send({ type: "join", name: "phone", device: key });

		expect(await second.next("welcome")).toMatchObject({ id, peers: [{ name: "laptop" }] });
		expect(await first.closed).toBe(CLOSE_REPLACED);
		await settle();
		expect(other.inbox.filter((m) => m.type === "peer-left")).toEqual([]);
		expect(other.inbox.filter((m) => m.type === "peer-joined")).toHaveLength(2);
		for (const client of [other, second]) client.close();
	});

	it("gives the same device a different id in another room", async () => {
		const key = newDeviceKey();
		const ids: string[] = [];
		for (const room of [ROOM_A, ROOM_B]) {
			const client = await connect(room);
			client.send({ type: "join", name: "phone", device: key });
			ids.push(((await client.next("welcome")) as { id: string }).id);
			client.close();
		}
		expect(ids[0]).not.toBe(ids[1]);
	});

	it("keeps rooms apart: a device in another room hears nothing", async () => {
		const a1 = await connect(ROOM_A);
		const a2 = await connect(ROOM_A);
		const stranger = await connect(ROOM_B);
		for (const [client, name] of [[a1, "a1"], [a2, "a2"], [stranger, "stranger"]] as const) {
			client.send({ type: "join", name });
		}
		await Promise.all([a1.next("welcome"), a2.next("welcome"), stranger.next("welcome")]);

		// A device can only reach peers in its own room, even if it knows their id.
		const a1Welcome = a1.inbox[0];
		const a1Id = a1Welcome?.type === "welcome" ? a1Welcome.id : "";
		stranger.send({ type: "signal", to: a1Id, data: { secret: true } });
		expect(await stranger.next("error")).toMatchObject({ error: "unknown-peer" });
		await settle();

		expect(a1.inbox.some((m) => m.type === "signal")).toBe(false);
		expect(stranger.inbox.map((m) => m.type)).toEqual(["welcome", "error"]);
		expect(stranger.inbox[0]).toMatchObject({ peers: [] });
		for (const c of [a1, a2, stranger]) c.close();
	});

});

describe("Nearby over real WebSockets", () => {
	it("puts devices on the same network together, with no relay credentials", async () => {
		const phone = await connect("near");
		phone.send({ type: "join", name: "Amber Fox", kind: "phone" });
		const welcomed = await phone.next("welcome");
		const laptop = await connect("near");
		laptop.send({ type: "join", name: "Quiet Owl", kind: "computer" });
		const laptopWelcome = await laptop.next("welcome");

		expect(welcomed.type === "welcome" && "iceServers" in welcomed).toBe(false);
		expect(laptopWelcome.type === "welcome" && laptopWelcome.peers.map((p) => p.name)).toEqual(["Amber Fox"]);
		expect(laptopWelcome.type === "welcome" && "iceServers" in laptopWelcome).toBe(false);
		const joined = await phone.next("peer-joined");
		expect(joined.type === "peer-joined" && joined.peer.name).toBe("Quiet Owl");
		phone.close();
		laptop.close();
		await settle();
	});

	it("keeps Nearby apart from rooms", async () => {
		const near = await connect("near");
		near.send({ type: "join", name: "Amber Fox" });
		await near.next("welcome");
		const room = await connect(ROOM_B);
		room.send({ type: "join", name: "Laptop" });
		const welcome = await room.next("welcome");
		expect(welcome.type === "welcome" && welcome.peers).toEqual([]);
		near.close();
		room.close();
		await settle();
	});
});
