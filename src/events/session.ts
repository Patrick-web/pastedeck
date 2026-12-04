import { reactive, watch } from "vue";
import { type EventItem, MAX_ITEM_DATA } from "../../shared/eventMessages";
import { readIncomingPaste } from "../pastes/incoming";
import { isFilePaste, type Paste, type PasteChannel } from "../pastes/types";
import type { RoomSocket } from "../room/connection";
import { createEventConnection, type EventConnectionState } from "./connection";
import { fromBase64Url } from "../../shared/eventIds";
import { planLimits } from "../../shared/plans";
import { decryptJson, encryptJson, importEventKey } from "./crypto";
import { downloadEventFile } from "./download";
import type { EventLink } from "./links";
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
	status: "waiting" | "downloading" | "failed";
	/** Bytes downloaded so far. */
	received: number;
	/** Where to find it and how to decrypt it. */
	file: UploadedFile;
}

export interface EventSession extends PasteChannel {
	readonly state: EventConnectionState;
	/** Posted files not downloaded yet, oldest first. */
	readonly files: RemoteFile[];
	/** Download and decrypt a posted file; it then arrives through onPaste. */
	download(id: string): Promise<void>;
	/** Host: end the event (deleted after the retention period). */
	end(): boolean;
	/** Host: delete everything now. */
	deleteEvent(): boolean;
	close(): void;
}

export interface EventSessionOptions {
	url: string;
	link: EventLink;
	/** Largest file accepted, in bytes. */
	maxBytes: number;
	/** A post decrypted and checked, ready to show. */
	onPaste: (paste: Paste) => void;
	openSocket?: (url: string) => RoomSocket;
	fetcher?: Fetch;
}

/**
 * An event, as a PasteChannel: the host's uploaders send through it like
 * they send to a room, and every post (history and new) comes back
 * decrypted and checked through onPaste.
 */
export function createEventSession({ url, link, maxBytes, onPaste, openSocket, fetcher }: EventSessionOptions): EventSession {
	const keyPromise = importEventKey(link.key);
	const files = reactive<RemoteFile[]>([]);
	/** Files this device posted, shown from memory when the event echoes them back. */
	const sentFiles = new Map<string, Paste>();

	function show(raw: Record<string, unknown>) {
		// Never show a post without checking it, as with anything from another device.
		const paste = readIncomingPaste({ ...raw, live_paste: true }, { maxBytes });
		if (paste) onPaste(paste);
	}

	async function download(id: string) {
		const remote = files.find((f) => f.id === id);
		if (!remote || remote.status === "downloading") return;
		remote.status = "downloading";
		const bytes = await downloadEventFile(
			{ eventId: link.eventId, key: await keyPromise, file: remote.file, fetcher },
			(received) => (remote.received = received),
		);
		if (!bytes) {
			remote.status = "failed";
			return;
		}
		files.splice(files.indexOf(remote), 1);
		show({
			id,
			paste_type: remote.kind,
			text_content: remote.name,
			file_name: remote.name,
			file_type: remote.mime,
			file_size: remote.size,
			file_buffer: bytes.buffer,
		});
	}
	// Decrypting is async: chain it so posts are shown in the order they arrived.
	let queue = Promise.resolve();

	async function reveal(item: EventItem) {
		const value = await decryptJson(await keyPromise, item.data);
		if (typeof value !== "object" || value === null || Array.isArray(value)) return;
		const fields = value as Record<string, unknown>;
		if (fields.paste_type !== "image" && fields.paste_type !== "file") {
			show({ ...fields, id: item.id });
			return;
		}
		const mine = sentFiles.get(item.id);
		if (mine) {
			sentFiles.delete(item.id);
			show({ ...mine });
			return;
		}
		const remote = readRemoteFile(item.id, fields, maxBytes);
		if (!remote || files.some((f) => f.id === remote.id)) return;
		files.push(remote);
		if (remote.kind === "image" && remote.size <= AUTO_DOWNLOAD_BYTES) void download(remote.id);
	}

	/** Posts the event holds, to stop at the plan's limit before the event has to refuse. */
	const postIds = new Set<string>();

	const connection = createEventConnection({
		url,
		hostToken: link.hostToken,
		openSocket,
		onItems: (items) => {
			for (const item of items) postIds.add(item.id);
			for (const item of items) queue = queue.then(() => reveal(item)).catch(() => {});
		},
	});

	// Once expired, nothing posted can be downloaded any more.
	watch(
		() => connection.state.event,
		(event) => {
			if (event === "expired") {
				files.splice(0);
				sentFiles.clear();
			}
		},
		{ flush: "sync" },
	);

	return {
		state: reactive(connection.state),
		end: () => connection.end(),
		deleteEvent: () => connection.deleteEvent(),
		get connected() {
			return connection.state.status === "connected" && connection.state.host;
		},
		files,
		download,
		async send(paste, onProgress) {
			if (!this.connected || !link.hostToken) return "not-connected";
			const limits = planLimits(connection.state.plan);
			if (postIds.size >= limits.maxPosts) return "full";
			if (isFilePaste(paste) && Math.max(paste.file_size, paste.file_buffer.byteLength) > limits.maxFileSize) return "too-big";
			const key = await keyPromise;
			let fields: Record<string, unknown> = { paste_type: paste.paste_type, text_content: paste.text_content };
			if (isFilePaste(paste)) {
				let refused = 0;
				const uploaded = await uploadEventFile(
					{
						eventId: link.eventId,
						hostToken: link.hostToken,
						key,
						data: new Uint8Array(paste.file_buffer),
						fetcher,
						onRefused: (status) => (refused = status),
					},
					onProgress,
				);
				if (!uploaded) return refused === 413 ? "too-big" : refused === 507 ? "full" : "failed";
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
			return connection.post({ id: paste.id, data }) ? "sent" : "not-connected";
		},
		close() {
			connection.close();
		},
	};
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Check a file post's details. Copies only known fields. */
function readRemoteFile(id: string, fields: Record<string, unknown>, maxBytes: number): RemoteFile | null {
	const { paste_type: kind, file_name: name, file_type: mime, file_size: size, file } = fields;
	if (kind !== "image" && kind !== "file") return null;
	if (typeof name !== "string" || !name || typeof mime !== "string") return null;
	if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0 || size > maxBytes) return null;
	if (typeof file !== "object" || file === null) return null;
	const { fileId, prefix, size: fileSize } = file as Record<string, unknown>;
	if (typeof fileId !== "string" || !UUID.test(fileId) || fileSize !== size) return null;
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
	};
}
