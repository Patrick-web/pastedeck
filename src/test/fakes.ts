import type { Paste, PasteSocket } from "../pastes/types";

/** A socket that records what was sent instead of sending it. */
export function fakeSocket(connected = true): PasteSocket & { sent: Paste[] } {
	const sent: Paste[] = [];
	return { connected, sent, emit: (_event, paste) => sent.push(paste) };
}

/** Object URL functions that keep track of which URLs are still live. */
export function fakeUrls() {
	const live = new Set<string>();
	let n = 0;
	return {
		live,
		create: (blob: Blob) => {
			const url = `blob:${blob instanceof File ? blob.name : "blob"}#${n++}`;
			live.add(url);
			return url;
		},
		revoke: (url: string) => {
			live.delete(url);
		},
	};
}
