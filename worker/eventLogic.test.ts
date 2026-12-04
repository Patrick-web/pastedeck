import { describe, expect, it } from "vitest";
import { hashToken, newSecret } from "../shared/eventIds";
import type { EventServerMessage } from "../shared/eventMessages";
import {
	type EventConnection,
	type EventItem,
	type EventMeta,
	EXPIRED_RECORD_MS,
	LIVE_RATE,
	expireEvent,
	MAX_HISTORY_CHUNK,
	idFree,
	newEvent,
	takeDownEvent,
	newEventConnectionState,
	onEventClose,
	onEventFrame,
	onEventMessage,
	tellHostStorage,
} from "./eventLogic";
import { encryptedSize } from "../shared/eventFiles";
import { liveFrame, MAX_LIVE_FRAME } from "../shared/liveFrames";
import type { RateState } from "./rateLimit";
import { planLimits } from "../shared/plans";

const HOST_TOKEN = newSecret();

function connection() {
	const conn = {
		state: newEventConnectionState(0),
		inbox: [] as EventServerMessage[],
		frames: [] as Uint8Array[],
		sendBinary(frame: Uint8Array) {
			conn.frames.push(frame);
		},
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
	const alarms: number[] = [];
	let cleared = 0;
	const store = {
		getMeta: () => meta,
		putMeta: (m: EventMeta) => void (meta = m),
		getItems: () => [...items],
		addItem: (item: EventItem) => void items.push(item),
		setAlarm: (at: number) => alarms.push(at),
		clearContent: async () => {
			cleared++;
			items.length = 0;
		},
		files: "stored" as "stored" | "live",
		liveRate: undefined as RateState | undefined,
		getLiveRate: () => store.liveRate,
		setLiveRate: (rate: RateState) => void (store.liveRate = rate),
		liveBytesSent: 0,
		addLiveBytes: (bytes: number) => (store.liveBytesSent += bytes),
		storedBytes: 0,
		getStoredBytes: () => store.storedBytes,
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
	return {
		store,
		everyone,
		join,
		send,
		items,
		alarms,
		cleared: () => cleared,
		meta: () => meta as EventMeta,
		clearMeta: () => void (meta = undefined),
	};
}

describe("newEvent", () => {
	it("starts live and expires after the plan's longest lifetime", () => {
		const meta = newEvent("hash", 1000);
		expect(meta).toMatchObject({ hostHash: "hash", plan: "free", state: "live", createdAt: 1000, endedAt: null });
		expect(meta.expiresAt).toBe(1000 + planLimits("free").maxEventLifetime);
	});
});

describe("idFree", () => {
	it("frees an event's id (a named event's name) only once nothing is left but the expired record", () => {
		const live = newEvent("hash", 1000);

		expect(idFree(undefined)).toBe(true);
		expect(idFree(live)).toBe(false);
		expect(idFree({ ...live, state: "ended", endedAt: 2000 })).toBe(false);
		expect(idFree({ ...live, state: "expired" })).toBe(true);
		// An admin's takedown is for good: the id (or name) is never free again.
		expect(idFree({ ...live, state: "expired", takenDown: true })).toBe(false);
	});
});

describe("takeDownEvent", () => {
	it("marks the event taken down before anything waits, then deletes it like an expiry", async () => {
		const { store, everyone, join, meta } = await setup();
		const attendee = await join();
		let duringClear: EventMeta | undefined;
		store.clearContent = async () => void (duringClear = store.getMeta());

		await takeDownEvent(everyone, store, 9000);

		expect(duringClear).toMatchObject({ state: "expired", takenDown: true });
		expect(meta()).toMatchObject({ state: "expired", takenDown: true });
		expect(idFree(meta())).toBe(false);
		expect(attendee.closed?.code).toBe(4410);
	});
});

describe("joining an event", () => {
	it("welcomes an attendee without host rights", async () => {
		const { join } = await setup();
		const attendee = await join();

		expect(attendee.inbox).toEqual([
			{ type: "welcome", host: false, state: "live", expiresAt: planLimits("free").maxEventLifetime, attendees: 1, plan: "free", files: "stored" },
		]);
	});

	it("gives everyone joining the key check the host made, so a wrong link shows at once", async () => {
		const { join, store, meta } = await setup();
		store.putMeta({ ...meta(), keyCheck: "check-value" });

		expect((await join()).inbox[0]).toMatchObject({ type: "welcome", keyCheck: "check-value" });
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
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "bad-message", id: message.item.id });
	});

	it("stops at the plan's post limit", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);
		const limit = planLimits("free").maxPosts;
		for (let i = 0; i < limit; i++) await send(host, post(), i * 1000);

		const last = post();
		await send(host, last, limit * 1000);

		expect(items).toHaveLength(limit);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "too-many-posts", id: last.item.id });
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

