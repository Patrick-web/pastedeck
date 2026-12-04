import { buildFilePaste } from "./build";
import type { FilePasteType, Paste, PasteChannel, SendResult } from "./types";

/**
 * Send a paste to the other devices in the room. Returns "sent", or why it
 * wasn't sent: "not-connected", "no-peers", "too-big", "full" or "failed".
 */
export async function sendPaste(
	channel: PasteChannel | undefined,
	paste: Paste,
	onProgress?: (bytesSent: number) => void,
): Promise<Exclude<SendResult, "empty">> {
	if (!channel || !channel.connected) return "not-connected";
	return channel.send(paste, onProgress);
}

export interface FilesProgress {
	filesSent: number;
	files: number;
	bytesSent: number;
	bytes: number;
}

/**
 * Send each file as its own paste, in order. Stops at the first failure.
 * `onProgress` hears about every step, in bytes across all the files.
 */
export async function sendFiles(
	channel: PasteChannel | undefined,
	type: FilePasteType,
	files: File[],
	onProgress: (progress: FilesProgress) => void = () => {},
): Promise<SendResult> {
	if (files.length === 0) return "empty";
	if (!channel || !channel.connected) return "not-connected";
	const progress: FilesProgress = {
		filesSent: 0,
		files: files.length,
		bytesSent: 0,
		bytes: files.reduce((sum, file) => sum + file.size, 0),
	};
	onProgress({ ...progress });
	for (const file of files) {
		const before = progress.bytesSent;
		const result = await sendPaste(channel, await buildFilePaste(type, file), (bytes) => {
			progress.bytesSent = before + bytes;
			onProgress({ ...progress });
		});
		if (result !== "sent") return result;
		progress.filesSent++;
		progress.bytesSent = before + file.size;
		onProgress({ ...progress });
	}
	return "sent";
}
