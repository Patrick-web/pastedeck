import { DurableObject } from "cloudflare:workers";
import type { RateState } from "./rateLimit";
import { isEventId } from "../shared/eventIds";
import { type EventServerMessage, isKeyCheck } from "../shared/eventMessages";
import { checkPart, checkUpload, downloadable, type FileStore, finishFile, startFile, type StoredFile } from "./eventFiles";
import {
	type EventConnection,
	type EventConnectionState,
	type EventItem,
	type EventMeta,
	type EventStore,
	expireEvent,
	idFree,
	newEvent,
	newEventConnectionState,
	onEventClose,
	takeDownEvent,
	onEventFrame,
	onEventMessage,
	tellHostStorage,
} from "./eventLogic";

const META_KEY = "meta";
/** This event's R2 folder under events/: its id, or "n/<id>" for a named event. */
const EVENT_ID_KEY = "eventId";
/** Live file bytes this event has relayed (rounded up to the next MiB). */
const LIVE_BYTES_KEY = "liveBytes";
const LIVE_SAVE_STEP = 1024 * 1024;
/** Posts are stored one per key, "item:000000" upward, so listing them keeps their order. */
const ITEM_PREFIX = "item:";
const FILE_PREFIX = "file:";
const PART_PREFIX = "part:";
/** /api/events/<id>/files[/<fileId>[/parts/<n> | /complete]] */
/** "n/" before the id: a named event (worker/http.ts keeps them in their own Durable Objects). */
const EVENT_SOCKET_PATH = /^\/ws\/event\/(?:n\/)?[^/]+$/;
const FILES_PATH = /^\/api\/events\/(?:n\/)?[^/]+\/files(?:\/([^/]+)(?:\/(parts\/(\d+)|complete))?)?$/;
const HOST_HASH = /^[0-9a-f]{64}$/;

interface SocketEventConnection extends EventConnection {
	readonly ws: WebSocket;
}

/**
 * One event (event mode, docs/code-review.md §7). The rules are in
 * eventLogic.ts; this class stores the event in the Durable Object's storage
 * and adapts the rules to the WebSocket Hibernation API.
 */
/** File storage is optional: without the R2 binding, events share files live only. */
type EventEnv = Env & { EVENT_FILES?: R2Bucket };