describe("ending and expiry", () => {
	const DAY = 24 * 3600_000;

	it("ends the event: no more posts, everything deleted 24 hours later, everyone told", async () => {
		const { join, send, alarms, meta } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();

		await send(host, { type: "end" }, 5000);

		expect(meta()).toMatchObject({ state: "ended", endedAt: 5000, expiresAt: 5000 + DAY });
		expect(alarms.at(-1)).toBe(5000 + DAY);
		expect(a.inbox.at(-1)).toEqual({ type: "state", state: "ended", expiresAt: 5000 + DAY });

		const late = crypto.randomUUID();
		await send(host, { type: "post", item: { id: late, data: "abc" } }, 6000);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "event-ended", id: late });
	});

	it("only lets the host end or delete", async () => {
		const { join, send, meta, cleared } = await setup();
		const a = await join();

		await send(a, { type: "end" });
		await send(a, { type: "delete" });

		expect(meta().state).toBe("live");
		expect(cleared()).toBe(0);
		expect(a.inbox.at(-1)).toEqual({ type: "error", error: "not-host" });
	});

	it("deletes everything now when the host asks, and closes every connection", async () => {
		const { join, send, meta, cleared, alarms, items } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();
		await send(host, { type: "post", item: { id: crypto.randomUUID(), data: "abc" } });

		await send(host, { type: "delete" }, 7000);

		expect(cleared()).toBe(1);
		expect(items).toEqual([]);
		expect(meta()).toMatchObject({ state: "expired", expiresAt: 7000, endReason: "deleted" });
		expect(alarms.at(-1)).toBe(7000 + EXPIRED_RECORD_MS);
		expect(a.inbox.at(-1)).toEqual({ type: "state", state: "expired", expiresAt: 7000, reason: "deleted" });
		expect(a.closed?.code).toBe(4410);
		expect(host.closed?.code).toBe(4410);
	});

	it("marks the event expired before deleting, so nothing new starts while R2 is being cleared", async () => {
		const { join, store, everyone, meta } = await setup();
		await join();
		let stateDuringCleanup = "";
		store.clearContent = async () => {
			stateDuringCleanup = meta().state;
		};

		await expireEvent(everyone, store, 9000, "timed-out");

		expect(stateDuringCleanup).toBe("expired");
	});

	it("expireEvent does the same when the alarm fires", async () => {
		const { join, store, everyone, meta, cleared } = await setup();
		const a = await join();

		await expireEvent(everyone, store, 9000, "timed-out");

		expect(cleared()).toBe(1);
		expect(meta()).toMatchObject({ state: "expired", endReason: "timed-out" });
		expect(a.inbox.at(-1)).toMatchObject({ type: "state", state: "expired", reason: "timed-out" });
		expect(a.closed?.code).toBe(4410);
	});

	it("tells anyone joining later why the event ended", async () => {
		const { join, store, everyone, meta } = await setup();
		await expireEvent(everyone, store, 9000, "taken-down");

		const late = await join();

		expect(late.inbox).toEqual([{ type: "welcome", host: false, state: "expired", expiresAt: meta().expiresAt, attendees: 0, plan: "free", files: "stored", reason: "taken-down" }]);
	});

	it("tells anyone joining after expiry that it has expired, with no history", async () => {
		const { join, send, meta } = await setup();
		const host = await join(HOST_TOKEN);
		await send(host, { type: "post", item: { id: crypto.randomUUID(), data: "abc" } });

		// Past expiresAt, even if the alarm hasn't run yet.
		const late = connection();
		const { everyone, store } = await setup();
		everyone.push(late);
		await onEventMessage(late, JSON.stringify({ type: "join" }), everyone, store, meta().expiresAt);

		// The alarm hasn't run, so nobody recorded a reason: it ran out of time.
		expect(late.inbox).toEqual([{ type: "welcome", host: false, state: "expired", expiresAt: meta().expiresAt, attendees: 0, plan: "free", files: "stored", reason: "timed-out" }]);
		expect(late.closed?.code).toBe(4410);
	});

	it("schedules the alarm when the event is created", () => {
		expect(newEvent("h", 0).expiresAt).toBe(planLimits("free").maxEventLifetime);
	});
});

