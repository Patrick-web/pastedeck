import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import UploadContainer from "./UploadContainer.vue";
import { fakeChannel, withChannel } from "../test/fakes";

async function emitText(text, channel) {
	const wrapper = mount(UploadContainer, { props: { showContainer: true }, ...withChannel(channel) });
	await wrapper.find("textarea").setValue(text);
	await wrapper.find("[data-test=emit]").trigger("click");
	await flushPromises();
	return wrapper;
}

const status = (wrapper) => wrapper.find("[data-test=send-status]").text();

describe("UploadContainer", () => {
	it("confirms when a paste was sent", async () => {
		const channel = fakeChannel();

		expect(status(await emitText("hello", channel))).toMatch(/sent/i);
	});

	it("says there is nothing to send", async () => {
		const channel = fakeChannel();

		expect(status(await emitText("  ", channel))).toMatch(/nothing to send/i);
	});

	it("says when it is not connected", async () => {
		const channel = fakeChannel({ connected: false });

		expect(status(await emitText("hello", channel))).toMatch(/not connected/i);
	});

	it("says when a text is too big to send", async () => {
		const channel = fakeChannel({ refuse: "too-big" });

		expect(status(await emitText("hello", channel))).toMatch(/too big/i);
	});

	it("says when no other device is connected", async () => {
		const channel = fakeChannel({ refuse: "no-peers" });

		expect(status(await emitText("hello", channel))).toMatch(/no other devices/i);
	});

	it("says when the event has no room for more", async () => {
		const channel = fakeChannel({ refuse: "full" });

		expect(status(await emitText("hello", channel))).toMatch(/event is full/i);
	});

	it("keeps typed text when switching to another type and back", async () => {
		const wrapper = mount(UploadContainer, { props: { showContainer: true }, ...withChannel(fakeChannel()) });
		await wrapper.find("textarea").setValue("half-written note");

		await wrapper.find("[data-test=tab-files]").trigger("click");
		await wrapper.find("[data-test=tab-text]").trigger("click");

		expect(wrapper.find("textarea").element.value).toBe("half-written note");
	});

	it("says when the connection dropped while sending", async () => {
		const channel = fakeChannel({ refuse: "failed" });

		expect(status(await emitText("hello", channel))).toMatch(/connection dropped/i);
	});
});
