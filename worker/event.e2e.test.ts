import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import { hashToken, newEventId, newSecret } from "../shared/eventIds";
import type { EventServerMessage } from "../shared/eventMessages";
import { CHUNK_BYTES } from "../shared/eventFiles";
import { importEventKey } from "../src/events/crypto";
import { downloadEventFile } from "../src/events/download";
import { uploadEventFile } from "../src/events/upload";
import { liveFrame } from "../shared/liveFrames";
import { phraseId } from "../shared/phrase";

// Runs the real Worker and EventRoom Durable Object in workerd and talks to
// it over HTTP and real WebSockets.

const ORIGIN = "http://localhost:5173";
const ADMIN_TOKEN = newSecret();

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: URL;

beforeAll(async () => {
	if (!existsSync("dist/index.html")) throw new Error("Run `bun run build` first: the Worker serves dist/.");
	worker = await unstable_startWorker({
		config: "wrangler.jsonc",
		// In-memory storage: test runs and the dev Worker don't share .wrangler/state.
		dev: { server: { port: 0 }, inspector: false, watch: false, persist: false },
		bindings: {
			ADMIN_TOKEN: { type: "plain_text", value: ADMIN_TOKEN },
			// These tests create many events from one address; the limit itself is tested in http.test.ts.
			EVENT_LIMITER: { type: "ratelimit", namespace_id: "1002", simple: { limit: 1000, period: 60 } },
			// File storage is optional (wrangler.jsonc leaves it out until R2 is enabled); these tests use local R2.
			EVENT_FILES: { type: "r2_bucket", bucket_name: "pastedeck-events" },
		},
	});
	base = await worker.url;
}, 60_000);

afterAll(async () => {
	await worker?.dispose();
});

/** Ask for a new event (a named one when eventId is given), without checking the answer. */
async function requestEvent(hostToken: string, eventId?: string, keyCheck?: string) {
	return fetch(new URL("/api/events", base), {
		method: "POST",
		headers: { Origin: ORIGIN, "Content-Type": "application/json" },
		body: JSON.stringify({ hostHash: await hashToken(hostToken), ...(eventId ? { eventId } : {}), ...(keyCheck ? { keyCheck } : {}) }),
	});
}

async function createEvent() {
	const hostToken = newSecret();
	const response = await requestEvent(hostToken);
	expect(response.status).toBe(201);
	const { eventId } = (await response.json()) as { eventId: string };
	return { eventId, hostToken };
}

/** Open the event's WebSocket ("n/<id>" for a named event), send a join, and collect what comes back. */
function join(route: string, hostToken?: string) {
	const url = new URL(`/ws/event/${route}`, base);
	url.protocol = url.protocol.replace("http", "ws");
	const ws = new WebSocket(url.href, { headers: { Origin: ORIGIN } } as unknown as string[]);
	const inbox: EventServerMessage[] = [];
	let closedWith: number | null = null;
	ws.addEventListener("message", (event) => inbox.push(JSON.parse(String(event.data)) as EventServerMessage));
	ws.addEventListener("close", (event) => (closedWith = event.code));
	ws.addEventListener("open", () => ws.send(JSON.stringify({ type: "join", ...(hostToken ? { hostToken } : {}) })));
	return {
		inbox,
		closedWith: () => closedWith,
		close: () => ws.close(),
		send: (message: unknown) => ws.send(JSON.stringify(message)),
		/** Wait until a message of this type arrives. */
		next: (type: EventServerMessage["type"], count = 1) =>
			new Promise<EventServerMessage>((resolve, reject) => {
				const started = Date.now();
				const check = () => {
					const found = inbox.filter((m) => m.type === type);
					if (found.length >= count) return resolve(found[count - 1] as EventServerMessage);
					if (Date.now() - started > 3000) return reject(new Error(`no ${type} message`));
					setTimeout(check, 20);
				};
				check();
			}),
	};
}

