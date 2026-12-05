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

describe("Composer: the line under the bar", () => {
	it("keeps its place when there is nothing to say, so a message never pushes the feed", async () => {
		vi.useFakeTimers();
		const { wrapper } = setup(["no-peers"]);
		expect(wrapper.find("[data-test=composer-foot]").exists()).toBe(true);
		const box = wrapper.find("[data-test=composer-text]");
		(box.element as HTMLTextAreaElement).value = "hi";
		await box.trigger("input");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").exists()).toBe(true);
		vi.advanceTimersByTime(5000);
		await flushPromises();
		expect(wrapper.find("[data-test=send-result]").exists()).toBe(false);
		expect(wrapper.find("[data-test=composer-foot]").exists()).toBe(true);
	});
});

describe("Composer", () => {
	it("lights Send while a phone keyboard is still composing the first word (Android)", async () => {
		const { wrapper } = setup();
		const box = wrapper.find("[data-test=composer-text]");
		await box.trigger("compositionstart");
		(box.element as HTMLTextAreaElement).value = "hel";
		await box.trigger("input");

		expect(wrapper.find("[data-test=send]").attributes("disabled")).toBeUndefined();
	});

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
		expect(wrapper.find("[data-test=kind]").exists()).toBe(false);
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent.map((p) => p.paste_type)).toEqual(["code", "text"]);

		await field.setValue("https://example.com/plain");
		await wrapper.find("[data-test=kind]").trigger("click");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		await field.setValue("more words");
		await wrapper.find("form").trigger("submit");
		await flushPromises();
		expect(sent.map((p) => p.paste_type)).toEqual(["code", "text", "code", "text"]);
	});

	it("tags what is typed with its detected type, except plain text", async () => {
		const { wrapper } = setup();
		const field = wrapper.find("[data-test=composer-text]");
		expect(wrapper.find("[data-test=kind]").exists()).toBe(false);
		await field.setValue("hello there");
		expect(wrapper.find("[data-test=kind]").exists()).toBe(false);
		for (const [typed, tag] of [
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

describe("Composer: paste and drop anywhere on the page", () => {
	const fileList = (files: File[]) => Object.assign([...files], { item: (i: number) => files[i] ?? null }) as unknown as FileList;
	function windowEvent(type: string, data: { files?: File[]; text?: string; types?: string[] }) {
		const event = new Event(type, { bubbles: true, cancelable: true });
		const transfer = {
			files: fileList(data.files ?? []),
			types: data.types ?? (data.files?.length ? ["Files"] : ["text/plain"]),
			getData: (t: string) => (t === "text/plain" ? (data.text ?? "") : ""),
			dropEffect: "none",
		};
		Object.assign(event, { clipboardData: transfer, dataTransfer: transfer });
		document.body.dispatchEvent(event);
		return event;
	}

	it("adds files pasted while nothing is focused", async () => {
		const { wrapper } = setup([], { global: true });
		windowEvent("paste", { files: [new File(["x"], "a.png", { type: "image/png" })] });
		await flushPromises();
		expect(wrapper.findAll("[data-test=attached]")).toHaveLength(1);
		wrapper.unmount();
	});

	it("puts text pasted while nothing is focused into the draft", async () => {
		const { wrapper } = setup([], { global: true });
		windowEvent("paste", { text: "hello there" });
		await flushPromises();
		expect(wrapper.find<HTMLTextAreaElement>("[data-test=composer-text]").element.value).toBe("hello there");
		wrapper.unmount();
	});

	it("leaves pastes into another text box alone", async () => {
		const { wrapper } = setup([], { global: true });
		const other = document.createElement("input");
		document.body.append(other);
		const event = new Event("paste", { bubbles: true, cancelable: true });
		Object.assign(event, { clipboardData: { files: fileList([]), types: ["text/plain"], getData: () => "x" } });
		other.dispatchEvent(event);
		await flushPromises();
		expect(wrapper.find<HTMLTextAreaElement>("[data-test=composer-text]").element.value).toBe("");
		other.remove();
		wrapper.unmount();
	});

	it("shows a drop zone while files are dragged over the page, and attaches what's dropped", async () => {
		const { wrapper } = setup([], { global: true });
		windowEvent("dragenter", { files: [] , types: ["Files"] });
		await flushPromises();
		expect(document.querySelector("[data-test=drop-zone]")).not.toBeNull();
		windowEvent("drop", { files: [new File(["x"], "b.pdf", { type: "application/pdf" })] });
		await flushPromises();
		expect(document.querySelector("[data-test=drop-zone]")).toBeNull();
		expect(wrapper.findAll("[data-test=attached]")).toHaveLength(1);
		wrapper.unmount();
	});

	it("does nothing on the page unless asked to", async () => {
		const { wrapper } = setup();
		windowEvent("paste", { text: "nope" });
		await flushPromises();
		expect(wrapper.find<HTMLTextAreaElement>("[data-test=composer-text]").element.value).toBe("");
		wrapper.unmount();
	});
});

describe("Composer: attachment row", () => {
	it("says the size limit at the end of the row, in red once a file is over it", async () => {
		const { wrapper } = setup([], { maxBytes: 2 });
		await attach(wrapper, [new File(["a"], "small.txt")]);
		const limit = () => wrapper.find("[data-test=size-limit]");
		expect(limit().text()).toMatch(/^Up to .+ per file$/);
		expect(limit().classes()).not.toContain("over");
		await attach(wrapper, [new File(["abcdef"], "big.txt")]);
		expect(limit().classes()).toContain("over");
	});

	it("removes a file with its remove button", async () => {
		const { wrapper } = setup();
		await attach(wrapper, [new File(["a"], "a.txt")]);
		await wrapper.find("[aria-label='Remove a.txt']").trigger("click");
		expect(wrapper.find("[data-test=attached]").exists()).toBe(false);
	});
});

describe("Composer: code highlighting while typing", () => {
	it("draws highlighted code behind the text box once the text looks like code, and not for plain text", async () => {
		const { wrapper } = setup();
		const box = wrapper.find("[data-test=composer-text]");
		await box.setValue("hello there");
		expect(wrapper.find("[data-test=code-mirror]").exists()).toBe(false);

		await box.setValue("function add(a, b) {\n  return a + b;\n}");
		await new Promise((r) => setTimeout(r, 200));
		const mirror = wrapper.find("[data-test=code-mirror]");
		expect(mirror.exists()).toBe(true);
		expect(mirror.attributes("aria-hidden")).toBe("true");
		expect(mirror.text()).toContain("return a + b;");
	});
});
