/** Code points, so an emoji or other pair is never split in two. */
const chars = (s: string) => Array.from(s);

/** Where a name's extension starts (".pdf"), or -1. A short tail only, so "v1.2 notes" has none. */
function extensionAt(name: string): number {
	const dot = name.lastIndexOf(".");
	return dot > 0 && name.length - dot <= 10 ? dot : -1;
}

/**
 * Shorten a file name to at most `max` UTF-16 units (the 255 that names may have on the wire),
 * keeping the extension, so a saved file still opens with the right app.
 */
export function limitFileName(name: string, max: number): string {
	if (name.length <= max) return name;
	const dot = extensionAt(name);
	const ext = dot < 0 ? "" : name.slice(dot);
	let head = "";
	for (const c of chars(dot < 0 ? name : name.slice(0, dot))) {
		if (head.length + c.length + ext.length > max) break;
		head += c;
	}
	return head + ext;
}

/**
 * A long file name for display: its start, "…", and its end, where names that differ
 * (v11, v12, final) usually do. At most `max` characters.
 */
export function middleOfName(name: string, max: number): string {
	const all = chars(name);
	if (all.length <= max) return name;
	const dot = extensionAt(name);
	const tailLength = Math.min(max - 8, dot < 0 ? 10 : chars(name.slice(dot)).length + 6);
	const tail = all.slice(all.length - tailLength).join("");
	return `${all.slice(0, max - tailLength - 1).join("")}…${tail}`;
}
