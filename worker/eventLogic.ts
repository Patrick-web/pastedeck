import { hashToken } from "../shared/eventIds";
import { type EndReason, type EventFiles, type EventItem, type EventServerMessage, type EventState, parseEventClientMessage, type StorageUse } from "../shared/eventMessages";
import { encryptedSize } from "../shared/eventFiles";
import { parseLiveFrame } from "../shared/liveFrames";

export type { EventItem };

/** How long the small "this event has expired" record is kept after everything else is deleted. */
export const EXPIRED_RECORD_MS = 30 * 24 * 3600_000;

/** Most post data per history message, in characters, so a late joiner gets it in pieces. */
export const MAX_HISTORY_CHUNK = 256 * 1024;
import { planLimits, type PlanName } from "../shared/plans";
import { MAX_STRIKES, newRateState, type RateLimits, type RateState, spend } from "./rateLimit";

/** Live file frames per connection: up to 64 at once, then 64 a second (about 4 MB/s). */
export const LIVE_RATE: RateLimits = { burst: 64, perSecond: 64 };

/**
 * The rules of an event room (event mode, docs/code-review.md §7), kept free
 * of Cloudflare APIs so they can be tested directly. worker/event.ts adapts
 * them to a Durable Object.
 */

/** What the event stores about itself. */
export interface EventMeta {
	/** SHA-256 of the host token; the token itself is only in the host's link. */
	hostHash: string;
	plan: PlanName;
	createdAt: number;
	endedAt: number | null;
	expiresAt: number;
	state: EventState;
	/** Deleted by an admin (abuse). Its id stays taken for good. */
	takenDown?: true;
	/** Set when it expires: why it ended. */
	endReason?: EndReason;
	/** From the host's browser: opens only with the event's key, so attendees can check their link. */
	keyCheck?: string;
}

export interface EventStore {
	getMeta(): EventMeta | undefined;
	putMeta(meta: EventMeta): void;
	/** Every post, oldest first. */
	getItems(): EventItem[];
	addItem(item: EventItem): void;
	/** Run expiry (or the final clean-up) at this time: the Durable Object alarm. */
	setAlarm(at: number): void;
	/** Delete every post and file, here and in R2. Keeps the meta. */
	clearContent(): Promise<void>;
	/** "stored" when the event has R2 for files; "live" when files only go to who is connected. */
	files: EventFiles;
	/** The event's budget for live file frames, shared by all its connections. */
	getLiveRate(): RateState | undefined;
	setLiveRate(rate: RateState): void;
	/** Count live file bytes relayed by this event; returns the new total. */
	addLiveBytes(bytes: number): number;
	/** Encrypted bytes reserved by the event's stored files. */
	getStoredBytes(): number;
}

/** What the event remembers about one connection (stored on the WebSocket). */
export interface EventConnectionState {
	joined: boolean;
	host: boolean;
	rate: RateState;
}

export interface EventConnection {
	state: EventConnectionState;
	send(message: EventServerMessage): void;
	sendBinary(frame: Uint8Array): void;
	close(code: number, reason: string): void;
}

export function newEvent(hostHash: string, now: number, plan: PlanName = "free"): EventMeta {
	return {
		hostHash,
		plan,
		createdAt: now,
		endedAt: null,
		expiresAt: now + planLimits(plan).maxEventLifetime,
		state: "live",
	};
}

/**
 * Whether a new event may take this id. A named event's id comes from its name,
 * so the name is free again once the old event has expired (its content is
 * deleted then; only the small "expired" record is left), unless an admin
 * took it down.
 */
export function idFree(meta: EventMeta | undefined): boolean {
	return !meta || (meta.state === "expired" && !meta.takenDown);
}

/**
 * An admin's takedown: marked first (before anything waits, so no create can
 * slip in and reuse the id), then deleted like an expiry.
 */
export async function takeDownEvent(everyone: EventConnection[], store: EventStore, now: number): Promise<void> {
	const meta = store.getMeta();
	if (!meta) return;
	store.putMeta({ ...meta, takenDown: true });
	await expireEvent(everyone, store, now, "taken-down");
}

export function newEventConnectionState(now: number): EventConnectionState {
	return { joined: false, host: false, rate: newRateState(now) };
}

