/** Text-based paste types. */
export type TextPasteType = "text" | "code";

/** Paste types that carry a file's bytes. */
export type FilePasteType = "image" | "file";

export type PasteType = TextPasteType | FilePasteType;

interface PasteBase {
	/** Made by the sender with crypto.randomUUID(). */
	id: string;
	live_paste: true;
}

export interface TextPaste extends PasteBase {
	paste_type: TextPasteType;
	text_content: string;
}

export interface FilePaste extends PasteBase {
	paste_type: FilePasteType;
	/** The file name, kept for display and older clients. */
	text_content: string;
	file_name: string;
	file_type: string;
	/** Size in bytes. */
	file_size: number;
	file_buffer: ArrayBuffer;
}

/** A paste as sent between clients. */
export type Paste = TextPaste | FilePaste;

export function isFilePaste(paste: Paste): paste is FilePaste {
	return paste.paste_type === "image" || paste.paste_type === "file";
}

/** A file paste in the received list, with a local blob URL for its bytes. */
export interface ListedFilePaste extends FilePaste {
	file_url: string;
}

/** A paste in the received list. */
export type ListedPaste = TextPaste | ListedFilePaste;

/** The result of trying to send. */
/** "full": the event has no room for more posts or files (event mode). */
export type SendResult =
	| "sent"
	| "empty"
	| "not-connected"
	| "no-peers"
	| "too-big"
	| "full"
	| "failed"
	/** Events: the event has ended, so nothing more can be posted. */
	| "ended"
	/** Events: posting too fast. */
	| "rate-limited"
	/** Events: the event didn't accept this host link. */
	| "not-allowed";

/** Where one paste is, for one device: being sent, all of it sent, or the link failed. */
export type PeerSendState = "sending" | "sent" | "failed";

export interface SendOptions {
	/** Send only to this device id. The result is "no-peers" if it isn't connected. */
	to?: string;
	/**
	 * Progress for each device: "sending" with 0 when it starts, then the bytes
	 * handed to its connection; finally "sent" (bytes = the paste's size) or "failed".
	 */
	onPeerProgress?: (peerId: string, bytes: number, state: PeerSendState) => void;
}

/** Where pastes are sent: the room connection (src/room/connection.ts). */
export interface PasteChannel {
	readonly connected: boolean;
	/** `onProgress` gets the bytes sent so far (averaged over the devices). */
	send(
		paste: Paste,
		onProgress?: (bytesSent: number) => void,
		options?: SendOptions,
	): Promise<Exclude<SendResult, "empty">>;
}

/** A paste's size in bytes: a file's size, or a text's UTF-8 length. */
export function pasteBytes(paste: Paste): number {
	return isFilePaste(paste) ? paste.file_size : new TextEncoder().encode(paste.text_content).length;
}

/** Creates and frees object URLs. Normally URL.createObjectURL/revokeObjectURL. */
export interface ObjectUrls {
	create(blob: Blob): string;
	revoke(url: string): void;
}
