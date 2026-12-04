import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import { hashToken, newEventId, newSecret } from "../shared/eventIds";
import type { EventServerMessage } from "../shared/eventMessages";

// Runs the real Worker and EventRoom Durable Object in workerd and talks to
// it over HTTP and real WebSockets.

const ORIGIN = "http://localhost:5173";

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;
let base: URL;

beforeAll(async () => {
	if (!existsSync("dist/index.html")) throw new Error("Run `bun run build` first: the Worker serves dist/.");
	worker = await unstable_startWorker({
		config: "wrangler.jsonc",
		dev: { server: { port: 0 }, inspector: false, watch: false },
	});
	base = await worker.url;
}, 60_000);

afterAll(async () => {
	await worker?.dispose();
});

async function createEvent() {
	const hostToken = newSecret();
	const response = await fetch(new URL("/api/events", base), {
		method: "POST",
		headers: { Origin: ORIGIN, "Content-Type": "application/json" },
		body: JSON.stringify({ hostHash: await hashToken(hostToken) }),
	});
	expect(response.status).toBe(201);
	const { eventId } = (await response.json()) as { eventId: string };
	return { eventId, hostToken };
}

/** Open the event's WebSocket, send a join, and collect what comes back. */
function join(eventId: string, hostToken?: string) {
	const url = new URL(`/ws/event/${eventId}`, base);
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