/** Handle a raw message from `sender`. `everyone` includes the sender. */
export async function onEventMessage(
	sender: EventConnection,
	raw: string,
	everyone: EventConnection[],
	store: EventStore,
	now: number,
): Promise<void> {
	const spent = spend(sender.state.rate, now);
	sender.state = { ...sender.state, rate: spent.state };
	if (!spent.allowed) {
		sender.send({ type: "error", error: "rate-limited" });
		if (spent.state.strikes > MAX_STRIKES) sender.close(1008, "too many messages");
		return;
	}

	const parsed = parseEventClientMessage(raw);
	if (!parsed.ok) {
		sender.send({ type: "error", error: parsed.error });
		if (parsed.error === "too-big") sender.close(1009, "message too big");
		return;
	}

	const meta = store.getMeta();
	if (!meta) {
		sender.send({ type: "error", error: "unknown-event" });
		sender.close(4404, "unknown event");
		return;
	}

	const message = parsed.message;
	const expired = meta.state === "expired" || now >= meta.expiresAt;
	if (message.type === "join") {
		if (sender.state.joined) {
			sender.send({ type: "error", error: "already-joined" });
			return;
		}
		if (expired) {
			// Past expiresAt before the alarm ran means its time ran out.
			const reason = meta.endReason ?? "timed-out";
			sender.send({ type: "welcome", host: false, state: "expired", expiresAt: meta.expiresAt, attendees: 0, plan: meta.plan, files: store.files, reason });
			sender.close(4410, "event expired");
			return;
		}
		const host = message.hostToken !== undefined;
		if (host && (await hashToken(message.hostToken as string)) !== meta.hostHash) {
			sender.send({ type: "error", error: "not-host" });
			sender.close(4403, "wrong host link");
			return;
		}
		if (!host && attendeeCount(everyone) >= planLimits(meta.plan).maxAttendees) {
			sender.send({ type: "error", error: "event-full" });
			sender.close(4429, "event full");
			return;
		}
		sender.state = { ...sender.state, joined: true, host };
		const attendees = attendeeCount(everyone);
		sender.send({
			type: "welcome",
			host,
			state: meta.state,
			expiresAt: meta.expiresAt,
			attendees,
			plan: meta.plan,
			files: store.files,
			...(host ? { storage: storageUse(store, meta) } : {}),
			...(meta.keyCheck !== undefined ? { keyCheck: meta.keyCheck } : {}),
		});
		for (const items of historyChunks(store.getItems())) sender.send({ type: "items", items });
		if (!host) broadcast(everyone, sender, { type: "count", attendees });
		return;
	}

	if (!sender.state.joined) {
		sender.send({ type: "error", error: "not-joined" });
		return;
	}
	if (!sender.state.host) {
		sender.send({ type: "error", error: "not-host" });
		return;
	}

	if (message.type === "delete") {
		await expireEvent(everyone, store, now, "deleted");
		return;
	}
	if (meta.state !== "live" || expired) {
		sender.send({ type: "error", error: "event-ended", ...(message.type === "post" ? { id: message.item.id } : {}) });
		return;
	}
	if (message.type === "end") {
		const { retentionAfterEnd, maxEventLifetime } = planLimits(meta.plan);
		// The retention period, but never past the event's longest lifetime.
		const expiresAt = Math.min(now + retentionAfterEnd, meta.createdAt + maxEventLifetime);
		const ended: EventMeta = { ...meta, state: "ended", endedAt: now, expiresAt };
		store.putMeta(ended);
		store.setAlarm(ended.expiresAt);
		for (const conn of everyone) {
			if (conn.state.joined) conn.send({ type: "state", state: "ended", expiresAt: ended.expiresAt });
		}
		return;
	}
	if (message.type === "post") {
		const items = store.getItems();
		const id = message.item.id;
		if (items.some((item) => item.id === id)) {
			sender.send({ type: "error", error: "bad-message", id });
			return;
		}
		if (items.length >= planLimits(meta.plan).maxPosts) {
			sender.send({ type: "error", error: "too-many-posts", id });
			return;
		}
		const item: EventItem = { ...message.item, at: now };
		store.addItem(item);
		for (const conn of everyone) if (conn.state.joined) conn.send({ type: "item", item });
	}
}

/** Split the history into messages of at most MAX_HISTORY_CHUNK characters of data. */
function historyChunks(items: EventItem[]): EventItem[][] {
	const chunks: EventItem[][] = [];
	let current: EventItem[] = [];
	let size = 0;
	for (const item of items) {
		if (current.length && size + item.data.length > MAX_HISTORY_CHUNK) {
			chunks.push(current);
			current = [];
			size = 0;
		}
		current.push(item);
		size += item.data.length;
	}
	if (current.length) chunks.push(current);
	return chunks;
}

/**
 * Delete everything the event holds and close every connection. Runs when
 * the alarm fires at expiresAt, or when the host deletes the event. A small
 * "expired" record stays for EXPIRED_RECORD_MS so the link can say so.
 */
