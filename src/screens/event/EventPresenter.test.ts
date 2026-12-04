import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import EventPresenter from "./EventPresenter.vue";

const props = { attendeeLink: "https://pastedeck.example/#event=abc.key", capacity: 50, phase: "live" as const, attendees: 3 };
let wrapper: VueWrapper | null = null;

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
});

describe("EventPresenter", () => {
	it("shows the attendee QR as a chip with crop marks, wired to the count", async () => {
		wrapper = mount(EventPresenter, { props, attachTo: document.body });
		await flushPromises();

		expect(wrapper.find("[data-test=qr-silk]").text()).toBe("SCAN TO JOIN");
		expect(wrapper.findAll(".qc-mark")).toHaveLength(4);
		expect(wrapper.findAll("[data-test=presenter-wires] polyline")).toHaveLength(1);
	});

	it("shows no link text and no latest post: just the QR, the call to scan and the count", async () => {
		wrapper = mount(EventPresenter, { props, attachTo: document.body });
		await flushPromises();

		const text = wrapper.text();
		expect(text).not.toContain("pastedeck.example");
		expect(text).not.toMatch(/latest|nothing posted/i);
		expect(wrapper.find("[data-test=presenter-latest]").exists()).toBe(false);
		expect(wrapper.find("[data-test=presenter-cta]").text()).toBe("Scan to get everything I share");
		expect(wrapper.find("[data-test=presenter-count]").text()).toMatch(/3\s*connected/);
	});

	it("drops the QR and its wires once the event is gone", async () => {
		wrapper = mount(EventPresenter, { props, attachTo: document.body });
		await flushPromises();
		await wrapper.setProps({ phase: "expired" });
		await flushPromises();

		expect(wrapper.find("[data-test=qr-chip]").exists()).toBe(false);
		expect(wrapper.find("[data-test=presenter-wires]").exists()).toBe(false);
	});
});
