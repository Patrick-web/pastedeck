import { safeBlobType } from "./blobType";
import { limitFileName } from "./fileName";
import type { FilePasteType, Paste, TextPasteType } from "./types";

const TEXT_TYPES: ReadonlySet<unknown> = new Set<TextPasteType>(["text", "code"]);
const FILE_TYPES: ReadonlySet<unknown> = new Set<FilePasteType>(["image", "file"]);
const MAX_ID_LENGTH = 100;
const MAX_NAME_LENGTH = 255;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Check a paste that arrived from another client and return a clean copy,
 * or null if it can't be shown safely.
 *
 * Only known fields are copied. In particular a sender can't supply a
 * `file_url`: the receiver makes its own blob URL from the bytes. The size
 * comes from the bytes too, not from what the sender claims.
 */
export function readIncomingPaste(raw: unknown, { maxBytes }: { maxBytes: number }): Paste | null {
	if (!isPlainObject(raw)) return null;
	const { id, paste_type: type } = raw;
	if (typeof id !== "string" || !id || id.length > MAX_ID_LENGTH) return null;

	if (TEXT_TYPES.has(type)) {
		if (typeof raw.text_content !== "string" || !raw.text_content) return null;
		return {
			id,
			paste_type: type as TextPasteType,
			text_content: raw.text_content,
			live_paste: true,
		};
	}

	if (FILE_TYPES.has(type)) {
		const buffer = toArrayBuffer(raw.file_buffer);
		if (!buffer || buffer.byteLength > maxBytes) return null;
		if (typeof raw.file_name !== "string" || !raw.file_name) return null;

		const fileName = limitFileName(raw.file_name, MAX_NAME_LENGTH);
		const fileType = typeof raw.file_type === "string" ? raw.file_type : "";
		// Only images the browser shows from a safe blob (blobType.ts); SVG, HEIC and the like are files.
		const isImage = type === "image" && fileType.startsWith("image/") && safeBlobType(fileType) === fileType;
		return {
			id,
			paste_type: isImage ? "image" : "file",
			text_content: fileName,
			file_name: fileName,
			file_type: fileType,
			file_size: buffer.byteLength,
			file_buffer: buffer,
			live_paste: true,
			...(typeof raw.batch_id === "string" && UUID.test(raw.batch_id) ? { batch_id: raw.batch_id } : {}),
		};
	}

	return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Object.prototype.toString.call(value) === "[object Object]";
}

// Socket.IO may hand over binary data as an ArrayBuffer or a typed array.
// Checked by tag rather than instanceof, which fails across realms.
function toArrayBuffer(value: unknown): ArrayBuffer | null {
	if (Object.prototype.toString.call(value) === "[object ArrayBuffer]") return value as ArrayBuffer;
	if (ArrayBuffer.isView(value)) {
		return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer;
	}
	return null;
}
