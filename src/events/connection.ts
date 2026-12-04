import { reactive } from "vue";
import { type EventFiles, type EventItem, type EventState, parseEventServerMessage } from "../../shared/eventMessages";
import { REFUSALS, type Refusal, type RoomSocket } from "../room/connection";

export type EventStatus =
	| "connecting"
	| "connected"
	| "reconnecting"
	/** The Worker refused the connection (see `refusal`); waits for retryNow(). */
	| "refused"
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
	/** "stored": files are uploaded and kept; "live": files only reach who is connected. */
	files: EventFiles;
	/** Set while status is "refused". */
	refusal: Refusal | null;
	/** Reconnect attempts since the connection was last up. */
	attempt: number;
}

export interface EventConnection {
	readonly state: EventConnectionState;
	/** Post an encrypted item. Only works once connected as host; returns whether it was sent. */
	post(item: { id: string; data: string }): boolean;
	/** Host: end the event; everything is deleted after the retention period. */
	end(): boolean;
	/** Host: delete everything now. */
	deleteEvent(): boolean;
	/** Host, live files: send a binary frame (shared/liveFrames.ts). Returns whether it was sent. */
	sendFrame(frame: Uint8Array<ArrayBuffer>): boolean;
	/** Bytes waiting to go out, for pacing live files. */
	buffered(): number;
	/** While reconnecting or refused: try again now instead of waiting. */
	retryNow(): void;
	close(): void;
}

export interface EventConnectionOptions {
	/** The event's WebSocket URL, ending in /ws/event/<id>. */
	url: string;
	/** Only on the host's devices. */
	hostToken?: string;
	/** Posts from the event: the history after joining (live = false), then each new one (live = true). Still encrypted. */
	onItems?: (items: EventItem[], live: boolean) => void;
	/** Binary frames: pieces of live files. */
	onFrame?: (frame: ArrayBuffer) => void;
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
	onFrame = () => {},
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
		files: "stored",
		refusal: null,
		attempt: 0,
	});
	let socket: RoomSocket;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	const stopped = () => state.status === "closed" || state.status === "expired" || Object.values(FINAL).includes(state.status);

	function connect() {
		const current = openSocket(url);
		socket = current;
		current.binaryType = "arraybuffer";
		current.addEventListener("open", () => {
			current.send(JSON.stringify({ type: "join", ...(hostToken ? { hostToken } : {}) }));
		});
		current.addEventListener("message", (event) => {
			if (typeof event.data === "string") handle(event.data);
			else if (event.data instanceof ArrayBuffer) onFrame(event.data);
		});
		current.addEventListener("close", (event) => {
			if (current !== socket || stopped()) return;
			const refusal = REFUSALS.get(event.code ?? 0);
			if (refusal) {
				state.status = "refused";
				state.refusal = refusal;
				return;
			}
			state.status = "reconnecting";
			const delay = RETRY_DELAYS[Math.min(state.attempt, RETRY_DELAYS.length - 1)];
			state.attempt++;
			retryTimer = setTimeout(connect, delay);
		});
	}

	function handle(raw: string) {
		const message = parseEventServerMessage(raw);
		if (!message) return;
		switch (message.type) {
			case "welcome":
				state.attempt = 0;
				Object.assign(state, {
					status: message.state === "expired" ? "expired" : "connected",
					host: message.host,
					event: message.state,
					expiresAt: message.expiresAt,
					attendees: message.attendees,
					plan: message.plan ?? "free",
					files: message.files ?? "stored",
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
				onItems(message.items, false);
				break;
			case "item":
				onItems([message.item], true);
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
		sendFrame(frame) {
			if (state.status !== "connected" || !state.host) return false;
			socket.send(frame);
			return true;
		},
		buffered: () => socket.bufferedAmount ?? 0,
		retryNow() {
			if (state.status !== "reconnecting" && state.status !== "refused") return;
			clearTimeout(retryTimer);
			state.status = "connecting";
			state.refusal = null;
			connect();
		},
		close() {
			state.status = "closed";
			clearTimeout(retryTimer);
			socket.close(1000, "left the event");
		},
	};
}
