import { fromBase64Url, toBase64Url } from "../../shared/eventIds";
import { CHUNK_BYTES, chunkCount, PART_CHUNKS, SEALED_CHUNK_BYTES } from "../../shared/eventFiles";

/**
 * File encryption for event mode. A file is sealed in 1 MB chunks with
 * AES-256-GCM so it can be uploaded in parts and decrypted piece by piece.
 *
 * - IV: an 8-byte random prefix for this file + the chunk index (4 bytes, big-endian).
 * - Additional data: the file id + chunk index + whether it's the last chunk,
 *   so chunks can't be reordered, moved to another file, or cut off.
 */

/** Per-file values that travel inside the encrypted post, never to the server in the clear. */
export interface FileSecrets {
	/** A UUID; also the file's name in R2. */
	fileId: string;
	/** base64url of the 8-byte IV prefix. */
	prefix: string;
}

export function newFileSecrets(): FileSecrets {
	return { fileId: crypto.randomUUID(), prefix: toBase64Url(crypto.getRandomValues(new Uint8Array(8))) };
}

function iv(prefix: Uint8Array, index: number): Uint8Array<ArrayBuffer> {
	const out = new Uint8Array(12);
	out.set(prefix);
	new DataView(out.buffer).setUint32(8, index);
	return out;
}

function additionalData(fileId: string, index: number, last: boolean): Uint8Array<ArrayBuffer> {
	return new Uint8Array(new TextEncoder().encode(`${fileId}|${index}|${last ? 1 : 0}`));
}

function prefixBytes(secrets: FileSecrets): Uint8Array {
	const prefix = fromBase64Url(secrets.prefix);
	if (prefix?.length !== 8) throw new Error("bad file prefix");
	return prefix;
}

/** Seal one chunk. */
export async function encryptChunk(key: CryptoKey, secrets: FileSecrets, index: number, last: boolean, plain: Uint8Array) {
	const sealed = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv: iv(prefixBytes(secrets), index), additionalData: additionalData(secrets.fileId, index, last) },
		key,
		new Uint8Array(plain),
	);
	return new Uint8Array(sealed);
}

/** Open one chunk, or null if it was changed or doesn't belong here. */
export async function decryptChunk(key: CryptoKey, secrets: FileSecrets, index: number, last: boolean, sealed: Uint8Array) {
	try {
		const plain = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: iv(prefixBytes(secrets), index), additionalData: additionalData(secrets.fileId, index, last) },
			key,
			new Uint8Array(sealed),
		);
		return new Uint8Array(plain);
	} catch {
		return null;
	}
}

/** Encrypt a file, yielding upload parts of PART_CHUNKS sealed chunks each. */
export async function* encryptFileParts(key: CryptoKey, secrets: FileSecrets, data: Uint8Array): AsyncGenerator<Uint8Array> {
	const chunks = chunkCount(data.length);
	for (let first = 0; first < chunks; first += PART_CHUNKS) {
		const sealed: Uint8Array[] = [];
		for (let index = first; index < Math.min(first + PART_CHUNKS, chunks); index++) {
			const plain = data.subarray(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES);
			sealed.push(await encryptChunk(key, secrets, index, index === chunks - 1, plain));
		}
		const part = new Uint8Array(sealed.reduce((n, s) => n + s.length, 0));
		let at = 0;
		for (const s of sealed) {
			part.set(s, at);
			at += s.length;
		}
		yield part;
	}
}

/** Decrypt a whole encrypted file. Null if anything doesn't check out. */
export async function decryptFile(key: CryptoKey, secrets: FileSecrets, sealed: Uint8Array, plainSize: number) {
	const chunks = chunkCount(plainSize);
	const out = new Uint8Array(plainSize);
	for (let index = 0; index < chunks; index++) {
		const piece = sealed.subarray(index * SEALED_CHUNK_BYTES, (index + 1) * SEALED_CHUNK_BYTES);
		const plain = await decryptChunk(key, secrets, index, index === chunks - 1, piece);
		if (!plain || index * CHUNK_BYTES + plain.length > plainSize) return null;
		out.set(plain, index * CHUNK_BYTES);
	}
	return sealed.length === chunks * SEALED_CHUNK_BYTES - (chunks * CHUNK_BYTES - plainSize) ? out : null;
}
