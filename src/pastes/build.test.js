import { describe, expect, it } from "vitest";
import { buildFilePaste, buildTextPaste } from "./build.js";

describe("buildTextPaste", () => {
	it("builds a text or code paste", () => {
		const { paste, error } = buildTextPaste("code", "const x = 1;");

		expect(error).toBeUndefined();
		expect(paste).toMatchObject({ paste_type: "code", text_content: "const x = 1;", live_paste: true });
	});

	it("refuses empty or whitespace-only content", () => {
		expect(buildTextPaste("text", "").error).toBe("empty");
		expect(buildTextPaste("text", "   \n\t").error).toBe("empty");
		expect(buildTextPaste("text", "   \n\t").paste).toBeUndefined();
	});

	it("gives every paste its own id", () => {
		const ids = new Set(
			Array.from({ length: 1000 }, () => buildTextPaste("text", "same").paste.id),
		);

		expect(ids.size).toBe(1000);
	});
});

describe("buildFilePaste", () => {
	it("carries the file's bytes, name, real MIME type and size", async () => {
		const file = new File([new Uint8Array([1, 2, 3])], "cat.png", { type: "image/png" });

		const paste = await buildFilePaste("image", file);

		expect(paste).toMatchObject({
			paste_type: "image",
			file_name: "cat.png",
			file_type: "image/png",
			file_size: 3,
			live_paste: true,
		});
		expect(new Uint8Array(paste.file_buffer)).toEqual(new Uint8Array([1, 2, 3]));
		expect(typeof paste.id).toBe("string");
	});

	it("gives each file paste its own id", async () => {
		const file = new File(["x"], "a.txt", { type: "text/plain" });

		const [a, b] = await Promise.all([buildFilePaste("file", file), buildFilePaste("file", file)]);

		expect(a.id).not.toBe(b.id);
	});
});
