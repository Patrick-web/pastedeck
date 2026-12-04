import { reactive, ref, watch } from "vue";
import { type EventItem, MAX_ITEM_DATA } from "../../shared/eventMessages";
import { readIncomingPaste } from "../pastes/incoming";
import { type FilePaste, isFilePaste, type Paste, type PasteChannel, type SendResult } from "../pastes/types";
import type { RoomSocket } from "../room/connection";
import { createEventConnection, type EventConnectionState, type PostOutcome } from "./connection";
import { fromBase64Url } from "../../shared/eventIds";
import { planLimits } from "../../shared/plans";
import { decryptJson, encryptJson, importEventKey, keyMatches } from "./crypto";
import { type DownloadError, downloadEventFile } from "./download";
import { decryptChunk, encryptChunk, newFileSecrets } from "./fileCrypto";
import { LIVE_CHUNK_BYTES, liveChunkCount, liveFrame, parseLiveFrame } from "../../shared/liveFrames";
import { eventRoute, type EventLink } from "./links";
import { type UploadedFile, uploadEventFile } from "./upload";

type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

/** Images up to this size download as soon as they're posted; anything else waits for a click. */
export const AUTO_DOWNLOAD_BYTES = 10 * 1024 * 1024;

/** A file posted to the event that this device hasn't downloaded yet. */
export interface RemoteFile {
	id: string;
	kind: "image" | "file";
	name: string;
	mime: string;
	size: number;
	/** "missed": shared live before this device joined, and not kept. */
	status: "waiting" | "downloading" | "failed" | "missed";
	/** Bytes downloaded so far. */
	received: number;
	/** Where to find it and how to decrypt it. */
	file: UploadedFile;
	/** Shared live only: it reaches devices connected while it's sent, and isn't kept. */
	live: boolean;
	/** When the event got the post (its own clock). */
	at: number;
	/** Why the last download failed (stored files). */
	error?: DownloadError;
}

/** A live file stops arriving if no piece comes for this long (the host left, say). */
const LIVE_STALL_MS = 30_000;
/** Most bytes the host lets queue on its connection before waiting. */
const MAX_BUFFERED = 1024 * 1024;

export interface EventSession extends PasteChannel {
	readonly state: EventConnectionState;
	/** Posted files not downloaded yet, oldest first. */
	readonly files: RemoteFile[];
	/** Posts that couldn't be decrypted with this link's key (a wrong or cut-short link). */
	readonly unreadable: number;
	/** The event says this link's key isn't its key: nothing will open. Known on joining. */
	readonly wrongKey: boolean;
	/** Download and decrypt a posted file; it then arrives through onPaste. */
	download(id: string): Promise<void>;
	/** Stop a download in progress; the file can be downloaded again later. */
	cancelDownload(id: string): void;
	/** Host: end the event (deleted after the retention period). */
	end(): boolean;
	/** Host: delete everything now. */
	deleteEvent(): boolean;
	/** While reconnecting or refused: try to reach the event again now. */
	retryNow(): void;
	close(): void;
}

export interface EventSessionOptions {
	url: string;
	link: EventLink;
	/** Largest file accepted, in bytes. */
	maxBytes: number;
	/** A post decrypted and checked, ready to show. */
	/** `at`: when the event got the post (its own clock). */
	onPaste: (paste: Paste, at: number) => void;
	openSocket?: (url: string) => RoomSocket;
	fetcher?: Fetch;
	/** Pause between live file frames, to stay under the event's rate limit (64 a second). */
	frameGapMs?: number;
}

/**
 * An event, as a PasteChannel: the host's uploaders send through it like
 * they send to a room, and every post (history and new) comes back
 * decrypted and checked through onPaste.
 */
