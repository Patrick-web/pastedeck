import { describe, expect, it } from "vitest";
import { readIncomingPaste } from "./incoming";
import type { FilePaste } from "./types";

const MAX = 1000;
const read = (raw: unknown) => readIncomingPaste(raw, { maxBytes: MAX });
const bytes = (n: number) => new Uint8Array(n).buffer;

const textPaste = (over: Record<string, unknown> = {}) => ({ id: "p1", paste_type: "text", text_content: "hi", ...over });
const filePaste = (over: Record<string, unknown> = {}) => ({
	id: "p2",
	paste_type: "file",
	file_name: "a.pdf",
	file_type: "application/pdf",
	file_buffer: bytes(3),
	...over,
});

describe("readIncomingPaste", () => {
	it("accepts a well-formed text paste", () => {
		expect(read(textPaste())).toEqual({
			id: "p1",
			paste_type: "text",
			text_content: "hi",
			live_paste: true,
		});
	});

	it("shows only images a browser displays as images; SVG and HEIC arrive as files", () => {
		expect(read(filePaste({ paste_type: "image", file_type: "image/png" }))?.paste_type).toBe("image");
		expect(read(filePaste({ paste_type: "image", file_type: "image/svg+xml" }))?.paste_type).toBe("file");
		expect(read(filePaste({ paste_type: "image", file_type: "image/heic" }))?.paste_type).toBe("file");
	});

	it("accepts a well-formed file paste and measures its real size", () => {
		const paste = read(filePaste({ file_size: "999 GB" })) as FilePaste;

		expect(paste).toMatchObject({ id: "p2", paste_type: "file", file_name: "a.pdf", file_size: 3 });
		expect(paste.file_buffer.byteLength).toBe(3);
	});

	it("never keeps a URL or other fields chosen by the sender", () => {
		const paste = read(filePaste({ file_url: "https://evil.example/track.gif", extra: "x" }));

		expect(paste).not.toHaveProperty("file_url");
		expect(paste).not.toHaveProperty("extra");
	});

	it("keeps a well-formed batch id on a file, and drops a malformed one", () => {
		const batch = crypto.randomUUID();
		expect(read(filePaste({ batch_id: batch }))).toMatchObject({ batch_id: batch });
		expect(read(filePaste({ batch_id: "<script>" }))).not.toHaveProperty("batch_id");
	});

	it("drops things that are not pastes", () => {
		for (const raw of [null, undefined, "hi", 42, [], {}]) {
			expect(read(raw)).toBeNull();
		}
	});

	it("drops unknown types and missing or bad ids", () => {
		expect(read(textPaste({ paste_type: "script" }))).toBeNull();
		expect(read(textPaste({ id: undefined }))).toBeNull();
		expect(read(textPaste({ id: 5 }))).toBeNull();
		expect(read(textPaste({ id: "x".repeat(200) }))).toBeNull();
	});

	it("drops text pastes without text", () => {
		expect(read(textPaste({ text_content: "" }))).toBeNull();
		expect(read(textPaste({ text_content: { toString: () => "hi" } }))).toBeNull();
	});

	it("drops file pastes without bytes, without a name, or over the limit", () => {
		expect(read(filePaste({ file_buffer: "not bytes" }))).toBeNull();
		expect(read(filePaste({ file_name: undefined }))).toBeNull();
		expect(read(filePaste({ file_buffer: bytes(MAX + 1) }))).toBeNull();
	});

	it("treats an image whose type is not an image as a plain file", () => {
		const paste = read(filePaste({ paste_type: "image", file_type: "text/html" }));

		expect(paste?.paste_type).toBe("file");
	});
});

describe("readIncomingPaste: long file names", () => {
	it("shortens a name past 255 characters but keeps its extension", () => {
		const paste = read(filePaste({ file_name: `${"Board pack ".repeat(30)}.pdf` })) as FilePaste;
		expect(paste.file_name.length).toBe(255);
		expect(paste.file_name.endsWith(".pdf")).toBe(true);
	});
});
