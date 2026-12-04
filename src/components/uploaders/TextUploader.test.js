import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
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

describe("TextUploader paste button", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("pastes from the clipboard", async () => {
		vi.stubGlobal("navigator", { clipboard: { readText: vi.fn().mockResolvedValue("  from clipboard ") } });
		const wrapper = mount(TextUploader, withChannel(fakeChannel()));

		await wrapper.find("[data-test=paste-clipboard]").trigger("click");
		await flushPromises();

		expect(wrapper.find("textarea").element.value).toBe("from clipboard");
	});

	it("explains, without a pop-up, when the clipboard can't be read", async () => {
		const alert = vi.fn();
		vi.stubGlobal("alert", alert);
		vi.stubGlobal("navigator", { clipboard: { readText: vi.fn().mockRejectedValue(new Error("NotAllowedError")) } });
		const wrapper = mount(TextUploader, withChannel(fakeChannel()));

		await wrapper.find("[data-test=paste-clipboard]").trigger("click");
		await flushPromises();

		expect(alert).not.toHaveBeenCalled();
		expect(wrapper.find("[data-test=clipboard-error]").text()).toMatch(/couldn't read the clipboard/i);
	});
});
