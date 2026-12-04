import { describe, expect, it } from "vitest";
import { formatBytes, isLink, linkUrl } from "./index";
import { MAX_SEND_BYTES } from "../pastes/limits";
import { planLimits } from "../../shared/plans";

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

describe("linkUrl", () => {
	it("adds https:// to a link typed without a scheme", () => {
		expect(linkUrl("example.com/a?b=1")).toBe("https://example.com/a?b=1");
	});

	it("keeps http and https links as they are", () => {
		expect(linkUrl("http://example.com")).toBe("http://example.com/");
		expect(linkUrl("https://example.com/x#y")).toBe("https://example.com/x#y");
	});

	it("is null for anything that isn't a web link", () => {
		expect(linkUrl("hello world")).toBeNull();
		expect(linkUrl("javascript:alert(1)")).toBeNull();
		expect(linkUrl("ftp://example.com/file")).toBeNull();
		expect(linkUrl("  example.com  ")).toBe("https://example.com/");
	});
});

describe("the send limit", () => {
	it("is a round number in the units it is shown in, the same as an event's per-file limit", () => {
		expect(formatBytes(MAX_SEND_BYTES)).toBe("100 MB");
		expect(MAX_SEND_BYTES).toBe(planLimits("free").maxFileSize);
	});
});
