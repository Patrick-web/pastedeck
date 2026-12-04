import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import TextUploader from "./TextUploader.vue";
import CodeUploader from "./CodeUploader.vue";
import { fakeChannel, withChannel } from "../../test/fakes";

describe.each([
	["TextUploader", TextUploader, "emitText", "text"],
	["CodeUploader", CodeUploader, "emitCode", "code"],
])("%s", (_name, Component, emitMethod, type) => {
	it("sends the typed text as one paste and clears the box", async () => {
		const channel = fakeChannel();
		const wrapper = mount(Component, withChannel(channel));
		await wrapper.find("textarea").setValue("hello");

		expect(await wrapper.vm[emitMethod]()).toBe("sent");
		expect(channel.sent).toHaveLength(1);
		expect(channel.sent[0]).toMatchObject({ paste_type: type, text_content: "hello" });
		expect(typeof channel.sent[0].id).toBe("string");
		expect(wrapper.find("textarea").element.value).toBe("");
	});

	it("does not send empty text", async () => {
		const channel = fakeChannel();
		const wrapper = mount(Component, withChannel(channel));
		await wrapper.find("textarea").setValue("   ");

		expect(await wrapper.vm[emitMethod]()).toBe("empty");
		expect(channel.sent).toEqual([]);
	});

	it("keeps the text when offline", async () => {
		const channel = fakeChannel({ connected: false });
		const wrapper = mount(Component, withChannel(channel));
		await wrapper.find("textarea").setValue("hello");

		expect(await wrapper.vm[emitMethod]()).toBe("not-connected");
		expect(wrapper.find("textarea").element.value).toBe("hello");
	});
});
