import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PasteCard from "./PasteCard.vue";
import type { TextPaste } from "../pastes/types";

function textPaste(text_content: string): TextPaste {
	return { id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content };
}

function mountCard(text: string) {
	return mount(PasteCard, {
		props: { paste: textPaste(text) },
		global: { directives: { highlightjs: {} } },
	});
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("PasteCard links", () => {
	it("never contacts another site about a link", async () => {
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		const card = mountCard("https://example.com/page");
		await flushPromises();

		expect(fetch).not.toHaveBeenCalled();
		expect(card.findAll("img").every((img) => !img.attributes("src")?.startsWith("http"))).toBe(true);
	});

	it("opens a link typed without a scheme on its own site", async () => {
		const open = vi.spyOn(window, "open").mockImplementation(() => null);
		const card = mountCard("example.com");

		await card.find("[data-test=open-link]").trigger("click");

		expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
	});

	it("offers no link button for plain text", () => {
		expect(mountCard("just some words").find("[data-test=open-link]").exists()).toBe(false);
	});

	it("has no link previews", () => {
		const card = mountCard("https://example.com");

		expect(card.find("[data-test=show-preview]").exists()).toBe(false);
	});
});
