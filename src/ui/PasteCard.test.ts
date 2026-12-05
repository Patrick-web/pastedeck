import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PasteCard from "./PasteCard.vue";
import type { ListedPaste } from "../pastes/types";
import type { Delivery, TimelineEntry } from "../timeline/types";
import { deviceColourVar } from "../room/deviceColour";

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
const mountCard = (e: TimelineEntry, names: Record<string, string> = {}, more: { number?: number; devices?: string[]; hideSender?: boolean; quietSent?: boolean } = {}) =>
	mount(PasteCard, { props: { entry: e, now: NOW, names, ...more }, global: { directives: { highlightjs: {} } } });

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("PasteCard: who and when", () => {
	it("names another device in its own colour, and yourself in the ink", () => {
		const theirs = mountCard(entry(text("hi"), { from: "Xy3_9-kQ" })).find("[data-test=sender]");
		expect(theirs.attributes("style")).toContain(`--who: ${deviceColourVar("Xy3_9-kQ")}`);
		const mine = mountCard(entry(text("hi"), { from: "me", fromName: "You" })).find("[data-test=sender]");
		expect(mine.attributes("style") ?? "").not.toContain("--who");
	});

	it("marks the card with its kind's colour", () => {
		expect(mountCard(entry(text("x", "code"))).find("[data-test=paste-card]").attributes("style")).toContain("--kind: var(--pd-kind-code)");
		expect(mountCard(entry(file("file", "a.zip"))).find("[data-test=paste-card]").attributes("style")).toContain("--kind: var(--pd-kind-file)");
		expect(mountCard(entry(text("plain words"))).find("[data-test=paste-card]").attributes("style") ?? "").not.toContain("--kind");
	});

	it("shows the sender on the left and when it arrived on the right", () => {
		const card = mountCard(entry(text("hi")));
		expect(card.find("[data-test=sender]").text()).toBe("Phone");
		expect(card.find("[data-test=time]").text()).toBe("5 min");
		expect(card.find("[data-test=time]").attributes("datetime")).toBe(new Date(NOW - 5 * 60_000).toISOString());
		expect(card.find(".head").element.lastElementChild?.getAttribute("data-test")).toBe("time");
	});

	it("doesn't say your paste went to everyone, only when it went to one device", () => {
		const card = mountCard(entry(text("hi"), { from: "me", to: "everyone", delivery: {} }));
		expect(card.find("[data-test=sender]").text()).toBe("You");
		expect(card.text()).not.toMatch(/everyone|→/i);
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

	it("boxes text like code, with Copy in the box's corner and no footer when nothing else is needed", () => {
		for (const [content, kind] of [["plain words", "text"], ["# Notes\n- one", "text"], ["482913", "text"], ["a = 1", "code"]] as const) {
			const card = mountCard(entry(text(content, kind), { from: "me", delivery: { e: { state: "sent", bytes: 1, total: 1 } } }), {}, { quietSent: true });
			expect(card.find(".body [data-test=copy]").exists(), content).toBe(true);
			expect(card.find(".body .box").exists(), content).toBe(true);
			expect(card.find("footer").exists(), content).toBe(false);
		}
		// A link keeps Copy beside Open.
		const link = mountCard(entry(text("https://example.com/a")));
		expect(link.find("footer [data-test=copy]").exists()).toBe(true);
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
		expect(card.text()).toContain("002 KB");
	});

	it("offers no save for your own files", () => {
		const card = mountCard(entry(file("file", "mine.pdf"), { from: "me", delivery: {} }));
		expect(card.find("[data-test=save]").exists()).toBe(false);
	});

	it("puts a labelled Save next to View on images, yours too, not only in the viewer", () => {
		for (const from of ["zz", "me"]) {
			const card = mountCard(entry(file("image", "photo.jpg"), { from, delivery: {} }));
			const save = card.find("[data-test=save]");
			expect(save.exists(), from).toBe(true);
			expect(save.text()).toBe("Save");
			expect(save.attributes("download")).toBe("photo.jpg");
			expect(card.find("[data-test=view]").exists()).toBe(true);
		}
	});
});

describe("PasteCard: board marks", () => {
	it("has no type tag, silkscreen text or decoration: the box shows what it is", () => {
		const card = mountCard(entry(text("hi")), {}, { number: 3 });
		expect(card.find("[data-test=chip]").exists()).toBe(false);
		expect(card.find("[data-test=silk]").exists()).toBe(false);
		for (const deco of [".pins", ".pin1", ".trace", ".via"]) expect(card.find(deco).exists(), deco).toBe(false);
	});

	it("shows code in a terminal with line numbers", () => {
		const card = mountCard(entry(text("a\nb\nc", "code")));
		expect(card.find("[data-test=gutter]").text()).toBe("1\n2\n3");
		expect(card.find("[data-test=gutter]").attributes("aria-hidden")).toBe("true");
		expect(card.find("[data-test=paste-code]").text()).not.toMatch(/code|lines/i);
	});

	it("can leave out the sender when every post is from the same person, and then has no header", () => {
		const card = mountCard(entry(text("hi")), {}, { hideSender: true });
		expect(card.find("[data-test=sender]").exists()).toBe(false);
		expect(card.find("header").exists()).toBe(false);
		const own = mountCard(entry(text("hi"), { from: "me", delivery: { e: { state: "sent", bytes: 1, total: 1 } } }), {}, { hideSender: true });
		expect(own.text()).not.toMatch(/everyone/i);
	});

	it("can show delivery only while it needs attention: not once sent", () => {
		const sent = mountCard(entry(text("hi"), { from: "me", delivery: { e: { state: "sent", bytes: 1, total: 1 } } }), {}, { quietSent: true });
		expect(sent.find("[data-test=delivery]").exists()).toBe(false);
		const failed = mountCard(entry(text("hi"), { from: "me", delivery: { e: { state: "failed", bytes: 0, total: 1 } } }), {}, { quietSent: true });
		expect(failed.find("[data-test=delivery]").exists()).toBe(true);
	});
});

describe("PasteCard: delivery of your pastes", () => {
	const d = (state: Delivery["state"], bytes: number): Delivery => ({ state, bytes, total: 100 });
	const own = (delivery: Record<string, Delivery>) => entry(text("hi"), { from: "me", delivery });

	it("in a room, lights one LED per device, numbered as on the board, and keeps the sentence for screen readers", () => {
		const card = mountCard(own({ r2: d("sending", 50), r1: d("sent", 100) }), { r1: "Phone", r2: "Tablet" }, { devices: ["r1", "r2"] });
		const leds = card.findAll("[data-test=led]");
		expect(leds.map((l) => l.text())).toEqual(["", ""]);
		expect(leds[1]!.attributes("title")).toBe("D2 Tablet: sending 50%");
		expect(leds[0]!.classes()).toContain("led-sent");
		expect(card.find("[data-test=delivery]").text()).toBe("SENDING 75% · 1 OF 2");
		expect(card.find("[data-test=delivery]").classes()).toContain("sr-only");
	});

	it("keeps a device's number after it leaves", async () => {
		const card = mountCard(own({ k2: d("failed", 10), k3: d("sent", 100) }), {}, { devices: ["k1", "k2", "k3"] });
		await card.setProps({ devices: ["k1", "k3"] });
		expect(card.findAll("[data-test=led]").map((l) => l.attributes("title")?.slice(0, 2))).toEqual(["D2", "D3"]);
	});

	it("keeps the delivery line on event posts", () => {
		const card = mountCard(own({ event: d("sending", 7) }));
		expect(card.find("[data-test=led]").exists()).toBe(false);
		expect(card.find("[data-test=delivery-line]").text()).toBe("SENDING 007%");
		expect(card.find("[data-test=delivery]").text()).toBe("SENDING 7%");
	});

	it("shows progress and who has it", () => {
		const card = mountCard(own({ a: d("sent", 100), b: d("sending", 50) }));
		expect(card.find("[data-test=delivery]").text()).toBe("SENDING 75% · 1 OF 2");
	});

	it("says SENT", () => {
		expect(mountCard(own({ a: d("sent", 100) })).find("[data-test=delivery]").text()).toBe("SENT");
	});

	it("offers to send a failed paste again", async () => {
		const e = own({ a: d("failed", 10) });
		const card = mountCard(e);

		expect(card.find("[data-test=delivery]").text()).toBe("FAILED");
		await card.find("[data-test=retry]").trigger("click");

		expect(card.emitted("retry")).toEqual([[e]]);
	});

	it("shows no delivery on other devices' pastes", () => {
		expect(mountCard(entry(text("hi"))).find("[data-test=delivery]").exists()).toBe(false);
	});
});

describe("PasteCard: long text", () => {
	/** jsdom has no layout: make every clamped box report more text than it shows. */
	function overflowing(more: boolean) {
		vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(more ? 400 : 100);
		vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
	}

	it("offers Show all when the text is cut off, and opens it", async () => {
		overflowing(true);
		const card = mountCard(entry(text("long words ".repeat(400))));
		await flushPromises();
		const more = card.find("[data-test=show-all]");
		expect(more.text()).toBe("Show all");
		expect(more.attributes("aria-expanded")).toBe("false");
		await more.trigger("click");
		expect(card.find("[data-test=paste-text]").classes()).toContain("open");
		expect(card.find("[data-test=show-all]").text()).toBe("Show less");
	});

	it("doesn't offer Show all when everything fits", async () => {
		overflowing(false);
		const card = mountCard(entry(text("short")));
		await flushPromises();
		expect(card.find("[data-test=show-all]").exists()).toBe(false);
	});

	it("shortens a long file name in the middle, keeping its end", () => {
		const card = mountCard(entry(file("file", "Q3-2027 Northwind board pack FINAL v12 reviewed by legal.pdf")));
		expect(card.find(".file-name").text()).toMatch(/^Q3-2027.*….*legal\.pdf$/);
	});
});
