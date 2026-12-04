import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Pairing from "./Pairing.vue";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("Pairing", () => {
	it("shows the four words and a QR code drawn here", async () => {
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });
		await flushPromises();

		expect(wrapper.findAll("[data-test=pair-words] span").map((w) => w.text())).toEqual(["maple", "river", "tiger", "cloud"]);
		expect(wrapper.find("[data-test=pair-qr] svg").exists()).toBe(true);
		expect(fetch).not.toHaveBeenCalled();
	});

	it("draws the QR as a chip, with no tiny label under it", async () => {
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });
		await flushPromises();

		expect(wrapper.find("[data-test=pair-qr]").classes()).toContain("qr-chip");
		expect(wrapper.find("[data-test=qr-silk]").exists()).toBe(false);
	});

	it("copies the words", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });

		await wrapper.find("[data-test=copy-words]").trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith("maple river tiger cloud");
		expect(wrapper.find("[data-test=copy-words]").text()).toBe("Copied");
	});

	it("shares the room link, or copies it where sharing isn't available", async () => {
		const share = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { share });
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });
		await wrapper.find("[data-test=share-link]").trigger("click");
		expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: `${location.origin}/#maple-river-tiger-cloud` }));

		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		await wrapper.find("[data-test=share-link]").trigger("click");
		await flushPromises();
		expect(writeText).toHaveBeenCalledWith(`${location.origin}/#maple-river-tiger-cloud`);
		expect(wrapper.find("[data-test=share-link]").text()).toBe("Link copied");
	});
});
