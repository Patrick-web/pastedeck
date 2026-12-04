import { afterEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import FileUploader from "./FileUploader.vue";

function fakeSocket(connected = true) {
	const sent = [];
	return { connected, sent, emit: (event, data) => sent.push(data) };
}

async function pickFiles(wrapper, files) {
	const input = wrapper.find('input[type="file"]');
	Object.defineProperty(input.element, "files", { value: files, configurable: true });
	await input.trigger("change");
}

const file = (name, size = 4) => new File([new Uint8Array(size)], name);

afterEach(() => {
	delete window.socket;
});

describe("FileUploader", () => {
	it("does not send a file the user removed from the list", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(FileUploader);
		await pickFiles(wrapper, [file("a.pdf"), file("secret.pdf")]);

		const secretRow = wrapper.findAll("[data-test=selected-file]").find((row) => row.text().includes("secret.pdf"));
		await secretRow.find("[data-test=remove-file]").trigger("click");
		const result = await wrapper.vm.emitFiles();
		await flushPromises();

		expect(result).toBe("sent");
		expect(window.socket.sent.map((p) => p.file_name)).toEqual(["a.pdf"]);
	});

	it("clears the list after sending", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(FileUploader);
		await pickFiles(wrapper, [file("a.pdf")]);

		await wrapper.vm.emitFiles();
		await flushPromises();

		expect(wrapper.findAll("[data-test=selected-file]")).toHaveLength(0);
	});

	it("reports empty when nothing is selected", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(FileUploader);

		expect(await wrapper.vm.emitFiles()).toBe("empty");
		expect(window.socket.sent).toEqual([]);
	});

	it("keeps the files and reports not-connected when offline", async () => {
		window.socket = fakeSocket(false);
		const wrapper = mount(FileUploader);
		await pickFiles(wrapper, [file("a.pdf")]);

		expect(await wrapper.vm.emitFiles()).toBe("not-connected");
		expect(wrapper.findAll("[data-test=selected-file]")).toHaveLength(1);
	});
});
