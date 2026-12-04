import { describe, expect, it } from "vitest";
import { formatBytes, isLink } from "./index.js";

describe("formatBytes", () => {
	it("formats zero", () => {
		expect(formatBytes(0)).toBe("0 Bytes");
	});

	it("uses binary units", () => {
		expect(formatBytes(1024)).toBe("1 KB");
		expect(formatBytes(1536)).toBe("1.5 KB");
		expect(formatBytes(100 * 1024 * 1024)).toBe("100 MB");
	});

	it("respects the decimals argument", () => {
		expect(formatBytes(1234567, 0)).toBe("1 MB");
	});
});

describe("isLink", () => {
	it("accepts URLs with and without a scheme", () => {
		expect(isLink("https://example.com/path?q=1")).toBe(true);
		expect(isLink("example.com")).toBe(true);
	});

	it("rejects plain text", () => {
		expect(isLink("hello world")).toBe(false);
		expect(isLink("")).toBe(false);
	});
});
