import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PQr from "./PQr.vue";

const mountQr = async (props: { value: string; crop?: boolean }) => {
	const wrapper = mount(PQr, { props: { label: "QR code", ...props } });
	await flushPromises();
	return wrapper;
};

describe("PQr", () => {
	it("draws the code as a chip: black on a white well with a 4-module quiet zone", async () => {
		const qr = await mountQr({ value: "https://pastedeck.example/#maple-river-tiger-cloud" });
		const chip = qr.find("[data-test=qr-chip]");
		expect(chip.attributes("role")).toBe("img");
		expect(chip.attributes("aria-label")).toBe("QR code");
		const svg = qr.find("[data-test=qr-well] svg");
		expect(svg.exists()).toBe(true);
		expect(svg.find("rect").attributes("fill")).toBe("#fff");
		expect(svg.findAll("path").some((p) => p.attributes("fill") === "#000")).toBe(true);
		expect(svg.find("text").text()).toBe("PD");
		// Pins and silkscreen sit outside the well.
		expect(qr.find("[data-test=qr-well] .qc-pins").exists()).toBe(false);
		expect(qr.findAll(".qc-pins")).toHaveLength(4);
	});

	it("labels the chip from what it encodes", async () => {
		const room = await mountQr({ value: "https://pastedeck.example/#maple-river-tiger-cloud" });
		const attendee = await mountQr({ value: "https://pastedeck.example/#event=abc.key" });
		const host = await mountQr({ value: "https://pastedeck.example/#event=abc.key.token" });
		expect(room.find("[data-test=qr-silk]").text()).toBe("JOIN · 4 WORDS");
		expect(attendee.find("[data-test=qr-silk]").text()).toBe("SCAN TO JOIN");
		expect(host.find("[data-test=qr-silk]").text()).toBe("HOST LINK · PRIVATE");
	});

	it("draws crop marks only when asked (the projector)", async () => {
		const plain = await mountQr({ value: "https://pastedeck.example/#event=abc.key" });
		const cropped = await mountQr({ value: "https://pastedeck.example/#event=abc.key", crop: true });
		expect(plain.findAll(".qc-mark")).toHaveLength(0);
		expect(cropped.findAll(".qc-mark")).toHaveLength(4);
	});
});
