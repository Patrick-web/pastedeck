/** Pure helpers behind the file previews (FilePreview.vue). */

/** A CSV or TSV file's first rows. Quoted fields may hold the separator, "" and new lines. */
export function parseTable(text: string, sep: string, maxRows: number): { rows: string[][]; more: boolean } {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	let i = 0;
	const endRow = () => {
		row.push(field);
		field = "";
		if (row.length > 1 || row[0] !== "") rows.push(row);
		row = [];
	};
	for (; i < text.length; i++) {
		const ch = text[i]!;
		if (quoted) {
			if (ch === '"' && text[i + 1] === '"') {
				field += '"';
				i++;
			} else if (ch === '"') quoted = false;
			else field += ch;
		} else if (ch === '"' && field === "") quoted = true;
		else if (ch === sep) {
			row.push(field);
			field = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && text[i + 1] === "\n") i++;
			endRow();
			if (rows.length > maxRows) break;
		} else field += ch;
	}
	if (i >= text.length && (field !== "" || row.length)) endRow();
	const more = rows.length > maxRows || i < text.length - 1;
	return { rows: rows.slice(0, maxRows), more };
}

/** The first `n` lines of a text, and whether it had more. */
export function firstLines(text: string, n: number): { text: string; more: boolean } {
	const lines = text.split("\n");
	return { text: lines.slice(0, n).join("\n"), more: lines.length > n };
}

/** The loudest sample (0–1) in each of `bars` equal slices: the shape of a waveform. */
export function peaks(samples: Float32Array, bars: number): number[] {
	const size = Math.max(1, Math.floor(samples.length / bars));
	const out: number[] = [];
	for (let b = 0; b < bars; b++) {
		let max = 0;
		for (let i = b * size; i < Math.min(samples.length, (b + 1) * size); i++) max = Math.max(max, Math.abs(samples[i]!));
		out.push(Math.round(Math.min(1, max) * 100) / 100);
	}
	return out;
}

/**
 * The files in a zip, from its central directory (read from the end of the blob, so a big zip
 * isn't read whole). Folders are skipped; null if it isn't a zip this can read (or is zip64).
 */
export async function zipEntries(blob: Blob, max: number): Promise<{ files: Array<{ name: string; size: number }>; total: number } | null> {
	const tailLen = Math.min(blob.size, 22 + 0xffff);
	const tail = new DataView(await blob.slice(blob.size - tailLen).arrayBuffer());
	let end = -1;
	for (let i = tail.byteLength - 22; i >= 0; i--) {
		if (tail.getUint32(i, true) === 0x06054b50) {
			end = i;
			break;
		}
	}
	if (end < 0) return null;
	const count = tail.getUint16(end + 10, true);
	const dirSize = tail.getUint32(end + 12, true);
	const dirAt = tail.getUint32(end + 16, true);
	if (dirAt === 0xffffffff || dirAt + dirSize > blob.size) return null;
	const dir = new DataView(await blob.slice(dirAt, dirAt + dirSize).arrayBuffer());
	const names = new TextDecoder();
	const files: Array<{ name: string; size: number }> = [];
	let total = 0;
	let at = 0;
	for (let n = 0; n < count && at + 46 <= dir.byteLength; n++) {
		if (dir.getUint32(at, true) !== 0x02014b50) return null;
		const size = dir.getUint32(at + 24, true);
		const nameLen = dir.getUint16(at + 28, true);
		const skip = dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
		const name = names.decode(new Uint8Array(dir.buffer, dir.byteOffset + at + 46, nameLen));
		at += 46 + nameLen + skip;
		if (name.endsWith("/")) continue;
		total++;
		if (files.length < max) files.push({ name, size });
	}
	return { files, total };
}

/** A PDF page in the preview is never narrower than this, in CSS px. */
export const PAGE_MIN = 140;
/** The width of each page when a short PDF doesn't fill the card. */
export const PAGE_USUAL = 160;
/** The space between pages. */
export const PAGE_GAP = 8;

/**
 * How many pages of a PDF the preview shows in its `width`, and how wide each is: as many as
 * fit at PAGE_MIN or more, stretched to fill the row. A PDF with fewer pages than that shows
 * them all at PAGE_USUAL, `few`, so the row can be centred. An unmeasured width (0) shows one.
 */
export function pagesThatFit(width: number, pages: number): { count: number; width: number; few: boolean } {
	const fits = Math.max(1, Math.floor((width + PAGE_GAP) / (PAGE_MIN + PAGE_GAP)));
	if (pages < fits) return { count: Math.max(1, pages), width: Math.min(PAGE_USUAL, width), few: true };
	if (width <= 0) return { count: 1, width: PAGE_USUAL, few: false };
	return { count: fits, width: Math.floor((width - PAGE_GAP * (fits - 1)) / fits), few: false };
}
