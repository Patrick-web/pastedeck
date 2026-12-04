import { afterEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import TextUploader from "./TextUploader.vue";
import CodeUploader from "./CodeUploader.vue";

function fakeSocket(connected = true) {
	const sent = [];
	return { connected, sent, emit: (event, data) => sent.push(data) };
}

afterEach(() => {
	delete window.socket;
});

describe.each([
	["TextUploader", TextUploader, "emitText", "text"],
	["CodeUploader", CodeUploader, "emitCode", "code"],
])("%s", (_name, Component, emitMethod, type) => {
	it("sends the typed text as one paste and clears the box", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(Component);
		await wrapper.find("textarea").setValue("hello");

		expect(await wrapper.vm[emitMethod]()).toBe("sent");
		expect(window.socket.sent).toHaveLength(1);
		expect(window.socket.sent[0]).toMatchObject({ paste_type: type, text_content: "hello" });
		expect(typeof window.socket.sent[0].id).toBe("string");
		expect(wrapper.find("textarea").element.value).toBe("");
	});

	it("does not send empty text", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(Component);
		await wrapper.find("textarea").setValue("   ");

		expect(await wrapper.vm[emitMethod]()).toBe("empty");
		expect(window.socket.sent).toEqual([]);
	});

	it("keeps the text when offline", async () => {
		window.socket = fakeSocket(false);
		const wrapper = mount(Component);
		await wrapper.find("textarea").setValue("hello");

		expect(await wrapper.vm[emitMethod]()).toBe("not-connected");
		expect(wrapper.find("textarea").element.value).toBe("hello");
	});
});
