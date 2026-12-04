const KIND_BY_EXTENSION = {
	doc: "doc",
	docx: "doc",
	xls: "spreadsheet",
	xlsx: "spreadsheet",
	pdf: "pdf",
	zip: "zip",
	apk: "apk",
};

// Kinds that can be told from the start of the MIME type, checked in order.
const KIND_BY_MIME_PREFIX = [
	["audio/", "audio"],
	["video/", "video"],
	["image/", "image"],
	["text/", "text"],
];

/**
 * Work out what kind of file this is, for picking an icon.
 * The extension wins; the MIME type is the fallback.
 */
export function fileKind(name = "", mime = "") {
	const dot = name.lastIndexOf(".");
	const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
	if (KIND_BY_EXTENSION[extension]) return KIND_BY_EXTENSION[extension];

	const match = KIND_BY_MIME_PREFIX.find(([prefix]) => mime.startsWith(prefix));
	return match ? match[1] : "unknown";
}
