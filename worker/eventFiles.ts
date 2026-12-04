import { hashToken } from "../shared/eventIds";
import { encryptedSize, PART_BYTES, partCount } from "../shared/eventFiles";
import type { EventMeta } from "./eventLogic";
import { planLimits } from "../shared/plans";

/**
 * Rules for an event's encrypted files (event mode stage 3), kept free of
 * Cloudflare APIs. The EventRoom Durable Object applies them around its R2
 * calls. Sizes are of the encrypted file (shared/eventFiles.ts).
 */

export interface StoredFile {
	/** Encrypted size reserved when the upload started. */
	size: number;
	/** The R2 multipart upload, once started. */
	uploadId: string | null;
	done: boolean;
}

export interface FileStore {
	getMeta(): EventMeta | undefined;
	getFile(fileId: string): StoredFile | undefined;
	putFile(fileId: string, file: StoredFile): void;
	listFiles(): StoredFile[];
}

export type Check = { ok: true } | { ok: false; status: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const refuse = (status: number): Check => ({ ok: false, status });

/** The event, if it exists, is still live and the token is the host's. */
async function hostCheck(store: FileStore, hostToken: string, now: number): Promise<Check & { meta?: EventMeta }> {
	const meta = store.getMeta();
	if (!meta) return refuse(404);
	if (meta.state !== "live" || now >= meta.expiresAt) return refuse(410);
	if ((await hashToken(hostToken)) !== meta.hostHash) return refuse(403);
	return { ok: true, meta };
}

/** Reserve space for a new file. */
export async function startFile(
	store: FileStore,
	{ hostToken, fileId, size }: { hostToken: string; fileId: string; size: number },
	now: number,
): Promise<Check> {
	if (!UUID.test(fileId) || !Number.isSafeInteger(size) || size < 1) return refuse(400);
	const host = await hostCheck(store, hostToken, now);
	if (!host.ok || !host.meta) return host;
	if (store.getFile(fileId)) return refuse(409);
	const limits = planLimits(host.meta.plan);
	if (size > encryptedSize(limits.maxFileSize)) return refuse(413);
	const used = store.listFiles().reduce((total, file) => total + file.size, 0);
	if (used + size > encryptedSize(limits.maxEventStorage)) return refuse(507);
	store.putFile(fileId, { size, uploadId: null, done: false });
	return { ok: true };
}

/** May this part be uploaded? Parts are numbered from 1; all but the last are PART_BYTES. */
export async function checkPart(
	store: FileStore,
	{ hostToken, fileId, part, length }: { hostToken: string; fileId: string; part: number; length: number },
	now: number,
): Promise<Check> {
	const host = await hostCheck(store, hostToken, now);
	if (!host.ok) return host;
	const file = store.getFile(fileId);
	if (!file || file.done) return refuse(404);
	const parts = partCount(file.size);
	if (!Number.isSafeInteger(part) || part < 1 || part > parts) return refuse(400);
	const expected = part < parts ? PART_BYTES : file.size - (parts - 1) * PART_BYTES;
	return length === expected ? { ok: true } : refuse(400);
}

/** Before completing an upload in R2: only the host, only a started, unfinished file. No side effects. */
export async function checkUpload(
	store: FileStore,
	{ hostToken, fileId }: { hostToken: string; fileId: string },
	now: number,
): Promise<Check> {
	const host = await hostCheck(store, hostToken, now);
	if (!host.ok) return host;
	const file = store.getFile(fileId);
	return file && !file.done && file.uploadId ? { ok: true } : refuse(404);
}

/** The upload is complete: R2 must hold exactly the reserved size. */
export async function finishFile(
	store: FileStore,
	{ hostToken, fileId, actualSize }: { hostToken: string; fileId: string; actualSize: number },
	now: number,
): Promise<Check> {
	const host = await hostCheck(store, hostToken, now);
	if (!host.ok) return host;
	const file = store.getFile(fileId);
	if (!file || file.done) return refuse(404);
	if (actualSize !== file.size) return refuse(400);
	store.putFile(fileId, { ...file, done: true });
	return { ok: true };
}

/** Anyone with the link may download a finished file until the event expires. */
export function downloadable(store: FileStore, fileId: string, now: number): boolean {
	const meta = store.getMeta();
	if (!meta || meta.state === "expired" || now >= meta.expiresAt) return false;
	return store.getFile(fileId)?.done === true;
}
