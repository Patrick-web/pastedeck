import { describe, expect, it } from "vitest";
import { safeBlobType } from "./blobType";

describe("safeBlobType", () => {
	it("keeps image, audio, video and PDF types that browsers only display", () => {
		for (const type of ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "audio/mpeg", "video/mp4", "application/pdf"])
			expect(safeBlobType(type)).toBe(type);
	});

	it("turns types that can run script as a page into plain bytes", () => {
		for (const type of ["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "application/xml", "text/javascript"])
			expect(safeBlobType(type)).toBe("application/octet-stream");
	});

	it("turns anything unknown, empty or oddly written into plain bytes", () => {
		for (const type of ["", "application/x-whatever", "image/png; charset=utf-8", "IMAGE/PNG ", "image/png\ntext/html"])
			expect(safeBlobType(type)).toBe("application/octet-stream");
	});
});
