import { buildFilePaste } from "./build.js";

/**
 * Send a paste to the other clients. Returns "sent" or "not-connected".
 *
 * Socket.IO would quietly buffer a message while disconnected, so check the
 * connection first and tell the user instead.
 */
export function sendPaste(socket, paste) {
	if (!socket || !socket.connected) return "not-connected";
	socket.emit("new-paste", paste);
	return "sent";
}

/**
 * Send each file as its own paste, in order. Stops at the first failure.
 * Calls `onSent(count)` after each one. Returns "sent", "empty" or
 * "not-connected".
 */
export async function sendFiles(socket, type, files, onSent = () => {}) {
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
