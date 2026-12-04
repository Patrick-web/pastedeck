import { describe, expect, it } from "vitest";
import { fromBase64Url, isEventId, isSecret, newEventId, newSecret, toBase64Url } from "./eventIds";

describe("base64url", () => {
	it("round-trips bytes without padding or + and /", () => {
		const bytes = new Uint8Array([251, 255, 191, 0, 1, 2]);
		const text = toBase64Url(bytes);
		expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(fromBase64Url(text)).toEqual(bytes);
	});

	it("is null for text that isn't base64url", () => {
		expect(fromBase64Url("not base64!")).toBeNull();
		expect(fromBase64Url("a+b/")).toBeNull();
	});
});

describe("event ids and secrets", () => {
	it("makes 128-bit event ids and 256-bit secrets", () => {
		expect(fromBase64Url(newEventId())).toHaveLength(16);
		expect(fromBase64Url(newSecret())).toHaveLength(32);
		expect(newEventId()).not.toBe(newEventId());
	});

	it("recognises only well-formed ones", () => {
		expect(isEventId(newEventId())).toBe(true);
		expect(isEventId(newSecret())).toBe(false);
		expect(isEventId("maple-river-tiger-cloud")).toBe(false);
		expect(isSecret(newSecret())).toBe(true);
		expect(isSecret(newEventId())).toBe(false);
		expect(isSecret("x".repeat(43) + "!")).toBe(false);
	});
});
