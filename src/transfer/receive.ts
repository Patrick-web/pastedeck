import type { Paste } from "../pastes/types";
import { type ControlMessage, decodeChunk, parseControl } from "./protocol";

/** Files that may be arriving from one device at the same time. */
const MAX_INCOMING = 4;

export interface Progress {
	id: string;
	name: string;
	size: number;
	received: number;
	done: boolean;
	failed: boolean;
	/** Why it failed, when known: the link to the sending device closed mid-file. */
	reason?: "disconnected";
}

/** Progress of a file arriving from another device in a room: `from` is that device's id. */
export interface IncomingProgress extends Progress {
	from: string;
}

export interface ReceiverOptions {
	/** Largest file accepted, in bytes. Bigger files are refused before any data arrives. */
	maxBytes: number;
	onPaste: (paste: Paste) => void;
	onProgress?: (progress: Progress) => void;
}

export interface Receiver {
	/** Handle one data-channel message. Anything that doesn't check out is ignored. */
	handle(data: unknown): void;
	/** The link closed: report each file still arriving as failed ("disconnected"), then forget it. */
	clear(): void;
}

interface Incoming {
	meta: Extract<ControlMessage, { type: "file-meta" }>;
	buffer: ArrayBuffer;
	bytes: Uint8Array;
	received: number;
	nextSeq: number;
}

/**
 * Rebuild pastes from data-channel messages. A file's chunks must arrive in
 * order and add up to exactly the size its file-meta announced; otherwise
 * the transfer is dropped.
 */
export function createReceiver({ maxBytes, onPaste, onProgress = () => {} }: ReceiverOptions): Receiver {
	const incoming = new Map<string, Incoming>();

	function report(transfer: Incoming, state: { done?: boolean; failed?: boolean; reason?: "disconnected" } = {}) {
		onProgress({
			id: transfer.meta.id,
			name: transfer.meta.name,
			size: transfer.meta.size,
			received: transfer.received,
			done: state.done ?? false,
			failed: state.failed ?? false,
			...(state.reason ? { reason: state.reason } : {}),
		});
	}

	function fail(transfer: Incoming) {
		incoming.delete(transfer.meta.id);
		report(transfer, { failed: true });
	}

	function handleControl(message: ControlMessage) {
		switch (message.type) {
			case "text":
			case "code":
				onPaste({ id: message.id, paste_type: message.type, text_content: message.content, live_paste: true });
				return;
			case "file-meta": {
				if (message.size > maxBytes || incoming.has(message.id) || incoming.size >= MAX_INCOMING) return;
				const buffer = new ArrayBuffer(message.size);
				const transfer: Incoming = { meta: message, buffer, bytes: new Uint8Array(buffer), received: 0, nextSeq: 0 };
				incoming.set(message.id, transfer);
				report(transfer);
				return;
			}
			case "file-end": {
				const transfer = incoming.get(message.id);
				if (!transfer) return;
				if (transfer.received !== transfer.meta.size) return fail(transfer);
				incoming.delete(message.id);
				report(transfer, { done: true });
				const { meta } = transfer;
				onPaste({
					id: meta.id,
					paste_type: meta.kind,
					text_content: "",
					file_name: meta.name,
					file_type: meta.mime,
					file_size: meta.size,
					file_buffer: transfer.buffer,
					live_paste: true,
				});
				return;
			}
		}
	}

	function handleChunk(frame: ArrayBuffer) {
		const chunk = decodeChunk(frame);
		if (!chunk) return;
		const transfer = incoming.get(chunk.id);
		if (!transfer) return;
		if (chunk.seq !== transfer.nextSeq || transfer.received + chunk.data.byteLength > transfer.meta.size) {
			return fail(transfer);
		}
		transfer.bytes.set(new Uint8Array(chunk.data), transfer.received);
		transfer.received += chunk.data.byteLength;
		transfer.nextSeq++;
		report(transfer);
	}

	return {
		handle(data) {
			if (typeof data === "string") {
				const message = parseControl(data);
				if (message) handleControl(message);
			} else if (data instanceof ArrayBuffer) {
				handleChunk(data);
			}
		},
		clear() {
			const cut = [...incoming.values()];
			incoming.clear();
			for (const transfer of cut) report(transfer, { failed: true, reason: "disconnected" });
		},
	};
}
