import { reactive } from "vue";
import { type EventItem, type EventState, parseEventServerMessage } from "../../shared/eventMessages";
import type { RoomSocket } from "../room/connection";

export type EventStatus =
	| "connecting"
	| "connected"
	| "reconnecting"
	| "closed"
	/** These end the connection for good. */
	| "wrong-host-link"
	| "not-found"
	| "full"
	| "expired";

export interface EventConnectionState {
	status: EventStatus;
	/** True once the event accepted this device's host token. */
	host: boolean;
	event: EventState | null;
	/** When the event's posts and files are deleted, in ms since 1970. */
	expiresAt: number | null;
	attendees: number;
	/** The event's plan (shared/plans.ts), for its limits. */
	plan: string;
	/** Why the event last refused something this device sent; empty when all is well. */
	notice: string;
}

export interface EventConnection {
	readonly state: EventConnectionState;
	/** Post an encrypted item. Only works once connected as host; returns whether it was sent. */
	post(item: { id: string; data: string }): boolean;
	/** Host: end the event; everything is deleted after the retention period. */
	end(): boolean;
	/** Host: delete everything now. */
	deleteEvent(): boolean;
	close(): void;
}

export interface EventConnectionOptions {
	/** The event's WebSocket URL, ending in /ws/event/<id>. */
	url: string;
	/** Only on the host's devices. */
	hostToken?: string;
	/** Posts from the event: the history after joining, then each new one. Still encrypted. */
	onItems?: (items: EventItem[]) => void;
	openSocket?: (url: string) => RoomSocket;
}

/** Refusals worth explaining to the host. */
const NOTICES: Partial<Record<string, string>> = {
	"too-many-posts": "No more posts fit in this event.",
	"event-ended": "This event has ended, so nothing more can be posted.",
	"rate-limited": "Posting too fast. Wait a moment and try again.",
	"too-big": "That post was too big for the event.",
};

const RETRY_DELAYS = [1000, 2000, 5000, 10_000];
const FINAL: Partial<Record<string, EventStatus>> = {
	"not-host": "wrong-host-link",
	"unknown-event": "not-found",
	"event-full": "full",
};

/**
 * Connect to an event and stay connected: join (as host if this device has
 * the host token), keep the event's state and attendee count, and reconnect
 * with a growing delay if the connection drops.
 */
export function createEventConnection({
	url,
	hostToken,
	onItems = () => {},
	openSocket = (u) => new WebSocket(u),
}: EventConnectionOptions): EventConnection {
	const state = reactive<EventConnectionState>({
		status: "connecting",
		host: false,
		event: null,
		expiresAt: null,
		attendees: 0,
		plan: "free",
		notice: "",
	});
	let socket: RoomSocket;
	let attempt = 0;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	const stopped = () => state.status === "closed" || state.status === "expired" || Object.values(FINAL).includes(state.status);

	function connect() {
		const current = openSocket(url);
		socket = current;
		current.addEventListener("open", () => {
			current.send(JSON.stringify({ type: "join", ...(hostToken ? { hostToken } : {}) }));
		});
		current.addEventListener("message", (event) => {
			if (typeof event.data === "string") handle(event.data);
		});
		current.addEventListener("close", () => {
			if (current !== socket || stopped()) return;
			state.status = "reconnecting";
			const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)];
			attempt++;
			retryTimer = setTimeout(connect, delay);
		});
	}

	function handle(raw: string) {
		const message = parseEventServerMessage(raw);
		if (!message) return;
		switch (message.type) {
			case "welcome":
				attempt = 0;
				Object.assign(state, {
					status: message.state === "expired" ? "expired" : "connected",
					host: message.host,
					event: message.state,
					expiresAt: message.expiresAt,
					attendees: message.attendees,
					plan: message.plan ?? "free",
				});
				break;
			case "state":
				state.event = message.state;
				state.expiresAt = message.expiresAt;
				if (message.state === "expired") state.status = "expired";
				break;
			case "count":
				state.attendees = message.attendees;
				break;
			case "items":
				onItems(message.items);
				break;
			case "item":
				onItems([message.item]);
				break;
			case "error": {
				const final = FINAL[message.error];
				if (final) state.status = final;
				const notice = NOTICES[message.error];
				if (notice) state.notice = notice;
				break;
			}
		}
	}

	connect();

	function hostSend(message: object) {
		if (state.status !== "connected" || !state.host) return false;
		socket.send(JSON.stringify(message));
		return true;
	}

	return {
		state,
		post(item) {
			const sent = hostSend({ type: "post", item });
			if (sent) state.notice = "";
			return sent;
		},
		end: () => hostSend({ type: "end" }),
		deleteEvent: () => hostSend({ type: "delete" }),
		close() {
			state.status = "closed";
			clearTimeout(retryTimer);
			socket.close(1000, "left the event");
		},
	};
}
