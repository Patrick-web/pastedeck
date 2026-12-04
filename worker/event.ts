import { DurableObject } from "cloudflare:workers";
import type { EventServerMessage } from "../shared/eventMessages";
import { checkPart, downloadable, type FileStore, finishFile, startFile, type StoredFile } from "./eventFiles";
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
const FILE_PREFIX = "file:";
const PART_PREFIX = "part:";
/** /api/events/<id>/files[/<fileId>[/parts/<n> | /complete]] */
const FILES_PATH = /^\/api\/events\/([^/]+)\/files(?:\/([^/]+)(?:\/(parts\/(\d+)|complete))?)?$/;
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
		const files = FILES_PATH.exec(url.pathname);
		if (files) return this.files(request, files);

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

	/** Encrypted file uploads (host only) and downloads (anyone with the link). */
	private async files(request: Request, match: RegExpExecArray): Promise<Response> {
		const [, eventId, fileId, action, partText] = match;
		const now = Date.now();
		const store = this.fileStore();
		const hostToken = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
		const objectKey = `events/${eventId}/${fileId}`;
		const refused = (status: number) => new Response(null, { status });

		if (request.method === "POST" && !fileId) {
			const body = (await request.json().catch(() => null)) as { fileId?: unknown; size?: unknown } | null;
			const id = typeof body?.fileId === "string" ? body.fileId : "";
			const size = typeof body?.size === "number" ? body.size : 0;
			const check = await startFile(store, { hostToken, fileId: id, size }, now);
			if (!check.ok) return refused(check.status);
			const upload = await this.env.EVENT_FILES.createMultipartUpload(`events/${eventId}/${id}`);
			store.putFile(id, { size, uploadId: upload.uploadId, done: false });
			return refused(201);
		}

		if (!fileId) return refused(404);
		const file = store.getFile(fileId);

		if (request.method === "PUT" && partText) {
			const body = new Uint8Array(await request.arrayBuffer());
			const part = Number(partText);
			const check = await checkPart(store, { hostToken, fileId, part, length: body.length }, now);
			if (!check.ok || !file?.uploadId) return refused(check.ok ? 404 : check.status);
			const upload = this.env.EVENT_FILES.resumeMultipartUpload(objectKey, file.uploadId);
			const uploaded = await upload.uploadPart(part, body);
			this.ctx.storage.kv.put(`${PART_PREFIX}${fileId}:${String(part).padStart(5, "0")}`, uploaded.etag);
			return refused(200);
		}

		if (request.method === "POST" && action === "complete") {
			if (!file?.uploadId) return refused(404);
			const parts = [...this.ctx.storage.kv.list<string>({ prefix: `${PART_PREFIX}${fileId}:` })].map(([key, etag]) => ({
				partNumber: Number(key.split(":").at(-1)),
				etag,
			}));
			let actualSize = -1;
			try {
				const upload = this.env.EVENT_FILES.resumeMultipartUpload(objectKey, file.uploadId);
				actualSize = (await upload.complete(parts)).size;
			} catch {
				// Missing or wrong parts: refused below.
			}
			const check = await finishFile(store, { hostToken, fileId, actualSize }, now);
			for (const { partNumber } of parts) this.ctx.storage.kv.delete(`${PART_PREFIX}${fileId}:${String(partNumber).padStart(5, "0")}`);
			if (!check.ok) {
				if (actualSize >= 0) await this.env.EVENT_FILES.delete(objectKey);
				return refused(check.status);
			}
			return refused(200);
		}

		if (request.method === "GET" && !action) {
			if (!downloadable(store, fileId, now)) return refused(404);
			const object = await this.env.EVENT_FILES.get(objectKey);
			if (!object) return refused(404);
			return new Response(object.body, {
				headers: {
					"Content-Type": "application/octet-stream",
					"Content-Length": String(object.size),
					"Cache-Control": "private, no-store",
					"X-Content-Type-Options": "nosniff",
				},
			});
		}
		return refused(405);
	}

	private fileStore(): FileStore {
		const kv = this.ctx.storage.kv;
		return {
			getMeta: () => kv.get<EventMeta>(META_KEY),
			getFile: (id) => kv.get<StoredFile>(`${FILE_PREFIX}${id}`),
			putFile: (id, file) => kv.put(`${FILE_PREFIX}${id}`, file),
			listFiles: () => [...kv.list<StoredFile>({ prefix: FILE_PREFIX })].map(([, file]) => file),
		};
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
