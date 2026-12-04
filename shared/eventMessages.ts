import { isSecret } from "./eventIds";

/**
 * Messages between the browser and an EventRoom Durable Object (event mode,
 * docs/code-review.md §7), as JSON over a WebSocket. Both sides check
 * everything they receive.
 */

/** No message may be bigger than this, in characters. */
export const MAX_EVENT_MESSAGE_BYTES = 128 * 1024;

/** Largest encrypted post, in base64url characters. */
export const MAX_ITEM_DATA = 64 * 1024;

export type EventFiles = "stored" | "live";

export type EventState = "live" | "ended" | "expired";

/** Why an expired event ended: the host deleted it, its time ran out, or an admin took it down. */
export type EndReason = "deleted" | "timed-out" | "taken-down";
const END_REASONS: readonly EndReason[] = ["deleted", "timed-out", "taken-down"];

/** A post as the event stores it: encrypted in the host's browser, so the server can't read `data`. */
export interface EventItem {
	/** A UUID the host's browser made. */
	id: string;
	/** base64url of IV + AES-GCM ciphertext (src/events/crypto.ts). */
	data: string;
	/** When the event received it, in ms. */
	at: number;
}

/** Browser → event. */
export type EventClientMessage =
	| { type: "join"; hostToken?: string }
	| { type: "post"; item: { id: string; data: string } }
	/** Host: stop posting; everything is deleted after the plan's retention. */
	| { type: "end" }
	/** Host: delete everything now. */
	| { type: "delete" };

/** How much of an event's file storage is used: what its limit is checked against. */
export interface StorageUse {
	used: number;
	limit: number;
}

export type EventError =
	| "bad-message"
	| "too-big"
	| "rate-limited"
	| "not-joined"
	| "already-joined"
	| "unknown-event"
	| "not-host"
	| "event-full"
	| "too-many-posts"
	| "event-ended";

/** Event → browser. */
export type EventServerMessage =
	| { type: "welcome"; host: boolean; state: EventState; expiresAt: number; attendees: number; /** The event's plan (shared/plans.ts); limits come from it. */ plan?: string; /** "live": no file storage, files go only to who is connected (shared/liveFrames.ts). */ files?: EventFiles; /** Expired events: why. */ reason?: EndReason; /** To the host only. */ storage?: StorageUse; /** Opens only with the event's key (src/events/crypto.ts). */ keyCheck?: string }
	| { type: "count"; attendees: number }
	/** To the host only: bytes the event's files use, of its plan's limit (both as the event counts them). */
	| ({ type: "storage" } & StorageUse)
	/** The event ended or expired. */
	| { type: "state"; state: EventState; expiresAt: number; /** When expired: why. */ reason?: EndReason }
	/** One new post. */
	| { type: "item"; item: EventItem }
	/** Part of the history, sent after the welcome. */
	| { type: "items"; items: EventItem[] }
	/** `id`: the post the refusal is about, when it is about one. */
	| { type: "error"; error: EventError; id?: string };

const STATES: readonly EventState[] = ["live", "ended", "expired"];
const ERRORS: readonly EventError[] = [
	"bad-message",
	"too-big",
	"rate-limited",
	"not-joined",
	"already-joined",
	"unknown-event",
	"not-host",
	"event-full",
	"too-many-posts",
	"event-ended",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function parseEventClientMessage(
	raw: string,
): { ok: true; message: EventClientMessage } | { ok: false; error: "bad-message" | "too-big" } {
	if (raw.length > MAX_EVENT_MESSAGE_BYTES) return { ok: false, error: "too-big" };
	const value = parseObject(raw);
	if (!value) return { ok: false, error: "bad-message" };
	if (value.type === "join") {
		if (value.hostToken === undefined) return { ok: true, message: { type: "join" } };
		if (typeof value.hostToken === "string" && isSecret(value.hostToken)) {
			return { ok: true, message: { type: "join", hostToken: value.hostToken } };
		}
	}
	if (value.type === "end" || value.type === "delete") return { ok: true, message: { type: value.type } };
	if (value.type === "post" && isObject(value.item)) {
		const { id, data } = value.item;
		if (isItemId(id) && isItemData(data)) return { ok: true, message: { type: "post", item: { id, data } } };
	}
	return { ok: false, error: "bad-message" };
}

export function parseEventServerMessage(raw: string): EventServerMessage | null {
	const value = parseObject(raw);
	if (!value) return null;
	switch (value.type) {
		case "welcome": {
			const { host, state, expiresAt, attendees, plan, files, reason, storage, keyCheck } = value;
			if (keyCheck !== undefined && !isKeyCheck(keyCheck)) return null;
			const use = storage === undefined ? undefined : readStorage(storage);
			if (use === null) return null;
			if (files !== undefined && files !== "stored" && files !== "live") return null;
			if (reason !== undefined && !END_REASONS.includes(reason as EndReason)) return null;
			if (typeof host !== "boolean" || !STATES.includes(state as EventState)) return null;
			if (!isCount(expiresAt) || !isCount(attendees)) return null;
			if (plan !== undefined && (typeof plan !== "string" || plan.length > 32)) return null;
			return {
				type: "welcome",
				host,
				state: state as EventState,
				expiresAt,
				attendees,
				...(plan !== undefined ? { plan } : {}),
				...(files !== undefined ? { files } : {}),
				...(reason !== undefined ? { reason: reason as EndReason } : {}),
				...(use ? { storage: use } : {}),
				...(keyCheck !== undefined ? { keyCheck } : {}),
			};
		}
		case "storage": {
			const use = readStorage(value);
			return use ? { type: "storage", ...use } : null;
		}
		case "item": {
			const item = readItem(value.item);
			return item ? { type: "item", item } : null;
		}
		case "items": {
			if (!Array.isArray(value.items)) return null;
			const items = value.items.map(readItem);
			return items.every((item) => item !== null) ? { type: "items", items: items as EventItem[] } : null;
		}
		case "state":
			if (!STATES.includes(value.state as EventState) || !isCount(value.expiresAt)) return null;
			if (value.reason !== undefined && !END_REASONS.includes(value.reason as EndReason)) return null;
			return {
				type: "state",
				state: value.state as EventState,
				expiresAt: value.expiresAt,
				...(value.reason !== undefined ? { reason: value.reason as EndReason } : {}),
			};
		case "count":
			return isCount(value.attendees) ? { type: "count", attendees: value.attendees } : null;
		case "error": {
			if (!ERRORS.includes(value.error as EventError)) return null;
			const error = value.error as EventError;
			return isItemId(value.id) ? { type: "error", error, id: value.id } : { type: "error", error };
		}
		default:
			return null;
	}
}

function readItem(value: unknown): EventItem | null {
	if (!isObject(value)) return null;
	const { id, data, at } = value;
	return isItemId(id) && isItemData(data) && isCount(at) ? { id, data, at } : null;
}

function isItemId(value: unknown): value is string {
	return typeof value === "string" && UUID.test(value);
}

function isItemData(value: unknown): value is string {
	return typeof value === "string" && value.length <= MAX_ITEM_DATA && BASE64URL.test(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStorage(value: unknown): StorageUse | null {
	if (typeof value !== "object" || value === null) return null;
	const { used, limit } = value as Record<string, unknown>;
	return isCount(used) && isCount(limit) ? { used, limit } : null;
}

/** A key check (src/events/crypto.ts makeKeyCheck): base64url, short. */
export function isKeyCheck(value: unknown): value is string {
	return typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value);
}

function isCount(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseObject(raw: string): Record<string, unknown> | null {
	try {
		const value: unknown = JSON.parse(raw);
		return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}
