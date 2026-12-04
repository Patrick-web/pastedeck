import { describe, expect, it } from "vitest";
import { hashToken, newSecret } from "../shared/eventIds";
import type { EventServerMessage } from "../shared/eventMessages";
import {
	type EventConnection,
	type EventItem,
	type EventMeta,
	MAX_HISTORY_CHUNK,
	newEvent,
	newEventConnectionState,
	onEventClose,
	onEventMessage,
} from "./eventLogic";
import { planLimits } from "./plans";

const HOST_TOKEN = newSecret();

function connection() {
	const conn = {
		state: newEventConnectionState(0),
		inbox: [] as EventServerMessage[],
		closed: null as null | { code: number; reason: string },
		send(message: EventServerMessage) {
			conn.inbox.push(message);
		},
		close(code: number, reason: string) {
			conn.closed = { code, reason };
		},
	};
	return conn satisfies EventConnection;
}
type TestConnection = ReturnType<typeof connection>;

async function setup() {
	let meta: EventMeta | undefined = newEvent(await hashToken(HOST_TOKEN), 0);
	const items: EventItem[] = [];
	const store = {
		getMeta: () => meta,
		putMeta: (m: EventMeta) => void (meta = m),
		getItems: () => [...items],
		addItem: (item: EventItem) => void items.push(item),
	};
	const everyone: TestConnection[] = [];
	const join = async (hostToken?: string) => {
		const conn = connection();
		everyone.push(conn);
		await onEventMessage(conn, JSON.stringify({ type: "join", ...(hostToken ? { hostToken } : {}) }), everyone, store, 0);
		return conn;
	};
	const send = (conn: TestConnection, message: unknown, now = 0) =>
		onEventMessage(conn, JSON.stringify(message), everyone, store, now);
	return { store, everyone, join, send, items, clearMeta: () => void (meta = undefined) };
}

describe("newEvent", () => {
	it("starts live and expires after the plan's longest lifetime", () => {
		const meta = newEvent("hash", 1000);
		expect(meta).toMatchObject({ hostHash: "hash", plan: "free", state: "live", createdAt: 1000, endedAt: null });
		expect(meta.expiresAt).toBe(1000 + planLimits("free").maxEventLifetime);
	});
});

describe("joining an event", () => {
	it("welcomes an attendee without host rights", async () => {
		const { join } = await setup();
		const attendee = await join();

		expect(attendee.inbox).toEqual([
			{ type: "welcome", host: false, state: "live", expiresAt: planLimits("free").maxEventLifetime, attendees: 1 },
		]);
	});

	it("gives host rights only for the right host token", async () => {
		const { join } = await setup();

		const host = await join(HOST_TOKEN);
		expect(host.inbox[0]).toMatchObject({ type: "welcome", host: true });
		expect(host.state.host).toBe(true);

		const impostor = await join(newSecret());
		expect(impostor.inbox).toEqual([{ type: "error", error: "not-host" }]);
		expect(impostor.closed?.code).toBe(4403);
		expect(impostor.state.joined).toBe(false);
	});

	it("counts attendees, not hosts, and tells everyone the new count", async () => {
		const { join } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();
		await join();

		expect(host.inbox.at(-1)).toEqual({ type: "count", attendees: 2 });
		expect(a.inbox.at(-1)).toEqual({ type: "count", attendees: 2 });
	});

	it("turns attendees away when the event is full, but always lets the host in", async () => {
		const { join } = await setup();
		for (let i = 0; i < planLimits("free").maxAttendees; i++) await join();

		const extra = await join();
		expect(extra.inbox).toEqual([{ type: "error", error: "event-full" }]);
		expect(extra.closed).not.toBeNull();

		const host = await join(HOST_TOKEN);
		expect(host.inbox[0]).toMatchObject({ type: "welcome", host: true });
	});

	it("refuses a second join and anything before joining", async () => {
		const { join, everyone, store } = await setup();
		const a = await join();
		await onEventMessage(a, JSON.stringify({ type: "join" }), everyone, store, 0);
		expect(a.inbox.at(-1)).toEqual({ type: "error", error: "already-joined" });

		const b = connection();
		everyone.push(b);
		await onEventMessage(b, "{bad", everyone, store, 0);
		expect(b.inbox).toEqual([{ type: "error", error: "bad-message" }]);
	});

	it("closes connections to an event that doesn't exist", async () => {
		const { join, clearMeta } = await setup();
		clearMeta();

		const a = await join();

		expect(a.inbox).toEqual([{ type: "error", error: "unknown-event" }]);
		expect(a.closed?.code).toBe(4404);
	});

	it("rate-limits each connection", async () => {
		const { join, everyone, store } = await setup();
		const a = await join();
		for (let i = 0; i < 100; i++) await onEventMessage(a, "{bad", everyone, store, 0);

		expect(a.inbox).toContainEqual({ type: "error", error: "rate-limited" });
		expect(a.closed?.code).toBe(1008);
	});
});

describe("leaving an event", () => {
	it("tells the others the new attendee count", async () => {
		const { join, everyone } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();

		onEventClose(a, everyone.filter((c) => c !== a));

		expect(host.inbox.at(-1)).toEqual({ type: "count", attendees: 0 });
	});
});

describe("posting", () => {
	const post = (data = "ZW5jcnlwdGVk") => ({ type: "post", item: { id: crypto.randomUUID(), data } });

	it("stores the host's post and sends it to everyone, the host included", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();
		const message = post();

		await send(host, message, 5000);

		const item = { ...message.item, at: 5000 };
		expect(items).toEqual([item]);
		expect(a.inbox.at(-1)).toEqual({ type: "item", item });
		expect(host.inbox.at(-1)).toEqual({ type: "item", item });
	});

	it("doesn't let attendees post", async () => {
		const { join, send, items } = await setup();
		const a = await join();

		await send(a, post());

		expect(a.inbox.at(-1)).toEqual({ type: "error", error: "not-host" });
		expect(items).toEqual([]);
	});

	it("refuses a post with an id it already has", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);
		const message = post();

		await send(host, message);
		await send(host, message);

		expect(items).toHaveLength(1);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "bad-message" });
	});

	it("stops at the plan's post limit", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);
		const limit = planLimits("free").maxPosts;
		for (let i = 0; i < limit; i++) await send(host, post(), i * 1000);

		await send(host, post(), limit * 1000);

		expect(items).toHaveLength(limit);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "too-many-posts" });
	});

	it("gives a late joiner everything posted so far, in order, in chunks", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);
		const big = "A".repeat(60_000);
		for (let i = 0; i < 10; i++) await send(host, post(big), i * 1000);

		const late = await join();

		const chunks = late.inbox.filter((m) => m.type === "items");
		expect(chunks.length).toBeGreaterThan(1);
		const received = chunks.flatMap((m) => (m.type === "items" ? m.items : []));
		expect(received).toEqual(items);
		for (const chunk of chunks) {
			const size = chunk.type === "items" ? chunk.items.reduce((n, item) => n + item.data.length, 0) : 0;
			expect(size).toBeLessThanOrEqual(MAX_HISTORY_CHUNK);
		}
		expect(late.inbox[0]).toMatchObject({ type: "welcome" });
	});
});
