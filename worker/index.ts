import { DurableObject } from "cloudflare:workers";
import { deviceIdFor } from "../shared/deviceId";
import { parseClientMessage, type ServerMessage } from "../shared/signaling";
import { handleRequest } from "./http";

export { EventRoom } from "./event";
import { acceptsJoin, type Connection, type ConnectionState, newConnectionState, onClose, onMessage } from "./roomLogic";
import { getIceServers, type IceCache } from "./turn";

const ICE_CACHE_KEY = "ice";

export default {
	fetch(request, env) {
		return handleRequest(request, env);
	},
} satisfies ExportedHandler<Env>;

/** Stored on each WebSocket, so it survives the Durable Object hibernating. */
interface Attachment {
	peerId: string;
	state: ConnectionState;
	/** A Nearby neighbourhood (the router marks these, http.ts): no TURN credentials for strangers on one network. */
	near?: boolean;
}

interface SocketConnection extends Connection {
	readonly ws: WebSocket;
}

/**
 * One signaling room. All connections for a room code reach the same
 * instance. The logic is in roomLogic.ts; this class only adapts it to
 * Cloudflare's WebSocket Hibernation API, so idle rooms cost almost nothing.
 * When the last connection closes, nothing is left: the only thing the
 * room stores, its cached TURN credentials, is deleted then too.
 */
export class Room extends DurableObject<Env> {
	override async fetch(request: Request): Promise<Response> {
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		const near = request.headers.get("X-PD-Near") === "1";
		const attachment: Attachment = { peerId: crypto.randomUUID(), state: newConnectionState(Date.now()), ...(near ? { near } : {}) };
		server.serializeAttachment(attachment);
		return new Response(null, { status: 101, webSocket: client });
	}

	override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (typeof message !== "string") {
			ws.close(1003, "text messages only");
			return;
		}
		const room = this.connections();
		const sender = room.find((conn) => conn.ws === ws);
		if (!sender) return;
		const deviceId = await joiningDeviceId(message, this.ctx.id.toString());
		// Only fetch (or read cached) TURN credentials for a join the room will accept, and never for Nearby.
		const near = (ws.deserializeAttachment() as Attachment).near === true;
		const iceServers = !near && acceptsJoin(sender, message, room, Date.now(), deviceId) ? await this.iceServers() : null;
		// Read the room again: others may have joined or left while we waited.
		const current = this.connections();
		const self = current.find((conn) => conn.ws === ws);
		if (self) onMessage(self, message, current, Date.now(), { iceServers, deviceId });
	}

	/** STUN/TURN servers for this room, with TURN credentials cached in the room's storage. */
	private iceServers() {
		const kv = this.ctx.storage.kv;
		return getIceServers(this.env, {
			now: Date.now(),
			cache: {
				get: () => kv.get<IceCache>(ICE_CACHE_KEY),
				put: (value) => kv.put(ICE_CACHE_KEY, value),
			},
		});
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
		const room = this.connections();
		const left = room.find((conn) => conn.ws === ws);
		const others = room.filter((conn) => conn.ws !== ws);
		if (left) onClose(left, others);
		if (others.length === 0) this.ctx.storage.kv.delete(ICE_CACHE_KEY);
	}

	/** Every open connection in the room, read fresh from the runtime. */
	private connections(): SocketConnection[] {
		return this.ctx.getWebSockets().map(toConnection);
	}
}

/** For a join with a device key: the device's id in this room. */
async function joiningDeviceId(raw: string, room: string): Promise<string | undefined> {
	const parsed = parseClientMessage(raw);
	if (!parsed.ok || parsed.message.type !== "join" || parsed.message.device === undefined) return undefined;
	return deviceIdFor(parsed.message.device, room);
}

function toConnection(ws: WebSocket): SocketConnection {
	const read = () => ws.deserializeAttachment() as Attachment;
	return {
		ws,
		get peerId() {
			return read().peerId;
		},
		set peerId(peerId: string) {
			ws.serializeAttachment({ ...read(), peerId } satisfies Attachment);
		},
		get state() {
			return read().state;
		},
		set state(state: ConnectionState) {
			ws.serializeAttachment({ ...read(), state } satisfies Attachment);
		},
		send(message: ServerMessage) {
			try {
				ws.send(JSON.stringify(message));
			} catch {
				// The socket is already closing; its close handler will tidy up.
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
