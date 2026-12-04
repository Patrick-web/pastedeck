import type { Paste } from "../pastes/types";
import { type Answer, type ControlMessage, decodeChunk, parseControl, type RefusalReason } from "./protocol";

/** Files that may be arriving from one device at the same time. */
const MAX_INCOMING = 4;

export interface Progress {
	id: string;
	name: string;
	size: number;
	received: number;
	done: boolean;
	failed: boolean;
	/** Files sent together share this id. */
	batch?: string;
	/**
	 * Why it failed, when known: the link to the sending device closed
	 * mid-file, someone cancelled it, or this page was put away (suspended).
	 */
	reason?: "disconnected" | "cancelled" | "suspended";
}

/** Progress of a file arriving from another device in a room: `from` is that device's id. */
export interface IncomingProgress extends Progress {
	from: string;
}

export interface ReceiverOptions {
	/** Largest file accepted, in bytes. Bigger files are refused before any data arrives. */
	maxBytes: number;
	/** A paste arrived. Return false if the app won't take it (it didn't check out); the sender is told. */
	onPaste: (paste: Paste) => boolean | void;
	onProgress?: (progress: Progress) => void;
	/** Send an answer back to the sending device: "ack" once a paste is in, or "refused" with a reason. */
	reply?: (message: ControlMessage) => void;
	/** The other device answered about a paste this device sent it. */
	onAnswer?: (id: string, answer: Answer) => void;
}

export interface Receiver {
	/** Handle one data-channel message. Anything that doesn't check out is ignored. */
	handle(data: unknown): void;
	/** The link closed: report each file still arriving as failed ("disconnected"), then forget it. */
	clear(): void;
	/** Stop a file that is arriving and tell the sender ("refused", "cancelled"). False if no such file is arriving. */
	cancel(id: string, reason?: "cancelled" | "suspended"): boolean;
	/** Stop every file arriving, as `cancel` does. */
	cancelAll(reason?: "cancelled" | "suspended"): void;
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
export function createReceiver({
	maxBytes,
	onPaste,
	onProgress = () => {},
	reply = () => {},
	onAnswer = () => {},
}: ReceiverOptions): Receiver {
	const incoming = new Map<string, Incoming>();

	const refuse = (id: string, reason: RefusalReason) => reply({ id, type: "refused", reason });

	/** Hand a finished paste to the app and tell the sender whether it was taken. */
	function deliver(paste: Paste) {
		if (onPaste(paste) === false) refuse(paste.id, "invalid");
		else reply({ id: paste.id, type: "ack" });
	}

	function report(transfer: Incoming, state: { done?: boolean; failed?: boolean; reason?: Progress["reason"] } = {}) {
		onProgress({
			id: transfer.meta.id,
			name: transfer.meta.name,
			size: transfer.meta.size,
			received: transfer.received,
			done: state.done ?? false,
			failed: state.failed ?? false,
			...(transfer.meta.batch ? { batch: transfer.meta.batch } : {}),
			...(state.reason ? { reason: state.reason } : {}),
		});
	}

	function fail(transfer: Incoming) {
		incoming.delete(transfer.meta.id);
		report(transfer, { failed: true });
		refuse(transfer.meta.id, "invalid");
	}

	function handleControl(message: ControlMessage) {
		switch (message.type) {
			case "ack":
				onAnswer(message.id, { type: "ack" });
				return;
			case "cancel": {
				const transfer = incoming.get(message.id);
				if (!transfer) return;
				incoming.delete(message.id);
				report(transfer, { failed: true, reason: "cancelled" });
				return;
			}
			case "refused":
				onAnswer(message.id, { type: "refused", reason: message.reason });
				return;
			case "text":
			case "code":
				deliver({ id: message.id, paste_type: message.type, text_content: message.content, live_paste: true });
				return;
			case "file-meta": {
				if (incoming.has(message.id)) return;
				if (message.size > maxBytes) return refuse(message.id, "too-big");
				if (incoming.size >= MAX_INCOMING) return refuse(message.id, "busy");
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
				deliver({
					id: meta.id,
					paste_type: meta.kind,
					text_content: "",
					file_name: meta.name,
					file_type: meta.mime,
					file_size: meta.size,
					file_buffer: transfer.buffer,
					live_paste: true,
					...(meta.batch ? { batch_id: meta.batch } : {}),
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
		cancel(id, reason = "cancelled") {
			const transfer = incoming.get(id);
			if (!transfer) return false;
			incoming.delete(id);
			report(transfer, { failed: true, reason });
			refuse(id, "cancelled");
			return true;
		},
		cancelAll(reason = "cancelled") {
			for (const id of [...incoming.keys()]) this.cancel(id, reason);
		},
		clear() {
			const cut = [...incoming.values()];
			incoming.clear();
			for (const transfer of cut) report(transfer, { failed: true, reason: "disconnected" });
		},
	};
}
