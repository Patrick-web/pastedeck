import { hashToken } from "../shared/eventIds";
import { type EventServerMessage, type EventState, parseEventClientMessage } from "../shared/eventMessages";
import { planLimits, type PlanName } from "./plans";
import { MAX_STRIKES, newRateState, type RateState, spend } from "./rateLimit";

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
}

export interface EventStore {
	getMeta(): EventMeta | undefined;
	putMeta(meta: EventMeta): void;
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
	if (message.type === "join") {
		if (sender.state.joined) {
			sender.send({ type: "error", error: "already-joined" });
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
		sender.send({ type: "welcome", host, state: meta.state, expiresAt: meta.expiresAt, attendees });
		if (!host) broadcast(everyone, sender, { type: "count", attendees });
	}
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
