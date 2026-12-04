import { describe, expect, it } from "vitest";
import { createSelection } from "./selection.js";

const MB = 1024 * 1024;
const file = (name, size = 10) => new File([new Uint8Array(size)], name);
const names = (files) => files.map((f) => f.name);

describe("selection", () => {
	it("does not send a file the user removed", () => {
		const selection = createSelection({ maxBytes: 100 * MB });
		selection.add([file("a.pdf"), file("secret.pdf")]);

		const secret = selection.items.find((item) => item.file.name === "secret.pdf");
		selection.remove(secret.id);

		expect(names(selection.filesToSend())).toEqual(["a.pdf"]);
	});

	it("skips files that would take the total over the limit", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("too-big", 50), file("small", 30)]);

		expect(names(selection.filesToSend())).toEqual(["first", "small"]);
		expect(selection.items.find((i) => i.file.name === "too-big").skipped).toBe(true);
		expect(selection.exceeded).toBe(true);
	});

	it("sends a skipped file once removing another one makes room", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("second", 50)]);
		expect(names(selection.filesToSend())).toEqual(["first"]);

		selection.remove(selection.items[0].id);

		expect(names(selection.filesToSend())).toEqual(["second"]);
		expect(selection.exceeded).toBe(false);
	});

	it("counts the bytes that will be sent", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("too-big", 50)]);

		expect(selection.bytesToSend).toBe(60);
	});

	describe("with previews", () => {
		function fakeUrls() {
			const live = new Set();
			let n = 0;
			return {
				live,
				create: (f) => {
					const url = `blob:${f.name}#${n++}`;
					live.add(url);
					return url;
				},
				revoke: (url) => live.delete(url),
			};
		}

		it("keeps each preview with its own file across several picks", () => {
			const urls = fakeUrls();
			const selection = createSelection({ maxBytes: 100 * MB, previews: urls });
			selection.add([file("A.png"), file("B.png")]);
			selection.add([file("C.png")]);

			expect(names(selection.filesToSend())).toEqual(["A.png", "B.png", "C.png"]);
			for (const item of selection.items) {
				expect(item.previewUrl).toContain(item.file.name);
			}
		});

		it("frees the preview of a removed image, and only that one", () => {
			const urls = fakeUrls();
			const selection = createSelection({ maxBytes: 100 * MB, previews: urls });
			selection.add([file("A.png"), file("B.png")]);
			const [a, b] = selection.items;

			selection.remove(a.id);

			expect(urls.live.has(a.previewUrl)).toBe(false);
			expect(urls.live.has(b.previewUrl)).toBe(true);
		});

		it("frees every preview when cleared", () => {
			const urls = fakeUrls();
			const selection = createSelection({ maxBytes: 100 * MB, previews: urls });
			selection.add([file("A.png"), file("B.png")]);

			selection.clear();

			expect(selection.items).toEqual([]);
			expect(urls.live.size).toBe(0);
		});
	});
});
