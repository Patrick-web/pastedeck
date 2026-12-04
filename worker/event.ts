import { DurableObject } from "cloudflare:workers";
import type { EventServerMessage } from "../shared/eventMessages";
import {
	type EventConnection,
	type EventConnectionState,
	type EventItem,
	type EventMeta,
	type EventStore,
	newEvent,
	newEventConnectionState,
	onEventClose,
	onEventMessage,
} from "./eventLogic";

const META_KEY = "meta";
/** Posts are stored one per key, "item:000000" upward, so listing them keeps their order. */
const ITEM_PREFIX = "item:";
const HOST_HASH = /^[0-9a-f]{64}$/;

interface SocketEventConnection extends EventConnection {
	readonly ws: WebSocket;
}

/**
 * One event (event mode, docs/code-review.md §7). The rules are in
 * eventLogic.ts; this class stores the event in the Durable Object's storage
 * and adapts the rules to the WebSocket Hibernation API.
 */
export class EventRoom extends DurableObject<Env> {
	override async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.method === "POST" && url.pathname === "/create") return this.create(request);

		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment(newEventConnectionState(Date.now()) satisfies EventConnectionState);
		return new Response(null, { status: 101, webSocket: client });
	}

	/** Called once, by the Worker, with a fresh random id. */
	private async create(request: Request): Promise<Response> {
		const { hostHash } = (await request.json()) as { hostHash?: unknown };
		if (typeof hostHash !== "string" || !HOST_HASH.test(hostHash)) return new Response("Bad request", { status: 400 });
		if (this.store().getMeta()) return new Response("Event exists", { status: 409 });
		this.store().putMeta(newEvent(hostHash, Date.now()));
		return new Response(null, { status: 201 });
	}

	override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (typeof message !== "string") {
			ws.close(1003, "text messages only");
			return;
		}
		const everyone = this.connections();
		const sender = everyone.find((conn) => conn.ws === ws);
		if (sender) await onEventMessage(sender, message, everyone, this.store(), Date.now());
	}

	override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
		this.leave(ws);
		safeClose(ws, code === 1005 || code === 1006 ? 1000 : code, reason);
	}

	override async webSocketError(ws: WebSocket): Promise<void> {
		this.leave(ws);
		safeClose(ws, 1011, "error");
	}

	private leave(ws: WebSocket) {
		const everyone = this.connections();
		const left = everyone.find((conn) => conn.ws === ws);
		if (left) onEventClose(left, everyone.filter((conn) => conn.ws !== ws));
	}

	private store(): EventStore {
		const kv = this.ctx.storage.kv;
		return {
			getMeta: () => kv.get<EventMeta>(META_KEY),
			putMeta: (meta) => kv.put(META_KEY, meta),
			getItems: () => [...kv.list<EventItem>({ prefix: ITEM_PREFIX })].map(([, item]) => item),
			addItem: (item) => {
				const count = [...kv.list({ prefix: ITEM_PREFIX })].length;
				kv.put(`${ITEM_PREFIX}${String(count).padStart(6, "0")}`, item);
			},
		};
	}

	private connections(): SocketEventConnection[] {
		return this.ctx.getWebSockets().map(toConnection);
	}
}

function toConnection(ws: WebSocket): SocketEventConnection {
	return {
		ws,
		get state() {
			return ws.deserializeAttachment() as EventConnectionState;
		},
		set state(state: EventConnectionState) {
			ws.serializeAttachment(state);
		},
		send(message: EventServerMessage) {
			try {
				ws.send(JSON.stringify(message));
			} catch {
				// Closing; its close handler tidies up.
			}
		},
		close(code: number, reason: string) {
			safeClose(ws, code, reason);
		},
	};
}

function safeClose(ws: WebSocket, code: number, reason: string) {
	try {
		ws.close(code, reason);
	} catch {
		// Already closed.
	}
}
