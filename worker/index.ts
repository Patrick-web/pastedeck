import { DurableObject } from "cloudflare:workers";
import type { ServerMessage } from "../shared/signaling";
import { handleRequest } from "./http";
import { type Connection, type ConnectionState, newConnectionState, onClose, onMessage } from "./roomLogic";

export default {
	fetch(request, env) {
		return handleRequest(request, env);
	},
} satisfies ExportedHandler<Env>;

/** Stored on each WebSocket, so it survives the Durable Object hibernating. */
interface Attachment {
	peerId: string;
	state: ConnectionState;
}

interface SocketConnection extends Connection {
	readonly ws: WebSocket;
}

/**
 * One signaling room. All connections for a room code reach the same
 * instance. The logic is in roomLogic.ts; this class only adapts it to
 * Cloudflare's WebSocket Hibernation API, so idle rooms cost almost nothing.
 * When the last connection closes, nothing is left: rooms aren't stored.
 */
export class Room extends DurableObject<Env> {
	override async fetch(): Promise<Response> {
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		const attachment: Attachment = { peerId: crypto.randomUUID(), state: newConnectionState(Date.now()) };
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
		if (sender) onMessage(sender, message, room, Date.now());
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
		if (left) onClose(left, room.filter((conn) => conn !== left));
	}

	/** Every open connection in the room, read fresh from the runtime. */
	private connections(): SocketConnection[] {
		return this.ctx.getWebSockets().map(toConnection);
	}
}

function toConnection(ws: WebSocket): SocketConnection {
	const attachment = ws.deserializeAttachment() as Attachment;
	return {
		ws,
		peerId: attachment.peerId,
		get state() {
			return (ws.deserializeAttachment() as Attachment).state;
		},
		set state(state: ConnectionState) {
			ws.serializeAttachment({ peerId: attachment.peerId, state } satisfies Attachment);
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
