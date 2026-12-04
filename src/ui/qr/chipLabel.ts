/**
 * The silkscreen under a QR chip, read from what the code encodes, so callers needn't say:
 * a host link (event id, key and host token) is private, a room link joins by four words,
 * anything else (an attendee link) is a join code.
 */
export function chipLabel(value: string): string {
	const hash = value.split("#")[1] ?? "";
	const event = /^event=([^&]*)/.exec(hash)?.[1];
	if (event !== undefined) return event.split(".").length > 2 ? "HOST LINK · PRIVATE" : "SCAN TO JOIN";
	if (/^[a-z]+(-[a-z]+){3}$/.test(hash)) return "JOIN · 4 WORDS";
	return "SCAN TO JOIN";
}
