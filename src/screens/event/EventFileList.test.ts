import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import type { RemoteFile } from "../../events/session";
import EventFileList from "./EventFileList.vue";

const file = (status: RemoteFile["status"], received = 0, live = false): RemoteFile => ({
	id: crypto.randomUUID(),
	kind: "file",
	name: "talk.pdf",
	mime: "application/pdf",
	size: 4 * 1024 * 1024,
	status,
	received,
	file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 4 * 1024 * 1024 },
	live,
	at: 1,
});

describe("EventFileList", () => {
	it("lists posted files with their size and a download button", async () => {
		const waiting = file("waiting");
		const wrapper = mount(EventFileList, { props: { files: [waiting] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/talk\.pdf.*4 MB/);
		await wrapper.find("[data-test=download-file]").trigger("click");

		expect(wrapper.emitted("download")).toEqual([[waiting.id]]);
	});

	it("shows progress in counted steps while downloading, and lets a failed download be retried", () => {
		const wrapper = mount(EventFileList, { props: { files: [file("downloading", 1024 * 1024), file("failed")] } });
		const [downloading, failed] = wrapper.findAll("[data-test=event-file]");

		expect(downloading?.find("[data-test=download-file]").exists()).toBe(false);
		expect(downloading?.text()).toMatch(/25%/);
		expect(downloading?.text()).toMatch(/saving 25%/i);
		expect(downloading?.findAll(".meter span.on")).toHaveLength(5);
		expect(failed?.find("[data-test=download-file]").text()).toMatch(/try again/i);
	});

	it("says when a live file was shared before you joined, with nothing to download", () => {
		const wrapper = mount(EventFileList, { props: { files: [file("missed", 0, true)] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/shared live, not kept/i);
		expect(wrapper.find("[data-test=download-file]").exists()).toBe(false);
	});

	it("can't retry a live file that didn't arrive", () => {
		const wrapper = mount(EventFileList, { props: { files: [file("failed", 0, true)] } });

		expect(wrapper.find("[data-test=event-file]").text()).toMatch(/didn't arrive/i);
		expect(wrapper.find("[data-test=download-file]").exists()).toBe(false);
	});

	it("says why a save failed: gone and damaged files can't be retried, a network failure can", () => {
		const failed = (error: RemoteFile["error"]): RemoteFile => ({ ...file("failed"), error });
		const wrapper = mount(EventFileList, { props: { files: [failed("gone"), failed("damaged"), failed("network")] } });
		const [gone, damaged, network] = wrapper.findAll("[data-test=event-file]");

		expect(gone?.text()).toMatch(/no longer available/i);
		expect(gone?.find("[data-test=download-file]").exists()).toBe(false);
		expect(damaged?.text()).toMatch(/damaged or changed/i);
		expect(damaged?.find("[data-test=download-file]").exists()).toBe(false);
		expect(network?.text()).toMatch(/couldn't save/i);
		expect(network?.find("[data-test=download-file]").text()).toMatch(/try again/i);
	});

	it("shows nothing when there are no files", () => {
		expect(mount(EventFileList, { props: { files: [] } }).find("[data-test=event-file]").exists()).toBe(false);
	});
});
