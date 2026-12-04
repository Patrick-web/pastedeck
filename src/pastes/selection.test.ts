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

	it("skips files that would take the total over the limit", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("too-big", 50), file("small", 30)]);

		expect(names(selection.filesToSend())).toEqual(["first", "small"]);
		expect(byName(selection.items, "too-big").skipped).toBe(true);
		expect(selection.exceeded).toBe(true);
	});

	it("sends a skipped file once removing another one makes room", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("second", 50)]);
		expect(names(selection.filesToSend())).toEqual(["first"]);

		selection.remove(byName(selection.items, "first").id);

		expect(names(selection.filesToSend())).toEqual(["second"]);
		expect(selection.exceeded).toBe(false);
	});

	it("counts the bytes that will be sent", () => {
		const selection = createSelection({ maxBytes: 100 });
		selection.add([file("first", 60), file("too-big", 50)]);

		expect(selection.bytesToSend).toBe(60);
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
