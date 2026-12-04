/**
 * Messages on a WebRTC data channel between two devices (docs/code-review.md §4).
 *
 * Control messages are JSON strings. File contents go as binary frames:
 *
 *   [16 bytes transfer id (UUID)] [4 bytes sequence number, big-endian] [up to 64 KB of data]
 *
 * The receiver checks everything before using it.
 */

/** Bytes of file data per chunk. */
export const CHUNK_BYTES = 64 * 1024;

/**
 * Largest control message, in bytes. Browsers can drop data-channel
 * messages over 256 KB, so text pastes must fit in this.
 */
export const MAX_CONTROL_BYTES = 200 * 1024;

const HEADER_BYTES = 20;
const MAX_NAME_LENGTH = 255;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Why a receiver didn't take a paste: over its size limit, too many files
 * arriving, it didn't check out, or the person there cancelled it.
 */
export type RefusalReason = "too-big" | "busy" | "invalid" | "cancelled";
const REFUSAL_REASONS: readonly RefusalReason[] = ["too-big", "busy", "invalid", "cancelled"];

export type ControlMessage =
	| { id: string; type: "text" | "code"; content: string }
	| {
			id: string;
			type: "file-meta";
			kind: "image" | "file";
			name: string;
			mime: string;
			size: number;
			chunks: number;
			/** Files sent together share this UUID. */
			batch?: string;
	  }
	| { id: string; type: "file-end" }
	/** Sender → receiver: stop, the sender cancelled this file. */
	| { id: string; type: "cancel" }
	/** Receiver → sender: the paste arrived and was accepted. */
	| { id: string; type: "ack" }
	/** Receiver → sender: the paste wasn't taken, and why. */
	| { id: string; type: "refused"; reason: RefusalReason };

/** The receiver's answer about one paste. */
export type Answer = { type: "ack" } | { type: "refused"; reason: RefusalReason };

export interface Chunk {
	id: string;
	seq: number;
	data: ArrayBuffer;
}

/** How many chunks a file of this many bytes is sent in. */
export function chunkCount(size: number): number {
	return Math.ceil(size / CHUNK_BYTES);
}

export function encodeChunk(id: string, seq: number, data: Uint8Array): ArrayBuffer {
	const frame = new Uint8Array(HEADER_BYTES + data.byteLength);
	frame.set(uuidToBytes(id), 0);
	new DataView(frame.buffer).setUint32(16, seq);
	frame.set(data, HEADER_BYTES);
	return frame.buffer;
}

/** Read a binary frame, or null if it isn't a valid chunk. */
export function decodeChunk(frame: ArrayBuffer): Chunk | null {
	if (frame.byteLength <= HEADER_BYTES || frame.byteLength > HEADER_BYTES + CHUNK_BYTES) return null;
	const id = bytesToUuid(new Uint8Array(frame, 0, 16));
	if (!UUID.test(id)) return null;
	const seq = new DataView(frame).getUint32(16);
	return { id, seq, data: frame.slice(HEADER_BYTES) };
}

/** Read a JSON control message, or null if it isn't one. Copies only known fields. */
export function parseControl(raw: string): ControlMessage | null {
	if (raw.length > MAX_CONTROL_BYTES) return null;
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return null;
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
	const v = value as Record<string, unknown>;
	if (typeof v.id !== "string" || !UUID.test(v.id)) return null;
	const id = v.id;

	switch (v.type) {
		case "text":
		case "code":
			if (typeof v.content !== "string" || !v.content) return null;
			return { id, type: v.type, content: v.content };
		case "file-meta": {
			const { kind, name, mime, size, chunks, batch } = v;
			if (batch !== undefined && (typeof batch !== "string" || !UUID.test(batch))) return null;
			if (kind !== "image" && kind !== "file") return null;
			if (typeof name !== "string" || !name || name.length > MAX_NAME_LENGTH) return null;
			if (typeof mime !== "string" || mime.length > MAX_NAME_LENGTH) return null;
			if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) return null;
			if (chunks !== chunkCount(size)) return null;
			return { id, type: "file-meta", kind, name, mime, size, chunks, ...(batch !== undefined ? { batch } : {}) };
		}
		case "file-end":
			return { id, type: "file-end" };
		case "ack":
			return { id, type: "ack" };
		case "cancel":
			return { id, type: "cancel" };
		case "refused":
			if (!REFUSAL_REASONS.includes(v.reason as RefusalReason)) return null;
			return { id, type: "refused", reason: v.reason as RefusalReason };
		default:
			return null;
	}
}

function uuidToBytes(id: string): Uint8Array {
	const hex = id.replaceAll("-", "");
	const bytes = new Uint8Array(16);
	for (let i = 0; i < 16; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return bytes;
}

function bytesToUuid(bytes: Uint8Array): string {
	const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
