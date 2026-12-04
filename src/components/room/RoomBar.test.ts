import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import RoomBar from "./RoomBar.vue";
import type { RoomState } from "../../room/connection";

const CODE = "maple-river-tiger-cloud";

function mountBar(state: Partial<RoomState> = {}, connected?: string[]) {
	const room: RoomState = { status: "connected", selfId: "me", peers: [], iceServers: null, ...state };
	return mount(RoomBar, { props: { code: CODE, room, name: "Mac", connected: connected ?? room.peers.map((p) => p.id) } });
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("RoomBar", () => {
	it("shows the room code", () => {
		expect(mountBar().find("[data-test=room-code]").text()).toBe(CODE);
	});

	it.each([
		["connecting", /connecting/i],
		["connected", /no other devices/i],
		["reconnecting", /reconnecting/i],
		["full", /full/i],
	] as const)("describes the %s state", (status, text) => {
		expect(mountBar({ status }).find("[data-test=room-status]").text()).toMatch(text);
	});

	it("draws an avatar for each other device, without loading images", () => {
		const wrapper = mountBar({
			peers: [
				{ id: "a", name: "Phone" },
				{ id: "b", name: "tablet" },
			],
		});

		const peers = wrapper.findAll("[data-test=peer]");
		expect(peers.map((p) => p.text())).toEqual(["P", "T"]);
		expect(peers.map((p) => p.attributes("title"))).toEqual(["Phone", "tablet"]);
		expect(wrapper.find("img").exists()).toBe(false);
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/2 other devices/i);
	});

	it("shows which devices are still connecting directly", () => {
		const wrapper = mountBar(
			{
				peers: [
					{ id: "a", name: "Phone" },
					{ id: "b", name: "Tablet" },
				],
			},
			["a"],
		);

		const peers = wrapper.findAll("[data-test=peer]");
		expect(peers.map((p) => p.attributes("title"))).toEqual(["Phone", "Tablet (connecting…)"]);
		expect(peers[1]?.classes()).toContain("opacity-40");
		expect(wrapper.find("[data-test=room-status]").text()).toMatch(/1 connecting/i);
	});

	it("copies a link to the room", async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const wrapper = mountBar();

		await wrapper.find("[data-test=copy-link]").trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith(`${location.origin}/#${CODE}`);
		expect(wrapper.find("[data-test=copy-link]").text()).toMatch(/copied/i);
	});

	it("says so when the link can't be copied", async () => {
		vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
		const wrapper = mountBar();

		await wrapper.find("[data-test=copy-link]").trigger("click");
		await flushPromises();

		expect(wrapper.find("[data-test=copy-link]").text()).toMatch(/couldn't copy/i);
	});

	it("leaves the room", async () => {
		const wrapper = mountBar();

		await wrapper.find("[data-test=leave-room]").trigger("click");

		expect(wrapper.emitted("leave")).toHaveLength(1);
	});
});
