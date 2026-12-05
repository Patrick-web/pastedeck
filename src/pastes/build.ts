import { limitFileName } from "./fileName";
import type { FilePaste, FilePasteType, TextPaste, TextPasteType } from "./types";

/** The longest file name the other side accepts (transfer/protocol.ts). */
const MAX_FILE_NAME = 255;

export type BuildTextResult = { paste: TextPaste; error?: undefined } | { paste?: undefined; error: "empty" };

/**
 * Build a text or code paste. Returns { paste } or { error: "empty" }.
 */
export function buildTextPaste(type: TextPasteType, text: string): BuildTextResult {
	if (!text || !text.trim()) return { error: "empty" };
	return {
		paste: {
			id: crypto.randomUUID(),
			paste_type: type,
			text_content: text,
			live_paste: true,
		},
	};
}

/**
 * Build an image or file paste from a File, reading its bytes.
 * `file_size` is in bytes; the receiver formats it for display.
 */
export async function buildFilePaste(type: FilePasteType, file: File): Promise<FilePaste> {
	return {
		id: crypto.randomUUID(),
		paste_type: type,
		text_content: limitFileName(file.name, MAX_FILE_NAME),
		file_name: limitFileName(file.name, MAX_FILE_NAME),
		file_type: file.type,
		file_size: file.size,
		file_buffer: await file.arrayBuffer(),
		live_paste: true,
	};
}
