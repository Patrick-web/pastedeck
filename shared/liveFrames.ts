/**
 * Live event files (when the event has no file storage): the host's browser
 * sends the encrypted file over the event's WebSocket in binary frames, and
 * the event passes each frame to the attendees connected right now. Nothing
 * is stored.
 *
 * Frame: 16-byte file id (UUID) | 4-byte chunk index (big-endian) | 1-byte
 * flags (1 = last chunk) | the sealed chunk (AES-GCM, src/events/fileCrypto.ts).
 */

/** Plain bytes per live chunk. Small, so frames stay well under WebSocket limits and progress is smooth. */
export const LIVE_CHUNK_BYTES = 64 * 1024;
const TAG_BYTES = 16;
export const LIVE_FRAME_HEADER = 16 + 4 + 1;
export const MAX_LIVE_FRAME = LIVE_FRAME_HEADER + LIVE_CHUNK_BYTES + TAG_BYTES;

export interface LiveFrame {
	fileId: string;
	index: number;
	last: boolean;
	sealed: Uint8Array;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Chunks in a live file of this size (at least one, so an empty file still has a last chunk). */
export function liveChunkCount(size: number): number {
	return Math.max(1, Math.ceil(size / LIVE_CHUNK_BYTES));
}

export function liveFrame(fileId: string, index: number, last: boolean, sealed: Uint8Array): Uint8Array<ArrayBuffer> {
	const frame = new Uint8Array(LIVE_FRAME_HEADER + sealed.length);
	const hex = fileId.replaceAll("-", "");
	for (let i = 0; i < 16; i++) frame[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	new DataView(frame.buffer).setUint32(16, index);
	frame[20] = last ? 1 : 0;
	frame.set(sealed, LIVE_FRAME_HEADER);
	return frame;
}

/** Read a frame; null if it isn't one. */
export function parseLiveFrame(data: ArrayBuffer): LiveFrame | null {
	if (data.byteLength < LIVE_FRAME_HEADER + TAG_BYTES || data.byteLength > MAX_LIVE_FRAME) return null;
	const bytes = new Uint8Array(data);
	const hex = [...bytes.subarray(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
	const fileId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	const flags = bytes[20];
	if (!UUID.test(fileId) || (flags !== 0 && flags !== 1)) return null;
	return {
		fileId,
		index: new DataView(data).getUint32(16),
		last: flags === 1,
		sealed: bytes.slice(LIVE_FRAME_HEADER),
	};
}
