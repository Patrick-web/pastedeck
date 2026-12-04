import { CHUNK_BYTES, chunkCount, encryptedSize, SEALED_CHUNK_BYTES } from "../../shared/eventFiles";
import { decryptChunk } from "./fileCrypto";
import type { UploadedFile } from "./upload";

type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

export interface DownloadOptions {
	/** The event's route: its id, or "n/<id>" for a named event (eventRoute in links.ts). */
	eventId: string;
	key: CryptoKey;
	file: UploadedFile;
	fetcher?: Fetch;
}

/**
 * Download an event file and decrypt it chunk by chunk as it arrives.
 * onProgress gets the original bytes decrypted so far. Null if the file is
 * gone, was changed, or isn't the size the post said.
 */
export async function downloadEventFile(
	{ eventId, key, file, fetcher = (path, init) => fetch(path, init) }: DownloadOptions,
	onProgress: (bytes: number) => void = () => {},
): Promise<Uint8Array | null> {
	let response: Response;
	try {
		response = await fetcher(`/api/events/${eventId}/files/${file.fileId}`);
	} catch {
		return null;
	}
	if (!response.ok || !response.body) return null;

	const sealedSize = encryptedSize(file.size);
	const chunks = chunkCount(file.size);
	const sealed = new Uint8Array(sealedSize);
	const plain = new Uint8Array(file.size);
	let received = 0;
	let next = 0;

	const decryptReady = async (all: boolean) => {
		while (next < chunks) {
			const end = Math.min((next + 1) * SEALED_CHUNK_BYTES, sealedSize);
			if (received < end && !all) return true;
			const opened = await decryptChunk(key, file, next, next === chunks - 1, sealed.subarray(next * SEALED_CHUNK_BYTES, end));
			if (!opened) return false;
			plain.set(opened, next * CHUNK_BYTES);
			next++;
			onProgress(Math.min(file.size, next * CHUNK_BYTES));
		}
		return true;
	};

	const reader = response.body.getReader();
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (received + value.length > sealedSize) return null;
			sealed.set(value, received);
			received += value.length;
			if (!(await decryptReady(false))) return null;
		}
	} catch {
		return null;
	}
	if (received !== sealedSize) return null;
	return (await decryptReady(true)) ? plain : null;
}
