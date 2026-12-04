import { describe, expect, it } from "vitest";
import { createPasteList, type PasteList } from "./list";
import type { FilePaste, ListedFilePaste, TextPaste } from "./types";
import { fakeUrls } from "../test/fakes";

const text = (id: string): TextPaste => ({ id, paste_type: "text", text_content: id, live_paste: true });
const file = (id: string): FilePaste => ({
	id,
	paste_type: "file",
	text_content: `${id}.bin`,
	file_name: `${id}.bin`,
	file_type: "application/octet-stream",
	file_size: 1,
	file_buffer: new Uint8Array([1]).buffer,
	live_paste: true,
});
const ids = (list: PasteList) => list.items.map((p) => p.id);
const fileUrlAt = (list: PasteList, i: number) => (list.items[i] as ListedFilePaste).file_url;

describe("paste list", () => {
	it("shows the newest paste first", () => {
		const list = createPasteList({ max: 10, urls: fakeUrls() });
		list.add(text("a"));
		list.add(text("b"));

		expect(ids(list)).toEqual(["b", "a"]);
	});

	it("shows a paste only once if it arrives twice", () => {
		const list = createPasteList({ max: 10, urls: fakeUrls() });

		expect(list.add(text("a"))).toBe(true);
		expect(list.add(text("a"))).toBe(false);
		expect(ids(list)).toEqual(["a"]);
	});

	it("gives file pastes a local blob URL", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 10, urls });
		list.add(file("f"));

		expect(urls.live.has(fileUrlAt(list, 0))).toBe(true);
	});

	it("never gives a blob the sender's type when it could run as a page", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 10, urls });
		list.add({ ...file("html"), file_type: "text/html" });
		list.add({ ...file("png"), file_type: "image/png" });

		expect(urls.blobs.get(fileUrlAt(list, 1))?.type).toBe("application/octet-stream");
		expect(urls.blobs.get(fileUrlAt(list, 0))?.type).toBe("image/png");
	});

	it("drops the oldest pastes past the limit and frees their URLs", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 2, urls });
		list.add(file("old"));
		const oldUrl = fileUrlAt(list, 0);
		list.add(text("mid"));
		list.add(text("new"));

		expect(ids(list)).toEqual(["new", "mid"]);
		expect(urls.live.has(oldUrl)).toBe(false);
	});

	it("can be given a new limit, dropping the oldest beyond it", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 2, urls });
		list.setMax(4);
		["a", "b", "c", "d"].forEach((id) => list.add(file(id)));
		expect(ids(list)).toEqual(["d", "c", "b", "a"]);

		list.setMax(2);

		expect(ids(list)).toEqual(["d", "c"]);
		expect(urls.live.size).toBe(2);
	});

	it("frees every URL when cleared", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 10, urls });
		list.add(file("a"));
		list.add(file("b"));

		list.clear();

		expect(list.items).toEqual([]);
		expect(urls.live.size).toBe(0);
	});
});