export function createEventSession({
	url,
	link,
	maxBytes,
	onPaste,
	openSocket,
	fetcher,
	frameGapMs = 16,
}: EventSessionOptions): EventSession {
	const keyPromise = importEventKey(link.key);
	const files = reactive<RemoteFile[]>([]);
	/** Posts that didn't decrypt with this link's key. */
	const unreadable = ref(0);
	const wrongKey = ref(false);
	/** Files this device posted, shown from memory when the event echoes them back. */
	const sentFiles = new Map<string, Paste>();

	function show(raw: Record<string, unknown>, at: number) {
		// Never show a post without checking it, as with anything from another device.
		const paste = readIncomingPaste({ ...raw, live_paste: true }, { maxBytes });
		if (paste) onPaste(paste, at);
	}

	/** Downloads in progress, by file id: how to stop each. */
	const downloads = new Map<string, AbortController>();

	async function download(id: string) {
		const remote = files.find((f) => f.id === id);
		if (!remote || remote.status === "downloading") return;
		remote.status = "downloading";
		const stop = new AbortController();
		downloads.set(id, stop);
		const result = await downloadEventFile(
			{ eventId: eventRoute(link), key: await keyPromise, file: remote.file, fetcher, signal: stop.signal },
			(received) => (remote.received = received),
		).finally(() => downloads.delete(id));
		if (!result.ok && result.error === "cancelled") {
			remote.status = "waiting";
			remote.received = 0;
			delete remote.error;
			return;
		}
		if (!result.ok) {
			remote.status = "failed";
			remote.error = result.error;
			return;
		}
		delete remote.error;
		const bytes = result.bytes;
		files.splice(files.indexOf(remote), 1);
		show({
			id,
			paste_type: remote.kind,
			text_content: remote.name,
			file_name: remote.name,
			file_type: remote.mime,
			file_size: remote.size,
			file_buffer: bytes.buffer,
		}, remote.at);
	}
	// Decrypting is async: chain it so posts are shown in the order they arrived.
	let queue = Promise.resolve();

	/** Live files being received: where the next piece goes. */
	const incoming = new Map<string, { remote: RemoteFile; plain: Uint8Array<ArrayBuffer>; next: number; stall?: ReturnType<typeof setTimeout> }>();

	function failLive(fileId: string) {
		const entry = incoming.get(fileId);
		if (!entry) return;
		clearTimeout(entry.stall);
		incoming.delete(fileId);
		entry.remote.status = "failed";
	}

	async function receiveFrame(data: ArrayBuffer) {
		const frame = parseLiveFrame(data);
		const entry = frame && incoming.get(frame.fileId);
		if (!frame || !entry) return;
		const { remote, plain } = entry;
		const count = liveChunkCount(remote.size);
		// Pieces come in order over one connection; anything else means some went missing.
		if (frame.index !== entry.next || frame.last !== (frame.index === count - 1)) return failLive(frame.fileId);
		const opened = await decryptChunk(await keyPromise, remote.file, frame.index, frame.last, frame.sealed);
		const offset = frame.index * LIVE_CHUNK_BYTES;
		if (!opened || opened.length !== Math.min(LIVE_CHUNK_BYTES, remote.size - offset)) return failLive(frame.fileId);
		plain.set(opened, offset);
		entry.next++;
		remote.received = offset + opened.length;
		clearTimeout(entry.stall);
		if (!frame.last) {
			entry.stall = setTimeout(() => failLive(frame.fileId), LIVE_STALL_MS);
			return;
		}
		incoming.delete(frame.fileId);
		files.splice(files.indexOf(remote), 1);
		show({
			id: remote.id,
			paste_type: remote.kind,
			text_content: remote.name,
			file_name: remote.name,
			file_type: remote.mime,
			file_size: remote.size,
			file_buffer: plain.buffer,
		}, remote.at);
	}

	async function reveal(item: EventItem, live: boolean) {
		const value = await decryptJson(await keyPromise, item.data);
		if (value === null) {
			// Doesn't open with this link's key: most likely the link is wrong or cut short.
			unreadable.value++;
			return;
		}
		if (typeof value !== "object" || Array.isArray(value)) return;
		const fields = value as Record<string, unknown>;
		if (fields.paste_type !== "image" && fields.paste_type !== "file") {
			show({ ...fields, id: item.id }, item.at);
			return;
		}
		const mine = sentFiles.get(item.id);
		if (mine) {
			sentFiles.delete(item.id);
			show({ ...mine }, item.at);
			return;
		}
		const remote = readRemoteFile(item.id, fields, maxBytes, item.at);
		if (!remote || files.some((f) => f.id === remote.id)) return;
		if (remote.live) {
			// A live file only reaches devices connected while it's sent: from history, it's gone.
			if (!live) remote.status = "missed";
			else {
				remote.status = "downloading";
				const reactiveRemote = (files.push(remote), files[files.length - 1] as RemoteFile);
				incoming.set(remote.file.fileId, {
					remote: reactiveRemote,
					plain: new Uint8Array(remote.size),
					next: 0,
					stall: setTimeout(() => failLive(remote.file.fileId), LIVE_STALL_MS),
				});
				return;
			}
		}
		files.push(remote);
		if (!remote.live && remote.kind === "image" && remote.size <= AUTO_DOWNLOAD_BYTES) void download(remote.id);
	}

	/** Posts the event holds, to stop at the plan's limit before the event has to refuse. */
	const postIds = new Set<string>();

	const connection = createEventConnection({
		url,
		hostToken: link.hostToken,
		openSocket,
		onItems: (items, live) => {
			for (const item of items) postIds.add(item.id);
			for (const item of items) queue = queue.then(() => reveal(item, live)).catch(() => {});
		},
		onKeyCheck: (check) => {
			void keyPromise.then((key) => keyMatches(key, check)).then(
				(matches) => (wrongKey.value = !matches),
				() => (wrongKey.value = true),
			);
		},
		// Same queue as posts: a file's pieces wait for its post to be decrypted.
		onFrame: (frame) => {
			queue = queue.then(() => receiveFrame(frame)).catch(() => {});
		},
	});

	// Once expired, nothing posted can be downloaded any more.
	watch(
		() => connection.state.event,
		(event) => {
			if (event === "expired") {
				files.splice(0);
				sentFiles.clear();
				for (const fileId of [...incoming.keys()]) failLive(fileId);
			}
		},
		{ flush: "sync" },
	);

	return {
		state: reactive(connection.state),
		end: () => connection.end(),
		deleteEvent: () => connection.deleteEvent(),
		retryNow: () => connection.retryNow(),
		get connected() {
			return connection.state.status === "connected" && connection.state.host;
		},
		files,
		get unreadable() {
			return unreadable.value;
		},
		get wrongKey() {
			return wrongKey.value;
		},
		download,
		cancelDownload(id: string) {
			downloads.get(id)?.abort();
		},
		async send(paste, onProgress) {
			if (!this.connected || !link.hostToken) return "not-connected";
			const limits = planLimits(connection.state.plan);
			if (postIds.size >= limits.maxPosts) return "full";
			const liveFiles = connection.state.files === "live";
			const fileLimit = liveFiles ? limits.maxLiveFileSize : limits.maxFileSize;
			if (isFilePaste(paste) && Math.max(paste.file_size, paste.file_buffer.byteLength) > fileLimit) return "too-big";
			const key = await keyPromise;
			if (isFilePaste(paste) && liveFiles) return sendLive(paste, key, onProgress);
			let fields: Record<string, unknown> = { paste_type: paste.paste_type, text_content: paste.text_content };
			if (isFilePaste(paste)) {
				let refused = 0;
				const uploaded = await uploadEventFile(
					{
						eventId: eventRoute(link),
						hostToken: link.hostToken,
						key,
						data: new Uint8Array(paste.file_buffer),
						fetcher,
						onRefused: (status) => (refused = status),
					},
					onProgress,
				);
				if (!uploaded) return UPLOAD_REFUSALS[refused] ?? "failed";
				fields = {
					paste_type: paste.paste_type,
					file_name: paste.file_name,
					file_type: paste.file_type,
					file_size: paste.file_size,
					file: uploaded,
				};
				sentFiles.set(paste.id, paste);
			}
			const data = await encryptJson(key, fields);
			if (data.length > MAX_ITEM_DATA) return "too-big";
			return sendResult(await connection.post({ id: paste.id, data }));
		},
		close() {
			for (const fileId of [...incoming.keys()]) failLive(fileId);
			connection.close();
		},
	};

	/** No file storage: post the file's details, then send it in frames to who is connected now. */
	async function sendLive(paste: FilePaste, key: CryptoKey, onProgress: (bytes: number) => void = () => {}): Promise<Exclude<SendResult, "empty">> {
		const data = new Uint8Array(paste.file_buffer);
		const secrets = newFileSecrets();
		const fields = {
			paste_type: paste.paste_type,
			file_name: paste.file_name,
			file_type: paste.file_type,
			file_size: paste.file_size,
			file: { ...secrets, size: data.length, live: true },
		};
		const posted = await encryptJson(key, fields);
		if (posted.length > MAX_ITEM_DATA) return "too-big";
		sentFiles.set(paste.id, paste);
		// Frames only once the event has the post, so attendees know what they belong to.
		const outcome = sendResult(await connection.post({ id: paste.id, data: posted }));
		if (outcome !== "sent") return outcome;
		const count = liveChunkCount(data.length);
		for (let index = 0; index < count; index++) {
			const end = Math.min(data.length, (index + 1) * LIVE_CHUNK_BYTES);
			const sealed = await encryptChunk(key, secrets, index, index === count - 1, data.subarray(index * LIVE_CHUNK_BYTES, end));
			while (connection.buffered() > MAX_BUFFERED) await pause(50);
			if (!connection.sendFrame(liveFrame(secrets.fileId, index, index === count - 1, sealed))) return "failed";
			onProgress(end);
			if (frameGapMs) await pause(frameGapMs);
		}
		return "sent";
	}
}

