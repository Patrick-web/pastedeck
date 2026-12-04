import { isFilePaste, type Paste, type TextPaste } from "../pastes/types";
import type { DataChannelLike } from "./channel";
import { CHUNK_BYTES, chunkCount, encodeChunk, MAX_CONTROL_BYTES } from "./protocol";

/** Stop sending while more than this many bytes are waiting in the channel. */
const HIGH_WATER = 1024 * 1024;

/** True if a text paste fits in one data-channel message. */
export function fitsInMessage(paste: Paste): boolean {
	if (isFilePaste(paste)) return true;
	return new TextEncoder().encode(textMessage(paste)).length <= MAX_CONTROL_BYTES;
}

/**
 * Send one paste over an open data channel. Files go in 64 KB chunks, and
 * sending pauses whenever the channel's buffer passes `highWater`, so a big
 * file never sits in memory twice. `onProgress` gets the bytes sent so far.
 * Rejects if the channel closes part way.
 */
export async function sendOverChannel(
	channel: DataChannelLike,
	paste: Paste,
	onProgress: (bytesSent: number) => void = () => {},
	{ highWater = HIGH_WATER, signal }: { highWater?: number; /** Aborting stops a file and tells the receiver. */ signal?: AbortSignal } = {},
): Promise<void> {
	if (!isFilePaste(paste)) {
		channel.send(textMessage(paste));
		return;
	}

	const bytes = new Uint8Array(paste.file_buffer);
	channel.bufferedAmountLowThreshold = highWater / 2;
	channel.send(
		JSON.stringify({
			id: paste.id,
			type: "file-meta",
			kind: paste.paste_type,
			name: paste.file_name,
			mime: paste.file_type,
			size: bytes.byteLength,
			chunks: chunkCount(bytes.byteLength),
			...(paste.batch_id ? { batch: paste.batch_id } : {}),
		}),
	);
	const stopIfCancelled = () => {
		if (!signal?.aborted) return;
		if (channel.readyState === "open") channel.send(JSON.stringify({ id: paste.id, type: "cancel" }));
		throw new Error("Cancelled");
	};
	for (let seq = 0; seq * CHUNK_BYTES < bytes.byteLength; seq++) {
		stopIfCancelled();
		if (channel.bufferedAmount > highWater) await drained(channel, signal);
		stopIfCancelled();
		const end = Math.min((seq + 1) * CHUNK_BYTES, bytes.byteLength);
		channel.send(encodeChunk(paste.id, seq, bytes.subarray(seq * CHUNK_BYTES, end)));
		onProgress(end);
	}
	channel.send(JSON.stringify({ id: paste.id, type: "file-end" }));
}

function textMessage(paste: TextPaste): string {
	return JSON.stringify({ id: paste.id, type: paste.paste_type, content: paste.text_content });
}

/** Resolves when the channel's buffer has drained, or sending is cancelled; rejects if it closes first. */
function drained(channel: DataChannelLike, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const done = () => {
			channel.removeEventListener("bufferedamountlow", onLow);
			channel.removeEventListener("close", onClose);
			signal?.removeEventListener("abort", onLow);
		};
		signal?.addEventListener("abort", () => onLow(), { once: true });
		const onLow = () => {
			done();
			resolve();
		};
		const onClose = () => {
			done();
			reject(new Error("The connection closed while sending"));
		};
		channel.addEventListener("bufferedamountlow", onLow);
		channel.addEventListener("close", onClose);
	});
}
