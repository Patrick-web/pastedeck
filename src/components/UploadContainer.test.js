import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import UploadContainer from "./UploadContainer.vue";

function fakeSocket(connected = true) {
	const sent = [];
	return { connected, sent, emit: (event, data) => sent.push(data) };
}

async function emitText(text) {
	const wrapper = mount(UploadContainer, { props: { showContainer: true } });
	await wrapper.find("textarea").setValue(text);
	await wrapper.find("[data-test=emit]").trigger("click");
	await flushPromises();
	return wrapper;
}

const status = (wrapper) => wrapper.find("[data-test=send-status]").text();

afterEach(() => {
	delete window.socket;
});

describe("UploadContainer", () => {
	it("confirms when a paste was sent", async () => {
		window.socket = fakeSocket();

		expect(status(await emitText("hello"))).toMatch(/sent/i);
	});

	it("says there is nothing to send", async () => {
		window.socket = fakeSocket();

		expect(status(await emitText("  "))).toMatch(/nothing to send/i);
	});

	it("says when it is not connected", async () => {
		window.socket = fakeSocket(false);

		expect(status(await emitText("hello"))).toMatch(/not connected/i);
	});
});
