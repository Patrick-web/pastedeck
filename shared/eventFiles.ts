/**
 * The layout of an encrypted event file in R2 (event mode stage 3). The
 * browser encrypts the file in chunks of CHUNK_BYTES; each sealed chunk is
 * 16 bytes longer (the AES-GCM tag). Uploads go in parts of PARTS_CHUNKS
 * sealed chunks, because R2 multipart uploads need every part except the
 * last to be the same size (and at least 5 MiB).
 */

export const CHUNK_BYTES = 1024 * 1024;
export const TAG_BYTES = 16;
export const SEALED_CHUNK_BYTES = CHUNK_BYTES + TAG_BYTES;
export const PART_CHUNKS = 8;
export const PART_BYTES = PART_CHUNKS * SEALED_CHUNK_BYTES;

/** How many chunks a file of this many bytes is encrypted in. An empty file is one empty chunk. */
export function chunkCount(plainSize: number): number {
	return Math.max(1, Math.ceil(plainSize / CHUNK_BYTES));
}

/** The size of the encrypted file in R2. */
export function encryptedSize(plainSize: number): number {
	return plainSize + chunkCount(plainSize) * TAG_BYTES;
}

/** How many upload parts an encrypted file of this size takes. */
export function partCount(sealedSize: number): number {
	return Math.max(1, Math.ceil(sealedSize / PART_BYTES));
}