describe("limits at their exact boundaries", () => {
	const { retentionAfterEnd, maxEventLifetime, maxAttendees } = planLimits("free");
	const post = () => ({ type: "post", item: { id: crypto.randomUUID(), data: "abc" } });

	it("tells everyone joining which plan the event is on", async () => {
		const { join } = await setup();
		expect((await join()).inbox[0]).toMatchObject({ type: "welcome", plan: "free" });
	});

	it("takes posts until the last millisecond of the event's lifetime", async () => {
		const { join, send, items } = await setup();
		const host = await join(HOST_TOKEN);

		await send(host, post(), maxEventLifetime - 1);
		expect(items).toHaveLength(1);
		const late = post();
		await send(host, late, maxEventLifetime);
		expect(items).toHaveLength(1);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "event-ended", id: late.item.id });
	});

	it("keeps an ended event open to attendees until exactly the retention period has passed", async () => {
		const { join, send, everyone, store } = await setup();
		const host = await join(HOST_TOKEN);
		await send(host, post(), 100);
		await send(host, { type: "end" }, 1000);

		const lateButInTime = connection();
		everyone.push(lateButInTime);
		await onEventMessage(lateButInTime, JSON.stringify({ type: "join" }), everyone, store, 1000 + retentionAfterEnd - 1);
		expect(lateButInTime.inbox[0]).toMatchObject({ type: "welcome", state: "ended" });
		expect(lateButInTime.inbox.some((m) => m.type === "items")).toBe(true);

		const tooLate = connection();
		everyone.push(tooLate);
		await onEventMessage(tooLate, JSON.stringify({ type: "join" }), everyone, store, 1000 + retentionAfterEnd);
		expect(tooLate.inbox).toEqual([{ type: "welcome", host: false, state: "expired", expiresAt: 1000 + retentionAfterEnd, attendees: 0, plan: "free", files: "stored", reason: "timed-out" }]);
	});

	it("can't push expiry past the lifetime by ending late", async () => {
		const { join, send, meta } = await setup();
		const host = await join(HOST_TOKEN);

		await send(host, { type: "end" }, maxEventLifetime - 1000);

		expect(meta().expiresAt).toBe(maxEventLifetime);
	});

	it("lets in exactly the plan's number of attendees", async () => {
		const { join } = await setup();
		for (let i = 1; i < maxAttendees; i++) await join();
		expect((await join()).inbox[0]).toMatchObject({ type: "welcome" });
		expect((await join()).inbox).toEqual([{ type: "error", error: "event-full" }]);
	});
});

describe("storage used, for the host's meter", () => {
	const limit = encryptedSize(planLimits("free").maxEventStorage);

	it("tells the host on joining, and nobody else", async () => {
		const { join, store } = await setup();
		store.storedBytes = 5000;
		const host = await join(HOST_TOKEN);
		const a = await join();

		expect(host.inbox[0]).toMatchObject({ type: "welcome", storage: { used: 5000, limit } });
		expect(a.inbox[0]).not.toHaveProperty("storage");
	});

	it("tells every host connection when a file takes space", async () => {
		const { join, store, everyone } = await setup();
		const host = await join(HOST_TOKEN);
		const a = await join();
		store.storedBytes = 9000;

		tellHostStorage(everyone, store);

		expect(host.inbox.at(-1)).toEqual({ type: "storage", used: 9000, limit });
		expect(a.inbox.some((m) => m.type === "storage")).toBe(false);
	});

	it("counts live file bytes against the plain limit when the event keeps no files", async () => {
		const { join, store, everyone } = await setup();
		store.files = "live";
		store.liveBytesSent = 300;
		const host = await join(HOST_TOKEN);
		expect(host.inbox[0]).toMatchObject({ storage: { used: 300, limit: planLimits("free").maxEventStorage } });

		const small = () => liveFrame(crypto.randomUUID(), 0, true, new Uint8Array(100)).slice().buffer;
		onEventFrame(host, small(), everyone, store, 0);
		expect(host.inbox.at(-1)).toMatchObject({ type: "welcome" });

		store.liveBytesSent = 1024 * 1024 - 10;
		onEventFrame(host, small(), everyone, store, 0);
		expect(host.inbox.at(-1)).toMatchObject({ type: "storage", used: store.liveBytesSent });
	});
});

