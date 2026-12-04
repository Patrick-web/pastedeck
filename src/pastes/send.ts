import { buildFilePaste } from "./build";
import type { FilePasteType, Paste, PasteChannel, SendResult } from "./types";

/**
 * Send a paste to the other devices in the room. Returns "sent", or why it
 * wasn't sent: "not-connected", "too-big" or "files-unavailable".
 */
export function sendPaste(channel: PasteChannel | undefined, paste: Paste): Exclude<SendResult, "empty"> {
	if (!channel || !channel.connected) return "not-connected";
	return channel.send(paste);
}

/**
 * Send each file as its own paste, in order. Stops at the first failure.
 * Calls `onSent(count)` after each one.
 */
export async function sendFiles(
	channel: PasteChannel | undefined,
	type: FilePasteType,
	files: File[],
	onSent: (count: number) => void = () => {},
): Promise<SendResult> {
	if (files.length === 0) return "empty";
	if (!channel || !channel.connected) return "not-connected";
	let count = 0;
	for (const file of files) {
		const result = sendPaste(channel, await buildFilePaste(type, file));
		if (result !== "sent") return result;
		onSent(++count);
	}
	return "sent";
}