describe("event roles (real Worker)", () => {
	it("keeps the host's key check and gives it to everyone joining; storage use goes to the host only", async () => {
		const hostToken = newSecret();
		const response = await requestEvent(hostToken, undefined, "keyCheckValue_-1");
		const { eventId } = (await response.json()) as { eventId: string };

		const host = join(eventId, hostToken);
		expect(await host.next("welcome")).toMatchObject({ keyCheck: "keyCheckValue_-1", storage: { used: 0 } });
		const attendee = join(eventId);
		const welcome = await attendee.next("welcome");
		expect(welcome).toMatchObject({ keyCheck: "keyCheckValue_-1" });
		expect(welcome).not.toHaveProperty("storage");
		host.close();
		attendee.close();
	});

	it("gives the host link host rights and the attendee link none", async () => {
		const { eventId, hostToken } = await createEvent();

		const host = join(eventId, hostToken);
		expect(await host.next("welcome")).toMatchObject({ type: "welcome", host: true, state: "live", attendees: 0 });

		const attendee = join(eventId);
		expect(await attendee.next("welcome")).toMatchObject({ type: "welcome", host: false, attendees: 1 });
		expect(await host.next("count")).toEqual({ type: "count", attendees: 1 });

		attendee.close();
		expect(await host.next("count", 2)).toEqual({ type: "count", attendees: 0 });
		host.close();
	});

	it("refuses a wrong host token and an event that doesn't exist", async () => {
		const { eventId } = await createEvent();

		const impostor = join(eventId, newSecret());
		expect(await impostor.next("error")).toEqual({ type: "error", error: "not-host" });

		const nowhere = join(newEventId());
		expect(await nowhere.next("error")).toEqual({ type: "error", error: "unknown-event" });
	});

	it("keeps the host's posts and gives them to people who join later", async () => {
		const { eventId, hostToken } = await createEvent();
		const host = join(eventId, hostToken);
		await host.next("welcome");

		const posts = [1, 2, 3].map(() => ({ id: crypto.randomUUID(), data: "ZW5jcnlwdGVk" }));
		for (const item of posts) host.send({ type: "post", item });
		await host.next("item", 3);

		const late = join(eventId);
		const history = await late.next("items");
		expect(history.type === "items" && history.items.map((item) => item.id)).toEqual(posts.map((p) => p.id));
		host.close();
		late.close();
	});
});

describe("named events (real Worker)", () => {
	const newName = async () => phraseId("event", `e2e-${crypto.randomUUID().slice(0, 8)}`);
	const takeDown = (route: string) =>
		fetch(new URL(`/api/admin/events/${route}/delete`, base), { method: "POST", headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } });

	it("keeps a name for one live event, and frees it once its host deletes the event", async () => {
		const eventId = await newName();
		const firstToken = newSecret();
		const created = await requestEvent(firstToken, eventId);
		expect(created.status).toBe(201);
		expect(await created.json()).toEqual({ eventId });
		expect((await requestEvent(newSecret(), eventId)).status).toBe(409);

		const first = join(`n/${eventId}`, firstToken);
		await first.next("welcome");
		first.send({ type: "post", item: { id: crypto.randomUUID(), data: "b2xk" } });
		await first.next("item");
		first.send({ type: "delete" });
		await first.next("state");

		const secondToken = newSecret();
		expect((await requestEvent(secondToken, eventId)).status).toBe(201);
		const host = join(`n/${eventId}`, secondToken);
		expect(await host.next("welcome")).toMatchObject({ host: true, state: "live" });
		const attendee = join(`n/${eventId}`);
		await attendee.next("welcome");
		expect(attendee.inbox.some((m) => m.type === "items" && m.items.length > 0)).toBe(false);
		const oldHost = join(`n/${eventId}`, firstToken);
		expect(await oldHost.next("error")).toEqual({ type: "error", error: "not-host" });
		host.close();
		attendee.close();
	});

	it("gives one of two creates at once the name, and the other 409, even over a deleted event", async () => {
		const fresh = await newName();
		const both = await Promise.all([requestEvent(newSecret(), fresh), requestEvent(newSecret(), fresh)]);
		expect(both.map((r) => r.status).sort()).toEqual([201, 409]);

		const reused = await newName();
		const hostToken = newSecret();
		await requestEvent(hostToken, reused);
		const host = join(`n/${reused}`, hostToken);
		await host.next("welcome");
		host.send({ type: "delete" });
		await host.next("state");
		const again = await Promise.all([requestEvent(newSecret(), reused), requestEvent(newSecret(), reused)]);
		expect(again.map((r) => r.status).sort()).toEqual([201, 409]);
	});

	it("never frees a name an admin took down", async () => {
		const eventId = await newName();
		await requestEvent(newSecret(), eventId);

		expect((await takeDown(`n/${eventId}`)).status).toBe(200);

		expect((await requestEvent(newSecret(), eventId)).status).toBe(409);
	});

	it("keeps chosen ids away from random events, so nobody can take one over", async () => {
		const { eventId, hostToken } = await createEvent();
		const victim = join(eventId, hostToken);
		await victim.next("welcome");
		victim.send({ type: "post", item: { id: crypto.randomUUID(), data: "cmFuZG9t" } });
		await victim.next("item");

		// Same id, asked for as a name: a different event, which sees none of the random one's posts.
		const impostorToken = newSecret();
		expect((await requestEvent(impostorToken, eventId)).status).toBe(201);
		const impostor = join(`n/${eventId}`, impostorToken);
		expect(await impostor.next("welcome")).toMatchObject({ host: true });
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(impostor.inbox.some((m) => m.type === "items" && m.items.length > 0)).toBe(false);
		expect(await join(eventId, impostorToken).next("error")).toEqual({ type: "error", error: "not-host" });

		// A random event an admin took down stays down too.
		expect((await takeDown(eventId)).status).toBe(200);
		const late = join(eventId);
		expect(await late.next("welcome")).toMatchObject({ state: "expired" });
		victim.close();
		impostor.close();
	});
});

