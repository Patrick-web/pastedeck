import { describe, expect, it } from "vitest";
import { firstLines, pagesThatFit, parseTable, peaks, zipEntries } from "./previewData";

describe("parseTable", () => {
	it("reads commas, quotes, escaped quotes and new lines inside quotes", () => {
		const t = parseTable('name,note\n"Smith, Jo","said ""hi"""\nAmy,"two\nlines"\n', ",", 50);
		expect(t.rows).toEqual([
			["name", "note"],
			["Smith, Jo", 'said "hi"'],
			["Amy", "two\nlines"],
		]);
		expect(t.more).toBe(false);
	});

	it("reads tabs and stops at the row limit", () => {
		const t = parseTable("a\tb\n1\t2\n3\t4\n5\t6", "\t", 2);
		expect(t.rows).toEqual([["a", "b"], ["1", "2"]]);
		expect(t.more).toBe(true);
	});
});

describe("firstLines", () => {
	it("keeps the first lines and says whether there was more", () => {
		expect(firstLines("a\nb\nc", 2)).toEqual({ text: "a\nb", more: true });
		expect(firstLines("a\nb", 5)).toEqual({ text: "a\nb", more: false });
	});
});

describe("peaks", () => {
	it("gives the loudest level in each slice, from 0 to 1", () => {
		const samples = new Float32Array([0, 0.5, -1, 0.25, 0.1, -0.2]);
		expect(peaks(samples, 3)).toEqual([0.5, 1, 0.2]);
	});
});

describe("zipEntries", () => {
	/** A zip's central directory and end record, which is all zipEntries reads. */
	function zipTail(entries: Array<[string, number]>, comment = ""): Uint8Array<ArrayBuffer> {
		const enc = new TextEncoder();
		const parts: Uint8Array<ArrayBuffer>[] = [];
		for (const [name, size] of entries) {
			const n = enc.encode(name);
			const rec = new Uint8Array(46 + n.length);
			const v = new DataView(rec.buffer);
			v.setUint32(0, 0x02014b50, true);
			v.setUint32(24, size, true);
			v.setUint16(28, n.length, true);
			rec.set(n, 46);
			parts.push(rec);
		}
		const dirSize = parts.reduce((a, p) => a + p.length, 0);
		const lead = new Uint8Array(10); // stands in for the file data before the directory
		const c = enc.encode(comment);
		const end = new Uint8Array(22 + c.length);
		const e = new DataView(end.buffer);
		e.setUint32(0, 0x06054b50, true);
		e.setUint16(10, entries.length, true);
		e.setUint32(12, dirSize, true);
		e.setUint32(16, lead.length, true);
		e.setUint16(20, c.length, true);
		end.set(c, 22);
		const out = new Uint8Array(lead.length + dirSize + end.length);
		let at = lead.length;
		for (const p of parts) {
			out.set(p, at);
			at += p.length;
		}
		out.set(end, at);
		return out;
	}

	it("lists the files inside with their sizes, skipping folders", async () => {
		const blob = new Blob([zipTail([["docs/", 0], ["docs/a.txt", 12], ["photo.jpg", 2048]], "hi")]);
		expect(await zipEntries(blob, 100)).toEqual({ files: [{ name: "docs/a.txt", size: 12 }, { name: "photo.jpg", size: 2048 }], total: 2 });
	});

	it("gives null for something that isn't a zip", async () => {
		expect(await zipEntries(new Blob(["not a zip at all"]), 100)).toBeNull();
	});
});

describe("pagesThatFit", () => {
	it("fits as many pages as the width holds, stretched to fill it", () => {
		// 600 px with 8 px gaps holds 4 pages of at least 140 px: each (600 - 24) / 4 = 144 px.
		expect(pagesThatFit(600, 20)).toEqual({ count: 4, width: 144, few: false });
	});

	it("shows every page of a short PDF at the usual width, marked few so they can be centred", () => {
		expect(pagesThatFit(600, 2)).toEqual({ count: 2, width: 160, few: true });
	});

	it("always shows at least one page, never wider than the card", () => {
		expect(pagesThatFit(100, 5)).toEqual({ count: 1, width: 100, few: false });
		expect(pagesThatFit(0, 5)).toEqual({ count: 1, width: 160, few: false });
	});
});
