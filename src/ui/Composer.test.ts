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
	it("puts what another app shared into the draft, without sending it", async () => {
		const file = new File(["x"], "photo.png", { type: "image/png" });
		const { wrapper, send } = setup([], { prefill: { text: "From another app", files: [file] } });
		await flushPromises();

		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("From another app");
		expect(wrapper.findAll("[data-test=attached]").map((a) => a.text())).toEqual([expect.stringContaining("photo.png")]);
		expect(send).not.toHaveBeenCalled();
		expect(wrapper.emitted("prefilled")).toHaveLength(1);
	});

	it("adds a share to a draft already being typed", async () => {
		const { wrapper } = setup();
		await wrapper.find("[data-test=composer-text]").setValue("mine");
		await wrapper.setProps({ prefill: { text: "shared", files: [] } });
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("mine\nshared");
	});

	it("sends typed text and clears the field", async () => {
		const { wrapper, sent } = setup();
		await wrapper.find("[data-test=composer-text]").setValue("hello");

		await wrapper.find("form").trigger("submit");
		await flushPromises();

		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ paste_type: "text", text_content: "hello" });
		expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("");
		expect(wrapper.find("[data-test=send-result]").exists()).toBe(false);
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
		expect(wrapper.find("[data-test=kind]").text()).toBe("CODE");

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

	it("marks files sent together as one batch, and a single file as none", async () => {
		const { wrapper, sent } = setup();
		await attach(wrapper, [new File(["ab"], "a.png", { type: "image/png" }), new File(["xyz"], "b.pdf")]);
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		await attach(wrapper, [new File(["c"], "c.pdf")]);
		await wrapper.find("form").trigger("submit");
		await flushPromises();

		const batches = sent.map((p) => ("batch_id" in p ? p.batch_id : undefined));
		expect(batches[0]).toMatch(/^[0-9a-f-]{36}$/);
		expect(batches[1]).toBe(batches[0]);
		expect(batches[2]).toBeUndefined();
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
		expect(wrapper.find("[data-test=send-result]").text()).toBe("No one else here");
	});

	it("keeps the draft when the event refuses the post", async () => {
		for (const result of ["ended", "rate-limited", "not-allowed"] as const) {
			const { wrapper } = setup([result], { label: "Post" });
			await wrapper.find("[data-test=composer-text]").setValue("keep me");
			await wrapper.find("form").trigger("submit");
			await flushPromises();
			expect((wrapper.find("[data-test=composer-text]").element as HTMLTextAreaElement).value).toBe("keep me");
		}
	});

	it("has a terse message for every result", async () => {
		for (const [result, text] of [
			["not-connected", "Not connected"],
			["too-big", "Too big"],
			["failed", "Failed"],
			["ended", "Event ended"],
			["rate-limited", "Too fast · wait a moment"],
			["not-allowed", "Host link refused"],
		] as const) {
			const { wrapper } = setup([result]);
			await wrapper.find("[data-test=composer-text]").setValue("x");
			await wrapper.find("form").trigger("submit");
			await flushPromises();
			expect(wrapper.find("[data-test=send-result]").text()).toBe(text);
		}
	});

	it("says Event full when posting to a full event", async () => {
		const { wrapper } = setup(["sent", "full"], { label: "Post" });
		const field = wrapper.find("[data-test=composer-text]");
		await field.setValue("a");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").exists()).toBe(false);

		await field.setValue("b");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").text()).toBe("Event full");
	});

	it("stays off while blocked, keeping the draft", async () => {
		const { wrapper, send } = setup([], { blocked: "Reconnecting" });
		await wrapper.find("[data-test=composer-text]").setValue("later");

		await wrapper.find("form").trigger("submit");

		expect(send).not.toHaveBeenCalled();
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("Reconnecting");
		expect(wrapper.find("[data-test=composer-status]").text()).toBe("Reconnecting");
	});

	it("can leave the blocked reason to the screen's own status line", async () => {
		const { wrapper } = setup([], { blocked: "Reconnecting", showBlocked: false });
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("Reconnecting");
		expect(wrapper.find("[data-test=composer-status]").exists()).toBe(false);
	});

	it("shows a note about files only once a file is attached", async () => {
		const { wrapper } = setup([], { fileNote: "Live only: late joiners miss files" });
		expect(wrapper.find("[data-test=file-note]").exists()).toBe(false);
		await attach(wrapper, [new File(["xyz"], "notes.pdf")]);
		expect(wrapper.find("[data-test=file-note]").text()).toBe("Live only: late joiners miss files");
	});

	it("says Nothing to send while empty, and Too big when only oversized files are attached", async () => {
		const { wrapper } = setup([], { maxBytes: 2 });
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toBe("Nothing to send");
		await attach(wrapper, [new File(["xyz"], "big.bin")]);
		expect(wrapper.find("[data-test=send]").attributes("aria-label")).toMatch(/^Too big · /);
	});

	it("shows a status line with one action", async () => {
		const { wrapper } = setup([], { status: "Phone left", statusAction: "Send to everyone" });
		expect(wrapper.find("[data-test=composer-status]").text()).toContain("Phone left");
		await wrapper.find("[data-test=status-action]").trigger("click");
		expect(wrapper.emitted("status-action")).toHaveLength(1);
	});

	it("detects the type again after a send; a type picked by hand lasts one paste", async () => {
		const { wrapper, sent } = setup();
		const field = wrapper.find("[data-test=composer-text]");
		const code = "function f(a) {\n  return a + 1;\n}";
		await field.trigger("paste", { clipboardData: { files: [], getData: () => code } });
		await field.setValue(code);
		await wrapper.find("form").trigger("submit");
		await flushPromises();

		await field.setValue("note");
		expect(wrapper.find("[data-test=kind]").text()).toBe("TXT");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent.map((p) => p.paste_type)).toEqual(["code", "text"]);

		await field.setValue("plain words");
		await wrapper.find("[data-test=kind]").trigger("click");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		await field.setValue("more words");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent.map((p) => p.paste_type)).toEqual(["code", "text", "code", "text"]);
	});

	it("tags what is typed with its detected type", async () => {
		const { wrapper } = setup();
		const field = wrapper.find("[data-test=composer-text]");
		expect(wrapper.find("[data-test=kind]").exists()).toBe(false);
		for (const [typed, tag] of [
			["hello there", "TXT"],
			["https://example.com/a", "URL"],
			["123 456", "OTP"],
			["# Notes\n\n- **one**\n- two", "MD"],
		] as const) {
			await field.setValue(typed);
			expect(wrapper.find("[data-test=kind]").text()).toBe(tag);
		}
		await wrapper.find("[data-test=kind]").trigger("click");
		expect(wrapper.find("[data-test=kind]").text()).toBe("CODE");
		expect(wrapper.find("[data-test=kind]").attributes("aria-label")).toBe("Type: Code. Change");
	});

	it("shows each attachment with its name and size", async () => {
		const { wrapper } = setup();
		await attach(wrapper, [new File(["xyz"], "notes.pdf", { type: "application/pdf" })]);
		const pkg = wrapper.find("[data-test=attached]");
		expect(pkg.text()).toContain("notes.pdf");
		expect(pkg.text()).toContain("3 Bytes");
	});

	it("counts the biggest attachment against the per-file limit", async () => {
		const MiB = 1024 * 1024;
		const { wrapper } = setup([], { maxBytes: 10 * MiB });
		await wrapper.find("[data-test=composer-text]").setValue("just text");
		expect(wrapper.find("[data-test=size-counter]").exists()).toBe(false);

		await attach(wrapper, [new File([new Uint8Array(2 * MiB)], "a.bin"), new File(["a"], "b.txt")]);
		const counter = wrapper.find("[data-test=size-counter]");
		expect(counter.text()).toBe("2.0 / 10 MB");
		expect(counter.classes()).not.toContain("over");

		await attach(wrapper, [new File([new Uint8Array(12 * MiB)], "c.bin")]);
		expect(wrapper.find("[data-test=size-counter]").text()).toBe("12 / 10 MB");
		expect(wrapper.find("[data-test=size-counter]").classes()).toContain("over");
	});

	it("frees image previews when a file is removed", async () => {
		const { wrapper } = setup();
		await attach(wrapper, [new File(["ab"], "a.png", { type: "image/png" })]);

		await wrapper.find("[data-test=attached] button").trigger("click");

		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
	});
});
