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

/** A file paste in the received list, with a local blob URL for its bytes. */
export interface ListedFilePaste extends FilePaste {
	file_url: string;
}

/** A paste in the received list. */
export type ListedPaste = TextPaste | ListedFilePaste;

/** The result of trying to send. */
export type SendResult = "sent" | "empty" | "not-connected" | "too-big" | "files-unavailable";

/** Where pastes are sent: the room connection (src/room/connection.ts). */
export interface PasteChannel {
	readonly connected: boolean;
	send(paste: Paste): Exclude<SendResult, "empty">;
}

/** Creates and frees object URLs. Normally URL.createObjectURL/revokeObjectURL. */
export interface ObjectUrls {
	create(blob: Blob): string;
	revoke(url: string): void;
}
