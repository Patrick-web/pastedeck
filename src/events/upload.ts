import { CHUNK_BYTES, encryptedSize, PART_CHUNKS } from "../../shared/eventFiles";
import { encryptFileParts, type FileSecrets, newFileSecrets } from "./fileCrypto";

type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

/** What attendees need to find and decrypt the file. Travels inside the encrypted post. */
export interface UploadedFile extends FileSecrets {
	/** Size of the original file, in bytes. */
	size: number;
}

export interface UploadOptions {
	/** The event's route: its id, or "n/<id>" for a named event (eventRoute in links.ts). */
	eventId: string;
	hostToken: string;
	key: CryptoKey;
	data: Uint8Array;
	fetcher?: Fetch;
	/** Called with the status when the event refuses the upload (403, 410, 413, 507…). */
	onRefused?: (status: number) => void;
}

/**
 * Encrypt a file in the browser and upload it to the event part by part
 * (each part about 8 MB). onProgress gets the original bytes sent so far.
 * Returns null if the event refused it or the upload failed.
 */
export async function uploadEventFile(
	{ eventId, hostToken, key, data, fetcher = (path, init) => fetch(path, init), onRefused = () => {} }: UploadOptions,
	onProgress: (bytesSent: number) => void = () => {},
): Promise<UploadedFile | null> {
	const secrets = newFileSecrets();
	const base = `/api/events/${eventId}/files`;
	const auth = { Authorization: `Bearer ${hostToken}` };
	const call = async (path: string, init: RequestInit, expected: number) => {
		for (let attempt = 0; attempt < 2; attempt++) {
			try {
				const response = await fetcher(path, { ...init, headers: { ...auth, ...(init.headers ?? {}) } });
				if (response.status === expected) return true;
				if (response.status < 500 || response.status === 507) {
					onRefused(response.status);
					return false;
				}
			} catch {
				// Network trouble: try once more.
			}
		}
		return false;
	};

	const started = await call(
		base,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ fileId: secrets.fileId, size: encryptedSize(data.length) }),
		},
		201,
	);
	if (!started) return null;

	let part = 1;
	for await (const bytes of encryptFileParts(key, secrets, data)) {
		if (!(await call(`${base}/${secrets.fileId}/parts/${part}`, { method: "PUT", body: new Uint8Array(bytes) }, 200))) return null;
		onProgress(Math.min(data.length, part * PART_CHUNKS * CHUNK_BYTES));
		part++;
	}
	if (!(await call(`${base}/${secrets.fileId}/complete`, { method: "POST" }, 200))) return null;
	return { ...secrets, size: data.length };
}
