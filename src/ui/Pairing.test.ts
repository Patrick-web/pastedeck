import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Pairing from "./Pairing.vue";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("Pairing", () => {
	it("shows the words and a QR code drawn here", async () => {
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });
		await flushPromises();

		expect(wrapper.findAll("[data-test=pair-words] span").map((w) => w.text())).toEqual(["maple", "river", "tiger", "cloud"]);
		expect(wrapper.find("[data-test=pair-qr] svg").exists()).toBe(true);
		expect(fetch).not.toHaveBeenCalled();
	});

	it("says it is waiting while you are alone, and how many devices are here once others joined", async () => {
		const wrapper = mount(Pairing, { props: { code: "maple-river-tiger-cloud" } });
		expect(wrapper.find("[data-test=pair-status]").text()).toBe("Waiting…");

		await wrapper.setProps({ others: 1 });
		expect(wrapper.find("[data-test=pair-status]").text()).toBe("2 devices here");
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

	it("shows a chosen name's words, copies them with spaces and shares a link that survives non-ASCII", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		const share = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText }, share });
		const wrapper = mount(Pairing, { props: { code: "gdg-ke-2027-café" } });

		expect(wrapper.findAll("[data-test=pair-words] span").map((w) => w.text())).toEqual(["gdg", "ke", "2027", "café"]);
		await wrapper.find("[data-test=copy-words]").trigger("click");
		await wrapper.find("[data-test=share-link]").trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith("gdg ke 2027 café");
		expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: `${location.origin}/#gdg-ke-2027-caf%C3%A9` }));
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
