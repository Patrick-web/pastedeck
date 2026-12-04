import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import type { RemoteFile } from "../../events/session";
import EventFiles from "./EventFiles.vue";

const file = (status: RemoteFile["status"], received = 0, live = false, error?: RemoteFile["error"]): RemoteFile => ({
	id: crypto.randomUUID(),
	kind: "file",
	name: "talk.pdf",
	mime: "application/pdf",
	size: 4 * 1024 * 1024,
	status,
	received,
	file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 4 * 1024 * 1024 },
	live,
	...(error ? { error } : {}),
});

describe("EventFiles", () => {
	it("lists posted files with their size and a download button", async () => {
		const waiting = file("waiting");
		const wrapper = mount(EventFiles, { props: { files: [waiting] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/talk\.pdf.*4 MB/);
		await wrapper.find("[data-test=download-file]").trigger("click");

		expect(wrapper.emitted("download")).toEqual([[waiting.id]]);
	});

	it("shows progress while downloading, and lets a failed download be retried", () => {
		const wrapper = mount(EventFiles, { props: { files: [file("downloading", 1024 * 1024), file("failed")] } });
		const [downloading, failed] = wrapper.findAll("[data-test=event-file]");

		expect(downloading?.find("[data-test=download-file]").exists()).toBe(false);
		expect(downloading?.text()).toMatch(/25%/);
		expect(failed?.find("[data-test=download-file]").text()).toMatch(/try again/i);
	});

	it.each([
		["gone", /no longer available/i, false],
		["damaged", /damaged or changed/i, false],
		["network", /couldn't download/i, true],
	] as const)("says why a download failed (%s), offering Try again only when it could help", (error, text, retry) => {
		const wrapper = mount(EventFiles, { props: { files: [file("failed", 0, false, error)] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(text);
		expect(wrapper.find("[data-test=download-file]").exists()).toBe(retry);
	});

	it("says when a live file was shared before you joined, with nothing to download", () => {
		const wrapper = mount(EventFiles, { props: { files: [file("missed", 0, true)] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/shared live.*not kept/i);
		expect(wrapper.find("[data-test=download-file]").exists()).toBe(false);
	});

	it("can't retry a live file that didn't arrive", () => {
		const wrapper = mount(EventFiles, { props: { files: [file("failed", 0, true)] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/didn't arrive/i);
		expect(wrapper.find("[data-test=download-file]").exists()).toBe(false);
	});

	it("shows nothing when there are no files", () => {
		expect(mount(EventFiles, { props: { files: [] } }).find("[data-test=event-file]").exists()).toBe(false);
	});
});
