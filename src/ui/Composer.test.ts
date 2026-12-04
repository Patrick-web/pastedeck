import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Composer from "./Composer.vue";
import type { Paste, SendResult } from "../pastes/types";

function setup(results: SendResult[] = [], props: Record<string, unknown> = {}) {
	const sent: Paste[] = [];
	const send = vi.fn(async (paste: Paste) => {
		sent.push(paste);
		return results.shift() ?? "sent";
	});
	const wrapper = mount(Composer, { props: { send, ...props } });
	return { wrapper, sent, send };
}

function attach(wrapper: ReturnType<typeof setup>["wrapper"], files: File[]) {
	const input = wrapper.find("[data-test=file-input]");
	Object.defineProperty(input.element, "files", { value: files, configurable: true });
	return input.trigger("change");
}

beforeEach(() => {
	URL.createObjectURL = vi.fn(() => "blob:preview");
	URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe("Composer", () => {
	it("sends typed text and clears the field", async () => {
		const { wrapper, sent } = setup();
		await wrapper.find("[data-test=composer-text]").setValue("hello");

		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ paste_type: "text", text_content: "hello" });
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("");
		expect(wrapper.find("[data-test=send-result]").text()).toBe("Sent");
		expect(wrapper.emitted("sent")).toHaveLength(1);
	});

	it("won't send nothing", async () => {
		const { wrapper, send } = setup();
		expect(wrapper.find("[data-test=send]").attributes("disabled")).toBeDefined();
		await wrapper.find("form").trigger("submit");
		expect(send).not.toHaveBeenCalled();
	});

	it("sends pasted code as code, and can be switched back to text", async () => {
		const { wrapper, sent } = setup();
		const field = wrapper.find("[data-test=composer-text]");
		const code = "function f(a) {\n  return a + 1;\n}";
		await field.trigger("paste", { clipboardData: { files: [], getData: () => code } });
		await field.setValue(code);
		expect(wrapper.find("[data-test=kind]").text()).toBe("Code");

		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent[0]?.paste_type).toBe("code");

		await field.setValue(code);
		await field.trigger("paste", { clipboardData: { files: [], getData: () => code } });
		await wrapper.find("[data-test=kind]").trigger("click");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent[1]?.paste_type).toBe("text");
	});

	it("sends each attached file as its own paste, images as images", async () => {
		const { wrapper, sent } = setup();
		await attach(wrapper, [new File(["ab"], "a.png", { type: "image/png" }), new File(["xyz"], "b.pdf", { type: "application/pdf" })]);
		expect(wrapper.findAll("[data-test=attached]")).toHaveLength(2);

		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(sent.map((p) => p.paste_type)).toEqual(["image", "file"]);
		expect(sent[1]).toMatchObject({ file_name: "b.pdf", file_size: 3 });
		expect(wrapper.findAll("[data-test=attached]")).toHaveLength(0);
	});

	it("won't send a file over the limit", async () => {
		const { wrapper, sent } = setup([], { maxBytes: 2 });
		await attach(wrapper, [new File(["xyz"], "big.bin"), new File(["a"], "ok.txt")]);

		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(sent.map((p) => (p.paste_type === "file" ? p.file_name : ""))).toEqual(["ok.txt"]);
	});

	it("keeps the draft when nothing was sent, and says why", async () => {
		const { wrapper } = setup(["no-peers"]);
		await wrapper.find("[data-test=composer-text]").setValue("keep me");

		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("keep me");
		expect(wrapper.find("[data-test=send-result]").text()).toBe("No devices connected. Nothing sent");
	});

	it("has a terse message for every result", async () => {
		for (const [result, text] of [
			["not-connected", "Not connected. Nothing sent"],
			["too-big", "Too big. Nothing sent"],
			["failed", "Connection dropped. Not all sent"],
		] as const) {
			const { wrapper } = setup([result]);
			await wrapper.find("[data-test=composer-text]").setValue("x");
			await wrapper.find("form").trigger("submit");
			await flushPromises();
			expect(wrapper.find("[data-test=send-result]").text()).toBe(text);
		}
	});

	it("says Posted and Event full when used to post", async () => {
		const { wrapper } = setup(["sent", "full"], { label: "Post" });
		const field = wrapper.find("[data-test=composer-text]");
		await field.setValue("a");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").text()).toBe("Posted");

		await field.setValue("b");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").text()).toBe("Event full. Nothing posted");
	});

	it("stays off while blocked, keeping the draft", async () => {
		const { wrapper, send } = setup([], { blocked: "Reconnecting" });
		await wrapper.find("[data-test=composer-text]").setValue("later");

		await wrapper.find("form").trigger("submit");

		expect(send).not.toHaveBeenCalled();
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("Reconnecting");
		expect(wrapper.text()).toContain("Reconnecting");
	});

	it("frees image previews when a file is removed", async () => {
		const { wrapper } = setup();
		await attach(wrapper, [new File(["ab"], "a.png", { type: "image/png" })]);

		await wrapper.find("[data-test=attached] button").trigger("click");

		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
	});
});
