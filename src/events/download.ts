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
 * Why a download failed:
 * - "gone": the event no longer has it (deleted, expired or never finished);
 * - "network": the request or the connection failed, so trying again may work;
 * - "damaged": it doesn't decrypt or isn't the size the post said.
 */
export type DownloadError = "gone" | "network" | "damaged";

export type DownloadResult = { ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; error: DownloadError };

const failed = (error: DownloadError): DownloadResult => ({ ok: false, error });

/**
 * Download an event file and decrypt it chunk by chunk as it arrives.
 * onProgress gets the original bytes decrypted so far.
 */
export async function downloadEventFile(
	{ eventId, key, file, fetcher = (path, init) => fetch(path, init) }: DownloadOptions,
	onProgress: (bytes: number) => void = () => {},
): Promise<DownloadResult> {
	let response: Response;
	try {
		response = await fetcher(`/api/events/${eventId}/files/${file.fileId}`);
	} catch {
		return failed("network");
	}
	if (response.status === 404 || response.status === 410) return failed("gone");
	if (!response.ok || !response.body) return failed("network");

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
			if (received + value.length > sealedSize) return failed("damaged");
			sealed.set(value, received);
			received += value.length;
			if (!(await decryptReady(false))) return failed("damaged");
		}
	} catch {
		return failed("network");
	}
	if (received !== sealedSize) return failed("damaged");
	return (await decryptReady(true)) ? { ok: true, bytes: plain } : failed("damaged");
}
