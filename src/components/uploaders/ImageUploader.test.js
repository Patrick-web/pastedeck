import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ImageUploader from "./ImageUploader.vue";
import { MAX_SEND_BYTES } from "../../pastes/limits.js";

function fakeSocket(connected = true) {
	const sent = [];
	return { connected, sent, emit: (event, data) => sent.push(data) };
}

async function pickImages(wrapper, files) {
	const input = wrapper.find('input[type="file"]');
	Object.defineProperty(input.element, "files", { value: files, configurable: true });
	await input.trigger("change");
}

const image = (name, size = 4) => new File([new Uint8Array(size)], name, { type: "image/png" });
const previews = (wrapper) => wrapper.findAll("[data-test=preview-img]").map((img) => img.attributes("src"));

let liveUrls;
beforeEach(() => {
	liveUrls = new Set();
	URL.createObjectURL = (file) => {
		const url = `blob:${file.name}`;
		liveUrls.add(url);
		return url;
	};
	URL.revokeObjectURL = (url) => liveUrls.delete(url);
});

afterEach(() => {
	delete window.socket;
});

describe("ImageUploader", () => {
	it("keeps earlier images when more are picked, and sends them all", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(ImageUploader);
		await pickImages(wrapper, [image("A.png"), image("B.png")]);
		await pickImages(wrapper, [image("C.png")]);

		expect(previews(wrapper)).toEqual(["blob:A.png", "blob:B.png", "blob:C.png"]);

		await wrapper.vm.emitImages();
		await flushPromises();

		expect(window.socket.sent.map((p) => p.file_name)).toEqual(["A.png", "B.png", "C.png"]);
		expect(window.socket.sent.every((p) => p.paste_type === "image" && p.file_type === "image/png")).toBe(true);
	});

	it("removes the right image and frees its preview", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(ImageUploader);
		await pickImages(wrapper, [image("A.png"), image("B.png"), image("C.png")]);

		await wrapper.findAll("[data-test=remove-image]")[1].trigger("click");

		expect(previews(wrapper)).toEqual(["blob:A.png", "blob:C.png"]);
		expect(liveUrls.has("blob:B.png")).toBe(false);

		await wrapper.vm.emitImages();
		await flushPromises();
		expect(window.socket.sent.map((p) => p.file_name)).toEqual(["A.png", "C.png"]);
	});

	it("frees all previews after sending", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(ImageUploader);
		await pickImages(wrapper, [image("A.png")]);

		await wrapper.vm.emitImages();
		await flushPromises();

		expect(previews(wrapper)).toEqual([]);
		expect(liveUrls.size).toBe(0);
	});

	it("does not send images over the size limit", async () => {
		window.socket = fakeSocket();
		const wrapper = mount(ImageUploader);
		const huge = image("huge.png");
		Object.defineProperty(huge, "size", { value: MAX_SEND_BYTES + 1 });
		await pickImages(wrapper, [image("ok.png"), huge]);

		await wrapper.vm.emitImages();
		await flushPromises();

		expect(window.socket.sent.map((p) => p.file_name)).toEqual(["ok.png"]);
	});
});