/** Upload refusals from the event, as send results. */
const UPLOAD_REFUSALS: Partial<Record<number, SendResult & ("too-big" | "full" | "ended" | "not-allowed")>> = {
	413: "too-big",
	507: "full",
	410: "ended",
	403: "not-allowed",
};

function sendResult(outcome: PostOutcome): Exclude<SendResult, "empty" | "no-peers"> {
	return outcome === "posted" ? "sent" : outcome;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Check a file post's details. Copies only known fields. */
function readRemoteFile(id: string, fields: Record<string, unknown>, maxBytes: number, at: number): RemoteFile | null {
	const { paste_type: kind, file_name: name, file_type: mime, file_size: size, file } = fields;
	if (kind !== "image" && kind !== "file") return null;
	if (typeof name !== "string" || !name || typeof mime !== "string") return null;
	if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0 || size > maxBytes) return null;
	if (typeof file !== "object" || file === null) return null;
	const { fileId, prefix, size: fileSize, live } = file as Record<string, unknown>;
	if (typeof fileId !== "string" || !UUID.test(fileId) || fileSize !== size) return null;
	if (live !== undefined && live !== true) return null;
	if (typeof prefix !== "string" || fromBase64Url(prefix)?.length !== 8) return null;
	return {
		id,
		kind,
		name: name.slice(0, 255),
		mime: mime.slice(0, 255),
		size,
		status: "waiting",
		received: 0,
		file: { fileId, prefix, size },
		live: live === true,
		at,
	};
}
