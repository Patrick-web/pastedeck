import { describe, expect, it } from "vitest";
import { fromBase64Url, newSecret, toBase64Url } from "../../shared/eventIds";
import { decryptJson, encryptJson, importEventKey } from "./crypto";

describe("event encryption", () => {
	it("round-trips a value, and the server only sees base64url noise", async () => {
		const key = await importEventKey(newSecret());
		const value = { paste_type: "text", text_content: "the slides are at example.com" };

		const blob = await encryptJson(key, value);

		expect(blob).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(blob).not.toContain("slides");
		expect(await decryptJson(key, blob)).toEqual(value);
	});

	it("uses a fresh IV every time", async () => {
		const key = await importEventKey(newSecret());
		expect(await encryptJson(key, "same")).not.toBe(await encryptJson(key, "same"));
	});

	it("is null with the wrong key, a changed byte, or garbage", async () => {
		const key = await importEventKey(newSecret());
		const blob = await encryptJson(key, { a: 1 });

		expect(await decryptJson(await importEventKey(newSecret()), blob)).toBeNull();
		const bytes = fromBase64Url(blob) as Uint8Array;
		bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 1;
		expect(await decryptJson(key, toBase64Url(bytes))).toBeNull();
		expect(await decryptJson(key, "not base64!")).toBeNull();
		expect(await decryptJson(key, "AAAA")).toBeNull();
	});

	it("refuses a key that isn't 256 bits", async () => {
		await expect(importEventKey("short")).rejects.toThrow();
	});
});
