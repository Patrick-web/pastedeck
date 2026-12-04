/**
 * Types a browser only displays (never runs as a page) when a blob URL is opened.
 * Anything else, including SVG and HTML, becomes plain bytes: a blob URL has the
 * app's origin, so a page in it could run script as Paste Deck.
 */
const DISPLAY_ONLY = new Set([
	"image/png",
	"image/jpeg",
	"image/gif",
	"image/webp",
	"image/avif",
	"image/bmp",
	"image/x-icon",
	"audio/mpeg",
	"audio/mp4",
	"audio/ogg",
	"audio/wav",
	"audio/webm",
	"audio/flac",
	"video/mp4",
	"video/webm",
	"video/ogg",
	"video/quicktime",
	"application/pdf",
]);

/** The type to give a blob made from bytes another device sent, whatever type it claimed. */
export function safeBlobType(claimed: string): string {
	return DISPLAY_ONLY.has(claimed) ? claimed : "application/octet-stream";
}
