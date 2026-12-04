import { describe, expect, it } from "vitest";
import { CHUNK_BYTES, encryptedSize, PART_BYTES, partCount, SEALED_CHUNK_BYTES } from "./eventFiles";

describe("encrypted file sizes", () => {
	it("adds a 16-byte tag per 1 MB chunk", () => {
		expect(CHUNK_BYTES).toBe(1024 * 1024);
		expect(SEALED_CHUNK_BYTES).toBe(CHUNK_BYTES + 16);
		expect(encryptedSize(0)).toBe(16);
		expect(encryptedSize(10)).toBe(26);
		expect(encryptedSize(CHUNK_BYTES)).toBe(CHUNK_BYTES + 16);
		expect(encryptedSize(CHUNK_BYTES + 1)).toBe(CHUNK_BYTES + 1 + 32);
	});

	it("uploads in equal parts of 8 chunks (R2 wants every part but the last the same size)", () => {
		expect(PART_BYTES).toBe(8 * SEALED_CHUNK_BYTES);
		expect(partCount(encryptedSize(1))).toBe(1);
		expect(partCount(encryptedSize(8 * CHUNK_BYTES))).toBe(1);
		expect(partCount(encryptedSize(8 * CHUNK_BYTES + 1))).toBe(2);
	});
});