describe("live files (no file storage)", () => {
	const frame = (index = 0, last = true, size = 100) => liveFrame(crypto.randomUUID(), index, last, new Uint8Array(size + 16));

	async function liveSetup() {
		const s = await setup();
		s.store.files = "live";
		const host = await s.join(HOST_TOKEN);
		const a = await s.join();
		const b = await s.join();
		const relay = (conn: TestConnection, data: Uint8Array, now = 0) =>
			onEventFrame(conn, data.slice().buffer, s.everyone, s.store, now);
		return { ...s, host, a, b, relay };
	}

	it("tells everyone joining that files are shared live only", async () => {
		const { a } = await liveSetup();
		expect(a.inbox[0]).toMatchObject({ type: "welcome", files: "live" });
	});

	it("passes the host's frames to everyone else connected, unchanged", async () => {
		const { host, a, b, relay, everyone } = await liveSetup();
		const notJoined = connection();
		everyone.push(notJoined);
		const data = frame();

		relay(host, data);

		expect(a.frames).toEqual([data]);
		expect(b.frames).toEqual([data]);
		expect(host.frames).toEqual([]);
		expect(notJoined.frames).toEqual([]);
	});

	it("takes frames only from the host, only while live, only well formed", async () => {
		const { host, a, b, relay, send } = await liveSetup();

		relay(a, frame());
		expect(a.inbox.at(-1)).toEqual({ type: "error", error: "not-host" });
		relay(host, new Uint8Array(MAX_LIVE_FRAME + 1));
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "bad-message" });
		await send(host, { type: "end" }, 10);
		relay(host, frame(), 20);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "event-ended" });
		expect(b.frames).toEqual([]);
	});

	it("doesn't let attendees use up the host's budget, and closes an attendee who keeps trying", async () => {
		const { host, a, b, relay } = await liveSetup();
		for (let i = 0; i < 200; i++) relay(a, frame(i, false), 0);

		relay(host, frame(), 0);

		expect(b.frames).toHaveLength(1);
		expect(host.closed).toBeNull();
		expect(a.closed?.code).toBe(1008);
	});

	it("refuses frames when the event stores files instead", async () => {
		const { host, a, relay, store } = await liveSetup();
		store.files = "stored";

		relay(host, frame());

		expect(a.frames).toEqual([]);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "bad-message" });
	});

	it("limits how fast the event takes frames, across all the host's connections", async () => {
		const { host, a, relay, join } = await liveSetup();
		const secondHost = await join(HOST_TOKEN);
		for (let i = 0; i < 500; i++) {
			relay(host, frame(i, false), 0);
			relay(secondHost, frame(i, false), 0);
		}

		// One budget for the whole event: a second host connection doesn't double it.
		expect(a.frames).toHaveLength(LIVE_RATE.burst);
		expect(host.inbox.some((m) => m.type === "error" && m.error === "rate-limited")).toBe(true);
	});

	it("limits how much the event relays in all, by the plan's event storage, even over new connections", async () => {
		const { host, a, relay, join } = await liveSetup();
		const big = frame(0, false, 64 * 1024);
		const fit = Math.floor(planLimits("free").maxEventStorage / big.length);
		for (let i = 0; i < fit; i++) relay(host, big, i * 1000);
		expect(a.frames).toHaveLength(fit);

		const reconnected = await join(HOST_TOKEN);
		relay(reconnected, big, fit * 1000);
		expect(reconnected.inbox.at(-1)).toEqual({ type: "error", error: "too-big" });
		relay(host, big, (fit + 1) * 1000);

		expect(a.frames).toHaveLength(fit);
		expect(host.inbox.at(-1)).toEqual({ type: "error", error: "too-big" });
	});
});
