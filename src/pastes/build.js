/**
 * Build a text or code paste. Returns { paste } or { error: "empty" }.
 */
export function buildTextPaste(type, text) {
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
export async function buildFilePaste(type, file) {
	return {
		id: crypto.randomUUID(),
		paste_type: type,
		text_content: file.name,
		file_name: file.name,
		file_type: file.type,
		file_size: file.size,
		file_buffer: await file.arrayBuffer(),
		live_paste: true,
	};
}