describe("event files (real Worker, local R2)", () => {
	const fetcher = (path: string, init?: RequestInit) =>
		fetch(new URL(path, base), { ...init, headers: { Origin: ORIGIN, ...(init?.headers ?? {}) } });

	async function sha256(data: Uint8Array) {
		return Buffer.from(await crypto.subtle.digest("SHA-256", new Uint8Array(data))).toString("hex");
	}

	it("uploads a 20 MB file encrypted in parts, and anyone with the link downloads the same bytes", async () => {
		const { eventId, hostToken } = await createEvent();
		const key = await importEventKey(newSecret());
		const data = crypto.getRandomValues(new Uint8Array(65_536));
		const big = new Uint8Array(20 * CHUNK_BYTES + 777);
		for (let i = 0; i < big.length; i += data.length) big.set(data.subarray(0, Math.min(data.length, big.length - i)), i);

		const sent: number[] = [];
		const file = await uploadEventFile({ eventId, hostToken, key, data: big, fetcher }, (bytes) => sent.push(bytes));
		expect(file).not.toBeNull();
		expect(sent.at(-1)).toBe(big.length);

		const raw = await fetcher(`/api/events/${eventId}/files/${file?.fileId}`);
		expect(raw.headers.get("Cache-Control")).toContain("no-store");
		expect(Buffer.from(new Uint8Array(await raw.arrayBuffer())).includes(Buffer.from(data.subarray(0, 64)))).toBe(false);

		const back = await downloadEventFile({ eventId, key, file: file!, fetcher });
		expect(back.ok && (await sha256(back.bytes))).toBe(await sha256(big));
	}, 60_000);

	it("refuses uploads without the host token and downloads of files that don't exist", async () => {
		const { eventId } = await createEvent();
		const key = await importEventKey(newSecret());

		expect(await uploadEventFile({ eventId, hostToken: newSecret(), key, data: new Uint8Array(10), fetcher })).toBeNull();
		expect((await fetcher(`/api/events/${eventId}/files/${crypto.randomUUID()}`)).status).toBe(404);
	});

	it("deletes the files and posts when the host deletes the event", async () => {
		const { eventId, hostToken } = await createEvent();
		const key = await importEventKey(newSecret());
		const file = await uploadEventFile({ eventId, hostToken, key, data: new Uint8Array(5000), fetcher });
		expect((await fetcher(`/api/events/${eventId}/files/${file?.fileId}`)).status).toBe(200);
		const host = join(eventId, hostToken);
		await host.next("welcome");
		host.send({ type: "post", item: { id: crypto.randomUUID(), data: "ZW5jcnlwdGVk" } });
		await host.next("item");

		host.send({ type: "delete" });
		expect(await host.next("state")).toMatchObject({ type: "state", state: "expired" });

		expect((await fetcher(`/api/events/${eventId}/files/${file?.fileId}`)).status).toBe(404);
		const late = join(eventId);
		expect(await late.next("welcome")).toMatchObject({ state: "expired" });
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(late.inbox.some((m) => m.type === "items")).toBe(false);
	});

	it("doesn't let anyone but the host complete (or wreck) an upload", async () => {
		const { eventId, hostToken } = await createEvent();
		const fileId = crypto.randomUUID();
		const as = (token: string) => ({ Authorization: `Bearer ${token}` });
		const base = `/api/events/${eventId}/files`;
		await fetcher(base, { method: "POST", headers: { ...as(hostToken), "Content-Type": "application/json" }, body: JSON.stringify({ fileId, size: 100 }) });
		expect((await fetcher(`${base}/${fileId}/parts/1`, { method: "PUT", headers: as(hostToken), body: new Uint8Array(100) })).status).toBe(200);

		expect((await fetcher(`${base}/${fileId}/complete`, { method: "POST", headers: as(newSecret()) })).status).toBe(403);
		expect((await fetcher(`${base}/${fileId}/complete`, { method: "POST", headers: as(hostToken) })).status).toBe(200);
		expect((await fetcher(`${base}/${fileId}`)).status).toBe(200);
	});

	it("never opens a WebSocket on an API path", async () => {
		const { eventId } = await createEvent();
		const url = new URL(`/api/events/${eventId}/files/${crypto.randomUUID()}/x`, base);
		url.protocol = "ws:";
		const ws = new WebSocket(url.href, { headers: { Origin: "https://evil.example" } } as unknown as string[]);
		const opened = await new Promise((resolve) => {
			ws.addEventListener("open", () => resolve(true));
			ws.addEventListener("error", () => resolve(false));
		});
		expect(opened).toBe(false);
	});

	it("lets an admin take an event down", async () => {
		const { eventId, hostToken } = await createEvent();
		const key = await importEventKey(newSecret());
		const file = await uploadEventFile({ eventId, hostToken, key, data: new Uint8Array(5000), fetcher });
		const takedown = (token: string) =>
			fetch(new URL(`/api/admin/events/${eventId}/delete`, base), { method: "POST", headers: { Authorization: `Bearer ${token}` } });

		expect((await takedown(newSecret())).status).toBe(403);
		expect((await takedown(ADMIN_TOKEN)).status).toBe(200);

		expect((await fetcher(`/api/events/${eventId}/files/${file?.fileId}`)).status).toBe(404);
		const late = join(eventId);
		expect(await late.next("welcome")).toMatchObject({ state: "expired" });
	});

	it("answers 404 when taking down an event that doesn't exist", async () => {
		const response = await fetch(new URL(`/api/admin/events/${newEventId()}/delete`, base), {
			method: "POST",
			headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
		});
		expect(response.status).toBe(404);
	});
});

