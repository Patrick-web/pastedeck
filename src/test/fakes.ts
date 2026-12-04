import type { Paste, PasteChannel, SendResult } from "../pastes/types";
import { PASTE_CHANNEL } from "../room/channel";

/**
 * A room connection that records what was sent instead of sending it.
 * `refuse` makes every send return that result instead.
 */
export function fakeChannel({
	connected = true,
	refuse,
}: { connected?: boolean; refuse?: Exclude<SendResult, "sent" | "empty"> } = {}): PasteChannel & { sent: Paste[] } {
	const sent: Paste[] = [];
	return {
		connected,
		sent,
		send(paste) {
			if (!connected) return "not-connected";
			if (refuse) return refuse;
			sent.push(paste);
			return "sent";
		},
	};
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

/** Mount options that give a component this channel to send through. */
export function withChannel(channel: PasteChannel) {
	return { global: { provide: { [PASTE_CHANNEL]: () => channel } } };
}
