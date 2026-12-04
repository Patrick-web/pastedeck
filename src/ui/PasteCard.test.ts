import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PasteCard from "./PasteCard.vue";
import type { ListedPaste } from "../pastes/types";
import type { Delivery, TimelineEntry } from "../timeline/types";

const NOW = Date.UTC(2026, 11, 4, 12);

function entry(paste: ListedPaste, over: Partial<TimelineEntry> = {}): TimelineEntry {
	return { id: paste.id, paste, from: "zz", fromName: "Phone", at: NOW - 5 * 60_000, to: "everyone", ...over };
}
const text = (text_content: string, paste_type: "text" | "code" = "text"): ListedPaste => ({
	id: crypto.randomUUID(),
	live_paste: true,
	paste_type,
	text_content,
});
const file = (paste_type: "image" | "file", file_name: string): ListedPaste => ({
	id: crypto.randomUUID(),
	live_paste: true,
	paste_type,
	text_content: file_name,
	file_name,
	file_type: "application/octet-stream",
	file_size: 2048,
	file_buffer: new ArrayBuffer(0),
	file_url: "blob:local#1",
});
const mountCard = (e: TimelineEntry, names: Record<string, string> = {}) =>
	mount(PasteCard, { props: { entry: e, now: NOW, names }, global: { directives: { highlightjs: {} } } });

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("PasteCard: who and when", () => {
	it("shows the sender and how long ago it arrived", () => {
		const card = mountCard(entry(text("hi")));
		expect(card.find("[data-test=sender]").text()).toBe("Phone");
		expect(card.find("[data-test=time]").text()).toBe("5 min");
	});

	it("shows your own pastes as yours, with who they went to", () => {
		const card = mountCard(entry(text("hi"), { from: "me", to: "bb", delivery: {} }), { bb: "Tablet" });
		expect(card.find("[data-test=sender]").text()).toBe("You");
		expect(card.text()).toContain("→ Tablet");
	});
});

describe("PasteCard: text", () => {
	it("never renders text as HTML", () => {
		const card = mountCard(entry(text("<img src=x onerror=alert(1)>")));
		expect(card.find("img").exists()).toBe(false);
		expect(card.find("[data-test=paste-text]").text()).toBe("<img src=x onerror=alert(1)>");
	});

	it("copies text", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const card = mountCard(entry(text("copy me")));

		await card.find("[data-test=copy]").trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith("copy me");
		expect(card.find("[data-test=copy]").text()).toContain("Copied");
	});

	it("renders formatted text from the safe subset", () => {
		const card = mountCard(entry(text("# Notes\n- **one**\n- two")));
		expect(card.find("strong").text()).toBe("one");
	});

	it("shows code highlighted, as text", () => {
		const card = mountCard(entry(text("const a = 1;", "code")));
		expect(card.find("[data-test=paste-code] code").text()).toBe("const a = 1;");
	});
});

describe("PasteCard: links", () => {
	it("never contacts another site about a link", async () => {
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		const card = mountCard(entry(text("https://example.com/page")));
		await flushPromises();

		expect(fetch).not.toHaveBeenCalled();
		expect(card.findAll("img").every((img) => !img.attributes("src")?.startsWith("http"))).toBe(true);
	});

	it("opens a link typed without a scheme on its own site", async () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const card = mountCard(entry(text("example.com")));

		await card.find("[data-test=open-link]").trigger("click");

		expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
	});

	it("offers no link button for plain text or other schemes", () => {
		expect(mountCard(entry(text("just some words"))).find("[data-test=open-link]").exists()).toBe(false);
		expect(mountCard(entry(text("javascript:alert(1)"))).find("[data-test=open-link]").exists()).toBe(false);
	});

	it("has no link previews", () => {
		expect(mountCard(entry(text("https://example.com"))).find("[data-test=show-preview]").exists()).toBe(false);
	});
});

describe("PasteCard: images and files", () => {
	it("opens an image in the viewer", async () => {
		const e = entry(file("image", "photo.jpg"));
		const card = mountCard(e);

		await card.find("[data-test=paste-image]").trigger("click");
		await card.find("[data-test=view]").trigger("click");

		expect(card.emitted("open")).toEqual([[e], [e]]);
	});

	it("saves a file from its local blob URL under its own name", () => {
		const card = mountCard(entry(file("file", "report.pdf")));
		const save = card.find("[data-test=save]");

		expect(save.attributes("href")).toBe("blob:local#1");
		expect(save.attributes("download")).toBe("report.pdf");
		expect(card.text()).toContain("2 KB");
	});

	it("offers no save for your own files", () => {
		const card = mountCard(entry(file("file", "mine.pdf"), { from: "me", delivery: {} }));
		expect(card.find("[data-test=save]").exists()).toBe(false);
	});
});

describe("PasteCard: delivery of your pastes", () => {
	const d = (state: Delivery["state"], bytes: number): Delivery => ({ state, bytes, total: 100 });
	const own = (delivery: Record<string, Delivery>) => entry(text("hi"), { from: "me", delivery });

	it("shows progress and who has it", () => {
		const card = mountCard(own({ a: d("sent", 100), b: d("sending", 50) }));
		expect(card.find("[data-test=delivery]").text()).toBe("Sending 75% · 1 of 2 have it");
	});

	it("says Sent", () => {
		expect(mountCard(own({ a: d("sent", 100) })).find("[data-test=delivery]").text()).toBe("Sent");
	});

	it("offers to send a failed paste again", async () => {
		const e = own({ a: d("failed", 10) });
		const card = mountCard(e);

		expect(card.find("[data-test=delivery]").text()).toBe("Failed");
		await card.find("[data-test=retry]").trigger("click");

		expect(card.emitted("retry")).toEqual([[e]]);
	});

	it("shows no delivery on other devices' pastes", () => {
		expect(mountCard(entry(text("hi"))).find("[data-test=delivery]").exists()).toBe(false);
	});
});
