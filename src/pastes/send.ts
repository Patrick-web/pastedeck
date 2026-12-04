import { buildFilePaste } from "./build";
import type { FilePasteType, Paste, PasteSocket, SendResult } from "./types";

/**
 * Send a paste to the other clients. Returns "sent" or "not-connected".
 *
 * Socket.IO would quietly buffer a message while disconnected, so check the
 * connection first and tell the user instead.
 */
export function sendPaste(socket: PasteSocket | undefined, paste: Paste): Exclude<SendResult, "empty"> {
	if (!socket || !socket.connected) return "not-connected";
	socket.emit("new-paste", paste);
	return "sent";
}

/**
 * Send each file as its own paste, in order. Stops at the first failure.
 * Calls `onSent(count)` after each one.
 */
export async function sendFiles(
	socket: PasteSocket | undefined,
	type: FilePasteType,
	files: File[],
	onSent: (count: number) => void = () => {},
): Promise<SendResult> {
	if (files.length === 0) return "empty";
	if (!socket || !socket.connected) return "not-connected";
	let count = 0;
	for (const file of files) {
		const result = sendPaste(socket, await buildFilePaste(type, file));
		if (result !== "sent") return result;
		onSent(++count);
	}
	return "sent";
}
