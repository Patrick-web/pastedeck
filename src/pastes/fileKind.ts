/**
 * What kind of file something is, for its icon and preview: from the file name's
 * extension first (a sender's MIME type is often generic or missing), then the MIME type.
 * Only for display; it never decides how bytes are opened (that's `safeBlobType`).
 */
export type FileKind =
	| "image"
	| "video"
	| "audio"
	| "pdf"
	| "text"
	| "markdown"
	| "code"
	| "sheet"
	| "doc"
	| "slides"
	| "archive"
	| "font"
	| "app"
	| "other";

const BY_EXT: Record<string, FileKind> = {};
function add(kind: FileKind, exts: string) {
	for (const e of exts.split(" ")) BY_EXT[e] = kind;
}
add("image", "png jpg jpeg gif webp avif bmp ico svg heic heif tif tiff");
add("video", "mp4 m4v webm mov mkv avi ogv");
add("audio", "mp3 m4a aac ogg oga opus wav flac weba");
add("pdf", "pdf");
add("text", "txt log rtf");
add("markdown", "md markdown");
add(
	"code",
	"js mjs cjs ts tsx jsx vue py rb go rs java kt swift c h cpp hpp cs php sh bash zsh ps1 json yaml yml toml ini xml html htm css scss sql lua dart r",
);
add("sheet", "csv tsv xls xlsx ods numbers");
add("doc", "doc docx odt pages epub");
add("slides", "ppt pptx odp key");
add("archive", "zip rar 7z tar gz tgz bz2 xz zst");
add("font", "ttf otf woff woff2");
add("app", "apk aab ipa exe msi dmg pkg deb rpm appimage iso");

/** The extension, lower case, without the dot ("" when there is none). */
function extOf(name: string): string {
	const dot = name.lastIndexOf(".");
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function byMime(mime: string): FileKind {
	const m = mime.toLowerCase();
	if (m.startsWith("image/")) return "image";
	if (m.startsWith("video/")) return "video";
	if (m.startsWith("audio/")) return "audio";
	if (m === "application/pdf") return "pdf";
	if (m === "text/markdown") return "markdown";
	if (m === "text/csv" || m === "text/tab-separated-values") return "sheet";
	if (m === "application/json" || m === "application/xml" || m.startsWith("text/x-")) return "code";
	if (m.startsWith("text/")) return "text";
	if (m.startsWith("font/")) return "font";
	if (m === "application/zip" || m === "application/gzip" || m === "application/x-tar") return "archive";
	return "other";
}

export function fileKind(name: string, mime: string): FileKind {
	return BY_EXT[extOf(name)] ?? byMime(mime);
}

/** The icon (icons.ts) for each kind. */
export const FILE_ICON = {
	image: "image",
	video: "fileVideo",
	audio: "fileAudio",
	pdf: "filePdf",
	text: "file",
	markdown: "fileDoc",
	code: "fileCode",
	sheet: "fileSheet",
	doc: "fileDoc",
	slides: "fileSlides",
	archive: "fileArchive",
	font: "fileFont",
	app: "fileApp",
	other: "file",
} as const satisfies Record<FileKind, string>;

/** The icon name for a file, from its name and MIME type. */
export function fileIcon(name: string, mime: string): (typeof FILE_ICON)[FileKind] {
	return FILE_ICON[fileKind(name, mime)];
}
