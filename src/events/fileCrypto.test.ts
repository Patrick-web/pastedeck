import { describe, expect, it } from "vitest";
import { newSecret } from "../../shared/eventIds";
import { CHUNK_BYTES, encryptedSize, PART_BYTES, SEALED_CHUNK_BYTES } from "../../shared/eventFiles";
import { importEventKey } from "./crypto";
import { decryptFile, encryptFileParts, newFileSecrets } from "./fileCrypto";

function bytes(size: number) {
	const data = new Uint8Array(size);
	for (let i = 0; i < size; i++) data[i] = (i * 31 + 7) % 251;
	return data;
}

async function encryptAll(data: Uint8Array) {
	const key = await importEventKey(newSecret());
	const secrets = newFileSecrets();
	const parts: Uint8Array[] = [];
	for await (const part of encryptFileParts(key, secrets, data)) parts.push(part);
	const sealed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	let at = 0;
	for (const part of parts) {
		sealed.set(part, at);
		at += part.length;
	}
	return { key, secrets, parts, sealed };
}

describe("file encryption", () => {
	it("round-trips a file of several chunks", async () => {
		const data = bytes(2 * CHUNK_BYTES + 12345);
		const { key, secrets, sealed } = await encryptAll(data);

		expect(sealed.length).toBe(encryptedSize(data.length));
		expect(await decryptFile(key, secrets, sealed, data.length)).toEqual(data);
	});

	it("handles an empty file", async () => {
		const { key, secrets, sealed } = await encryptAll(new Uint8Array(0));
		expect(await decryptFile(key, secrets, sealed, 0)).toEqual(new Uint8Array(0));
	});

	it("yields parts of PART_BYTES, the last one shorter", async () => {
		const { parts } = await encryptAll(bytes(9 * CHUNK_BYTES));
		expect(parts.map((p) => p.length)).toEqual([PART_BYTES, SEALED_CHUNK_BYTES]);
	});

	it("fails if chunks are swapped, dropped, changed, or from another file", async () => {
		const data = bytes(3 * CHUNK_BYTES);
		const { key, secrets, sealed } = await encryptAll(data);
		const chunk = (i: number) => sealed.slice(i * SEALED_CHUNK_BYTES, (i + 1) * SEALED_CHUNK_BYTES);

		const swapped = new Uint8Array(sealed);
		swapped.set(chunk(1), 0);
		swapped.set(chunk(0), SEALED_CHUNK_BYTES);
		expect(await decryptFile(key, secrets, swapped, data.length)).toBeNull();

		const dropped = sealed.slice(0, 2 * SEALED_CHUNK_BYTES);
		expect(await decryptFile(key, secrets, dropped, 2 * CHUNK_BYTES)).toBeNull();

		const changed = new Uint8Array(sealed);
		changed[5] = (changed[5] ?? 0) ^ 1;
		expect(await decryptFile(key, secrets, changed, data.length)).toBeNull();

		expect(await decryptFile(key, newFileSecrets(), sealed, data.length)).toBeNull();
	});
});