export async function expireEvent(everyone: EventConnection[], store: EventStore, now: number, reason: EndReason): Promise<void> {
	const meta = store.getMeta();
	if (!meta) return;
	// Expired first: the clean-up waits on R2, and other requests can run meanwhile.
	const expired: EventMeta = { ...meta, state: "expired", expiresAt: Math.min(meta.expiresAt, now), endReason: reason };
	store.putMeta(expired);
	store.setAlarm(now + EXPIRED_RECORD_MS);
	await store.clearContent();
	for (const conn of everyone) {
		if (conn.state.joined) conn.send({ type: "state", state: "expired", expiresAt: expired.expiresAt, reason });
		conn.close(4410, "event expired");
	}
}

/**
 * A binary frame from `sender`: a piece of a live file (shared/liveFrames.ts).
 * Only the host may send them, only while the event is live and has no file
 * storage. The event passes each frame on to everyone connected and keeps nothing.
 */
export function onEventFrame(sender: EventConnection, data: ArrayBuffer, everyone: EventConnection[], store: EventStore, now: number): void {
	if (!sender.state.joined || !sender.state.host) {
		// Not the host: charge the sender's own message budget, never the event's live budget.
		const spent = spend(sender.state.rate, now);
		sender.state = { ...sender.state, rate: spent.state };
		if (!spent.allowed) {
			sender.send({ type: "error", error: "rate-limited" });
			if (spent.state.strikes > MAX_STRIKES) sender.close(1008, "too many messages");
			return;
		}
		return sender.send({ type: "error", error: sender.state.joined ? "not-host" : "not-joined" });
	}
	// One budget per event, so a second host connection doesn't double it.
	const { allowed, state: liveRate } = spend(store.getLiveRate() ?? newRateState(now, LIVE_RATE), now, LIVE_RATE);
	store.setLiveRate(liveRate);
	if (!allowed) {
		sender.send({ type: "error", error: "rate-limited" });
		if (liveRate.strikes > MAX_STRIKES) sender.close(1008, "too many frames");
		return;
	}
	if (store.files !== "live" || !parseLiveFrame(data)) return sender.send({ type: "error", error: "bad-message" });
	const meta = store.getMeta();
	if (!meta || meta.state !== "live" || now >= meta.expiresAt) return sender.send({ type: "error", error: "event-ended" });
	// Counted for the whole event (and kept in its storage), so reconnecting doesn't reset it.
	if (store.addLiveBytes(0) + data.byteLength > planLimits(meta.plan).maxEventStorage) {
		return sender.send({ type: "error", error: "too-big" });
	}
	const before = store.addLiveBytes(0);
	const after = store.addLiveBytes(data.byteLength);
	// The host's meter moves each MiB, not on every frame.
	if (Math.floor(after / STORAGE_STEP) !== Math.floor(before / STORAGE_STEP)) tellHostStorage(everyone, store);
	const frame = new Uint8Array(data);
	for (const conn of everyone) if (conn !== sender && conn.state.joined) conn.sendBinary(frame);
}

const STORAGE_STEP = 1024 * 1024;

/**
 * How much of the event's file storage is used, as its limit is checked:
 * encrypted sizes of stored files, or the bytes relayed live.
 */
function storageUse(store: EventStore, meta: EventMeta): StorageUse {
	const { maxEventStorage } = planLimits(meta.plan);
	return store.files === "live"
		? { used: store.addLiveBytes(0), limit: maxEventStorage }
		: { used: store.getStoredBytes(), limit: encryptedSize(maxEventStorage) };
}

/** Tell the host's connections how much storage is used (after a file takes space). */
export function tellHostStorage(everyone: EventConnection[], store: EventStore): void {
	const meta = store.getMeta();
	if (!meta) return;
	const use = storageUse(store, meta);
	for (const conn of everyone) if (conn.state.joined && conn.state.host) conn.send({ type: "storage", ...use });
}

/** A connection closed. `others` excludes it. */
export function onEventClose(left: EventConnection, others: EventConnection[]): void {
	if (left.state.joined && !left.state.host) {
		broadcast(others, left, { type: "count", attendees: attendeeCount(others) });
	}
}

function attendeeCount(connections: EventConnection[]): number {
	return connections.filter((conn) => conn.state.joined && !conn.state.host).length;
}

function broadcast(connections: EventConnection[], except: EventConnection, message: EventServerMessage) {
	for (const conn of connections) if (conn !== except && conn.state.joined) conn.send(message);
}
