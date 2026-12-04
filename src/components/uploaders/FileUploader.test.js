import { describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import FileUploader from "./FileUploader.vue";
import { fakeChannel, withChannel } from "../../test/fakes";

async function pickFiles(wrapper, files) {
	const input = wrapper.find('input[type="file"]');
	Object.defineProperty(input.element, "files", { value: files, configurable: true });
	await input.trigger("change");
}

const file = (name, size = 4) => new File([new Uint8Array(size)], name);

describe("FileUploader", () => {
	it("does not send a file the user removed from the list", async () => {
		const channel = fakeChannel();
		const wrapper = mount(FileUploader, withChannel(channel));
		await pickFiles(wrapper, [file("a.pdf"), file("secret.pdf")]);

		const secretRow = wrapper.findAll("[data-test=selected-file]").find((row) => row.text().includes("secret.pdf"));
		await secretRow.find("[data-test=remove-file]").trigger("click");
		const result = await wrapper.vm.emitFiles();
		await flushPromises();

		expect(result).toBe("sent");
		expect(channel.sent.map((p) => p.file_name)).toEqual(["a.pdf"]);
	});

	it("clears the list after sending", async () => {
		const channel = fakeChannel();
		const wrapper = mount(FileUploader, withChannel(channel));
		await pickFiles(wrapper, [file("a.pdf")]);

		await wrapper.vm.emitFiles();
		await flushPromises();

		expect(wrapper.findAll("[data-test=selected-file]")).toHaveLength(0);
	});

	it("reports empty when nothing is selected", async () => {
		const channel = fakeChannel();
		const wrapper = mount(FileUploader, withChannel(channel));

		expect(await wrapper.vm.emitFiles()).toBe("empty");
		expect(channel.sent).toEqual([]);
	});

	it("keeps the files and reports not-connected when offline", async () => {
		const channel = fakeChannel({ connected: false });
		const wrapper = mount(FileUploader, withChannel(channel));
		await pickFiles(wrapper, [file("a.pdf")]);

		expect(await wrapper.vm.emitFiles()).toBe("not-connected");
		expect(wrapper.findAll("[data-test=selected-file]")).toHaveLength(1);
	});
});

describe("FileUploader limit", () => {
	it("says the limit is per file", () => {
		const wrapper = mount(FileUploader, withChannel(fakeChannel()));

		expect(wrapper.find("[data-test=file-limit]").text()).toBe("Max 100 MB per file");
	});
});
