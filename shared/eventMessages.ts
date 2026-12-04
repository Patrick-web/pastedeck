import { isSecret } from "./eventIds";

/**
 * Messages between the browser and an EventRoom Durable Object (event mode,
 * docs/code-review.md §7), as JSON over a WebSocket. Both sides check
 * everything they receive.
 */

/** No message may be bigger than this, in characters. */
export const MAX_EVENT_MESSAGE_BYTES = 128 * 1024;

export type EventState = "live" | "ended" | "expired";

/** Browser → event. */
export type EventClientMessage = { type: "join"; hostToken?: string };

export type EventError =
	| "bad-message"
	| "too-big"
	| "rate-limited"
	| "not-joined"
	| "already-joined"
	| "unknown-event"
	| "not-host"
	| "event-full";

/** Event → browser. */
export type EventServerMessage =
	| { type: "welcome"; host: boolean; state: EventState; expiresAt: number; attendees: number }
	| { type: "count"; attendees: number }
	| { type: "error"; error: EventError };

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
];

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
	return { ok: false, error: "bad-message" };
}

export function parseEventServerMessage(raw: string): EventServerMessage | null {
	const value = parseObject(raw);
	if (!value) return null;
	switch (value.type) {
		case "welcome": {
			const { host, state, expiresAt, attendees } = value;
			if (typeof host !== "boolean" || !STATES.includes(state as EventState)) return null;
			if (!isCount(expiresAt) || !isCount(attendees)) return null;
			return { type: "welcome", host, state: state as EventState, expiresAt, attendees };
		}
		case "count":
			return isCount(value.attendees) ? { type: "count", attendees: value.attendees } : null;
		case "error":
			return ERRORS.includes(value.error as EventError) ? { type: "error", error: value.error as EventError } : null;
		default:
			return null;
	}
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
