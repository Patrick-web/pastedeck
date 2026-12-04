import { describe, expect, it } from "vitest";
import { createSelection, type SelectedItem } from "./selection";
import { fakeUrls } from "../test/fakes";

const MB = 1024 * 1024;
const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
const names = (files: File[]) => files.map((f) => f.name);
const byName = (items: SelectedItem[], name: string) => {
	const item = items.find((i) => i.file.name === name);
	if (!item) throw new Error(`no item named ${name}`);
	return item;
};

describe("selection", () => {
	it("does not send a file the user removed", () => {
		const selection = createSelection({ maxBytes: 100 * MB });
		selection.add([file("a.pdf"), file("secret.pdf")]);

		const secret = byName(selection.items, "secret.pdf");
		selection.remove(secret.id);

		expect(names(selection.filesToSend())).toEqual(["a.pdf"]);
	});

	it("applies the limit to each file, not to the total", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("second", 60), file("third", 100)]);

		expect(names(selection.filesToSend())).toEqual(["first", "second", "third"]);
		expect(selection.exceeded).toBe(false);
	});

	it("skips only the files that are over the limit on their own", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("small", 30), file("too-big", 101), file("also-small", 30)]);

		expect(names(selection.filesToSend())).toEqual(["small", "also-small"]);
		expect(byName(selection.items, "too-big").skipped).toBe(true);
		expect(selection.exceeded).toBe(true);
	});

	it("counts the bytes that will be sent", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("second", 60), file("too-big", 150)]);

		expect(selection.bytesToSend).toBe(120);
	});

	describe("with previews", () => {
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
			const a = byName(selection.items, "A.png");
			const b = byName(selection.items, "B.png");

			const [aUrl, bUrl] = [a.previewUrl, b.previewUrl];
			expect(aUrl && bUrl).toBeTruthy();

			selection.remove(a.id);

			expect(urls.live.has(aUrl ?? "")).toBe(false);
			expect(urls.live.has(bUrl ?? "")).toBe(true);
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