describe("live files (real Worker without R2)", () => {
	let live: Awaited<ReturnType<typeof unstable_startWorker>>;
	let liveBase: URL;

	beforeAll(async () => {
		live = await unstable_startWorker({
			config: "wrangler.jsonc",
			dev: { server: { port: 0 }, inspector: false, watch: false, persist: false },
		});
		liveBase = await live.url;
	}, 60_000);
	afterAll(async () => {
		await live?.dispose();
	});

	function open(eventId: string, hostToken?: string) {
		const url = new URL(`/ws/event/${eventId}`, liveBase);
		url.protocol = "ws:";
		const ws = new WebSocket(url.href, { headers: { Origin: ORIGIN } } as unknown as string[]);
		ws.binaryType = "arraybuffer";
		const texts: EventServerMessage[] = [];
		const frames: Uint8Array[] = [];
		ws.addEventListener("message", (event) => {
			if (typeof event.data === "string") texts.push(JSON.parse(event.data) as EventServerMessage);
			else frames.push(new Uint8Array(event.data as ArrayBuffer));
		});
		const ready = new Promise<void>((resolve) => ws.addEventListener("open", () => resolve()));
		void ready.then(() => ws.send(JSON.stringify({ type: "join", ...(hostToken ? { hostToken } : {}) })));
		const until = async (check: () => boolean) => {
			for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 30));
			expect(check()).toBe(true);
		};
		return { ws, texts, frames, until };
	}

	it("says files are live, and passes the host's frames to attendees as they are", async () => {
		const hostToken = newSecret();
		const created = await fetch(new URL("/api/events", liveBase), {
			method: "POST",
			headers: { Origin: ORIGIN, "Content-Type": "application/json" },
			body: JSON.stringify({ hostHash: await hashToken(hostToken) }),
		});
		const { eventId } = (await created.json()) as { eventId: string };
		const host = open(eventId, hostToken);
		const attendee = open(eventId);
		await host.until(() => host.texts.some((m) => m.type === "welcome"));
		await attendee.until(() => attendee.texts.some((m) => m.type === "welcome"));
		expect(attendee.texts[0]).toMatchObject({ files: "live" });

		const frame = liveFrame(crypto.randomUUID(), 0, true, crypto.getRandomValues(new Uint8Array(5000)));
		host.ws.send(frame);

		await attendee.until(() => attendee.frames.length === 1);
		expect(attendee.frames[0]).toEqual(frame);
		expect(host.frames).toEqual([]);
		// No file storage: the upload routes aren't there.
		expect((await fetch(new URL(`/api/events/${eventId}/files/${crypto.randomUUID()}`, liveBase))).status).toBe(404);
		host.ws.close();
		attendee.ws.close();
	});
});
