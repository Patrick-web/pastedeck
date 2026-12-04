// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_SHARED_FILES, MAX_SHARED_TEXT, readShareForm, sharedText, storeShare, takeShare, type CacheStorageLike } from "./share";

function fakeCaches(): CacheStorageLike & { names: () => string[] } {
	const stores = new Map<string, Map<string, Response>>();
	return {
		async open(name) {
			const store = stores.get(name) ?? new Map<string, Response>();
			stores.set(name, store);
			return {
				put: async (key: string, value: Response) => void store.set(key, value),
				match: async (key: string) => store.get(key)?.clone(),
			};
		},
		async delete(name) {
			return stores.delete(name);
		},
		names: () => [...stores.keys()],
	};
}

describe("readShareForm", () => {
	it("keeps the text, link and files another app shared", () => {
		const form = new FormData();
		form.set("title", "A page");
		form.set("text", "Look at this");
		form.set("url", "https://example.com/a");
		form.append("files", new File(["hello"], "note.txt", { type: "text/plain" }));
		const shared = readShareForm(form);
		expect(shared.text).toBe("Look at this\nhttps://example.com/a");
		expect(shared.files.map((f) => f.name)).toEqual(["note.txt"]);
	});

	it("doesn't repeat a link that is already in the text, and uses the title only when there is nothing else", () => {
		const form = new FormData();
		form.set("text", "See https://example.com/a");
		form.set("url", "https://example.com/a");
		expect(readShareForm(form).text).toBe("See https://example.com/a");
		expect(sharedText({ title: "Just a title", text: "", url: "" })).toBe("Just a title");
	});

	it("ignores fields that aren't what they should be, and caps how much it takes", () => {
		const form = new FormData();
		form.set("text", "x".repeat(MAX_SHARED_TEXT + 50));
		form.append("files", "not a file");
		for (let i = 0; i < MAX_SHARED_FILES + 3; i++) form.append("files", new File(["a"], `f${i}.txt`));
		const shared = readShareForm(form);
		expect(shared.text).toHaveLength(MAX_SHARED_TEXT);
		expect(shared.files).toHaveLength(MAX_SHARED_FILES);
	});
});

describe("handing a share from the service worker to the page", () => {
	it("stores it, gives it back once, and leaves nothing behind", async () => {
		const caches = fakeCaches();
		const files = [new File(["one"], "one.txt", { type: "text/plain" }), new File([new Uint8Array([1, 2])], "pic.png", { type: "image/png" })];
		await storeShare(caches, "abc", { text: "hi", files });

		const taken = await takeShare(caches, "abc");
		expect(taken?.text).toBe("hi");
		expect(taken?.files.map((f) => [f.name, f.type, f.size])).toEqual([["one.txt", "text/plain", 3], ["pic.png", "image/png", 2]]);
		expect(await taken?.files[0]?.text()).toBe("one");
		expect(caches.names()).toEqual([]);
		expect(await takeShare(caches, "abc")).toBeNull();
	});

	it("gives nothing for an id it never stored", async () => {
		expect(await takeShare(fakeCaches(), "nope")).toBeNull();
	});
});
