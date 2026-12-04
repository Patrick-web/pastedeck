import { describe, expect, it } from "vitest";
import { createPasteList } from "./list.js";

function fakeUrls() {
	const live = new Set();
	let n = 0;
	return {
		live,
		create: () => {
			const url = `blob:${n++}`;
			live.add(url);
			return url;
		},
		revoke: (url) => live.delete(url),
	};
}

const text = (id) => ({ id, paste_type: "text", text_content: id, live_paste: true });
const file = (id) => ({
	id,
	paste_type: "file",
	file_name: `${id}.bin`,
	file_type: "application/octet-stream",
	file_size: 1,
	file_buffer: new Uint8Array([1]).buffer,
	live_paste: true,
});
const ids = (list) => list.items.map((p) => p.id);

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

		expect(urls.live.has(list.items[0].file_url)).toBe(true);
	});

	it("drops the oldest pastes past the limit and frees their URLs", () => {
		const urls = fakeUrls();
		const list = createPasteList({ max: 2, urls });
		list.add(file("old"));
		const oldUrl = list.items[0].file_url;
		list.add(text("mid"));
		list.add(text("new"));

		expect(ids(list)).toEqual(["new", "mid"]);
		expect(urls.live.has(oldUrl)).toBe(false);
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