export class EventRoom extends DurableObject<EventEnv> {
	override async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (request.method === "POST" && url.pathname === "/create") return this.create(request);
		// Only reachable through the Worker's admin route, which checks ADMIN_TOKEN.
		if (request.method === "POST" && url.pathname === "/takedown") {
			if (!this.store().getMeta()) return new Response("Unknown event", { status: 404 });
			await takeDownEvent(this.connections(), this.store(), Date.now());
			return new Response("Deleted");
		}
		const files = FILES_PATH.exec(url.pathname);
		if (files) {
			const bucket = this.env.EVENT_FILES;
			// Live-only events have no file routes.
			return bucket ? this.files(request, files, bucket) : new Response("Not found", { status: 404 });
		}
		// WebSockets only on the route the Worker checks for origin and rate limit.
		if (!EVENT_SOCKET_PATH.test(url.pathname) || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
			return new Response("Not found", { status: 404 });
		}

		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment(newEventConnectionState(Date.now()) satisfies EventConnectionState);
		return new Response(null, { status: 101, webSocket: client });
	}

	/**
	 * Called by the Worker with a fresh random id, or a named event's id (the hash
	 * of its name). A name is free again once its event has expired: the expired
	 * record is then cleared and the new event starts from nothing.
	 */
	private async create(request: Request): Promise<Response> {
		const { eventId, hostHash, named, keyCheck } = (await request.json()) as { eventId?: unknown; hostHash?: unknown; named?: unknown; keyCheck?: unknown };
		if (keyCheck !== undefined && !isKeyCheck(keyCheck)) return new Response("Bad request", { status: 400 });
		if (typeof hostHash !== "string" || !HOST_HASH.test(hostHash)) return new Response("Bad request", { status: 400 });
		if (typeof eventId !== "string" || !isEventId(eventId)) return new Response("Bad request", { status: 400 });
		// Nothing else runs here until the check, the clean-up and the new event are done,
		// so two creates of the same name can't both pass the check.
		return this.ctx.blockConcurrencyWhile(async () => {
			const old = this.store().getMeta();
			if (!idFree(old)) return new Response("Event exists", { status: 409 });
			if (old) {
				await this.clearContent();
				await this.ctx.storage.deleteAll();
				this.liveRate = undefined;
				this.liveBytes = undefined;
			}
			const meta: EventMeta = { ...newEvent(hostHash, Date.now()), ...(keyCheck !== undefined ? { keyCheck } : {}) };
			this.ctx.storage.kv.put(EVENT_ID_KEY, named === true ? `n/${eventId}` : eventId);
			this.store().putMeta(meta);
			// Everything is deleted at expiresAt, even if the host never ends the event.
			this.store().setAlarm(meta.expiresAt);
			return new Response(null, { status: 201 });
		});
	}

	/** Encrypted file uploads (host only) and downloads (anyone with the link). */
	private async files(request: Request, match: RegExpExecArray, bucket: R2Bucket): Promise<Response> {
		const [, fileId, action, partText] = match;
		const now = Date.now();
		const store = this.fileStore();
		const hostToken = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
		// The folder this event was created with, never one from the path.
		const folder = this.ctx.storage.kv.get<string>(EVENT_ID_KEY);
		if (!folder) return new Response(null, { status: 404 });
		const objectKey = `events/${folder}/${fileId}`;
		const refused = (status: number) => new Response(null, { status });

		if (request.method === "POST" && !fileId) {
			const body = (await request.json().catch(() => null)) as { fileId?: unknown; size?: unknown } | null;
			const id = typeof body?.fileId === "string" ? body.fileId : "";
			const size = typeof body?.size === "number" ? body.size : 0;
			const check = await startFile(store, { hostToken, fileId: id, size }, now);
			if (!check.ok) return refused(check.status);
			const upload = await bucket.createMultipartUpload(`events/${folder}/${id}`);
			store.putFile(id, { size, uploadId: upload.uploadId, done: false });
			tellHostStorage(this.connections(), this.store());
			return refused(201);
		}

		if (!fileId) return refused(404);
		const file = store.getFile(fileId);

		if (request.method === "PUT" && partText) {
			const body = new Uint8Array(await request.arrayBuffer());
			const part = Number(partText);
			const check = await checkPart(store, { hostToken, fileId, part, length: body.length }, now);
			if (!check.ok || !file?.uploadId) return refused(check.ok ? 404 : check.status);
			const upload = bucket.resumeMultipartUpload(objectKey, file.uploadId);
			const uploaded = await upload.uploadPart(part, body);
			this.ctx.storage.kv.put(`${PART_PREFIX}${fileId}:${String(part).padStart(5, "0")}`, uploaded.etag);
			return refused(200);
		}

		if (request.method === "POST" && action === "complete") {
			// Check first: completing or deleting anything must be the host's doing.
			const allowed = await checkUpload(store, { hostToken, fileId }, now);
			if (!allowed.ok || !file?.uploadId) return refused(allowed.ok ? 404 : allowed.status);
			const parts = [...this.ctx.storage.kv.list<string>({ prefix: `${PART_PREFIX}${fileId}:` })].map(([key, etag]) => ({
				partNumber: Number(key.split(":").at(-1)),
				etag,
			}));
			let actualSize = -1;
			try {
				const upload = bucket.resumeMultipartUpload(objectKey, file.uploadId);
				actualSize = (await upload.complete(parts)).size;
			} catch {
				// Missing or wrong parts: refused below.
			}
			const check = await finishFile(store, { hostToken, fileId, actualSize }, now);
			for (const { partNumber } of parts) this.ctx.storage.kv.delete(`${PART_PREFIX}${fileId}:${String(partNumber).padStart(5, "0")}`);
			// Done or refused, the space it holds may have changed.
			tellHostStorage(this.connections(), this.store());
			if (!check.ok) {
				if (actualSize >= 0) await bucket.delete(objectKey);
				return refused(check.status);
			}
			return refused(200);
		}

		if (request.method === "GET" && !action) {
			if (!downloadable(store, fileId, now)) return refused(404);
			const object = await bucket.get(objectKey);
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

	/** At expiresAt, delete the event's content; 30 days later, delete the "expired" record too. */
	override async alarm(): Promise<void> {
		const meta = this.store().getMeta();
		if (!meta) return;
		if (meta.state === "expired") {
			// Clean R2 once more in case anything slipped in, then forget the event,
			// except that a taken-down one keeps its small record for good (its id stays taken).
			await this.clearContent();
			await this.ctx.storage.deleteAll();
			if (meta.takenDown) this.store().putMeta(meta);
			return;
		}
		await expireEvent(this.connections(), this.store(), Date.now(), "timed-out");
	}

	/** Delete every post, file record and R2 object of this event; cancel unfinished uploads. */
	private async clearContent(): Promise<void> {
		const kv = this.ctx.storage.kv;
		const eventId = kv.get<string>(EVENT_ID_KEY);
		const bucket = this.env.EVENT_FILES;
		if (eventId && bucket) {
			for (const [key, file] of kv.list<StoredFile>({ prefix: FILE_PREFIX })) {
				if (file.done || !file.uploadId) continue;
				const objectKey = `events/${eventId}/${key.slice(FILE_PREFIX.length)}`;
				await bucket.resumeMultipartUpload(objectKey, file.uploadId)
					.abort()
					.catch(() => {});
			}
			// List R2 itself too, so nothing is left even if a record is missing.
			for (let cursor: string | undefined; ; ) {
				const listed = await bucket.list({ prefix: `events/${eventId}/`, cursor });
				if (listed.objects.length) await bucket.delete(listed.objects.map((object) => object.key));
				if (!listed.truncated) break;
				cursor = listed.cursor;
			}
		}
		for (const prefix of [ITEM_PREFIX, FILE_PREFIX, PART_PREFIX]) {
			for (const [key] of kv.list({ prefix })) kv.delete(key);
		}
	}

	/**
	 * The event's live-frame budget lives in memory: it's lost only when the
	 * Durable Object sleeps, which happens only when nothing is being sent.
	 */
	private liveRate: RateState | undefined;
	/** Live bytes relayed: exact in memory, saved to storage every 1 MiB to keep writes few. */
	private liveBytes: number | undefined;

	private addLiveBytes(bytes: number): number {
		const kv = this.ctx.storage.kv;
		const before = (this.liveBytes ??= kv.get<number>(LIVE_BYTES_KEY) ?? 0);
		const after = before + bytes;
		this.liveBytes = after;
		// Save when crossing a MiB, rounded up, so a restart never counts less than was sent.
		if (Math.floor(after / LIVE_SAVE_STEP) !== Math.floor(before / LIVE_SAVE_STEP)) {
			kv.put(LIVE_BYTES_KEY, (Math.floor(after / LIVE_SAVE_STEP) + 1) * LIVE_SAVE_STEP);
		}
		return after;
	}

	override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		const everyone = this.connections();
		const sender = everyone.find((conn) => conn.ws === ws);
		if (!sender) return;
		// Binary messages are pieces of live files; text messages are everything else.
		if (typeof message === "string") await onEventMessage(sender, message, everyone, this.store(), Date.now());
		else onEventFrame(sender, message, everyone, this.store(), Date.now());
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
			setAlarm: (at) => void this.ctx.storage.setAlarm(at),
			clearContent: () => this.clearContent(),
			files: this.env.EVENT_FILES ? "stored" : "live",
			getLiveRate: () => this.liveRate,
			setLiveRate: (rate) => void (this.liveRate = rate),
			addLiveBytes: (bytes) => this.addLiveBytes(bytes),
			getStoredBytes: () => [...kv.list<StoredFile>({ prefix: FILE_PREFIX })].reduce((total, [, file]) => total + file.size, 0),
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
		sendBinary(frame: Uint8Array) {
			try {
				ws.send(frame);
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
