import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import EventPresenter from "./EventPresenter.vue";

const props = { attendeeLink: "https://pastedeck.example/#event=abc.key", origin: "https://pastedeck.example", capacity: 50, phase: "live" as const, attendees: 3 };
let wrapper: VueWrapper | null = null;

afterEach(() => {
	wrapper?.unmount();
	wrapper = null;
});

describe("EventPresenter", () => {
	it("shows the attendee QR as a chip with crop marks, wired to the count and the latest post", async () => {
		wrapper = mount(EventPresenter, { props, attachTo: document.body });
		await flushPromises();

		expect(wrapper.find("[data-test=qr-silk]").text()).toBe("SCAN TO JOIN");
		expect(wrapper.findAll(".qc-mark")).toHaveLength(4);
		expect(wrapper.findAll("[data-test=presenter-wires] polyline")).toHaveLength(2);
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
