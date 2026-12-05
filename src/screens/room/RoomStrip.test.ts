import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import RoomStrip from "./RoomStrip.vue";
import type { StageDevice } from "./roomModel";
import type { TimelineEntry } from "../../timeline/types";
import { deviceColourVar } from "../../room/deviceColour";

const phone: StageDevice = { id: "a", name: "Phone", link: "direct", kind: "phone" };
const mac: StageDevice = { id: "b", name: "Mac", link: "relayed", kind: "computer" };
const tablet: StageDevice = { id: "c", name: "Tablet", link: "connecting" };

function strip(props: Record<string, unknown> = {}) {
	return mount(RoomStrip, {
		props: { devices: [phone, mac, tablet], selfName: "Laptop", items: [], arrivals: [], orientation: "row", ...props },
	});
}

const sending: TimelineEntry = {
	id: "p",
	paste: { id: "p", paste_type: "text", text_content: "x", live_paste: true },
	from: "me",
	fromName: "You",
	at: 0,
	to: "everyone",
	delivery: { a: { state: "sending", bytes: 50, total: 100 } },
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe.each(["row", "column"] as const)("RoomStrip (%s)", (orientation) => {
	it("is a Send to radiogroup: you for everyone, then a chip per device", () => {
		const wrapper = strip({ orientation });
		expect(wrapper.find("[role=radiogroup]").attributes("aria-label")).toBe("Send to");
		expect(wrapper.find("[data-test=everyone]").attributes("aria-checked")).toBe("true");
		expect(wrapper.findAll("[data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac", "Tablet"]);
	});

	it("shows each device's type as an icon in its colour, with no LED dot", () => {
		const wrapper = strip({ orientation, selfKind: "tablet" });
		const peers = wrapper.findAll("[data-test=peer]");
		expect(peers.map((p) => p.find("[data-test=kind]").attributes("data-kind"))).toEqual(["phone", "laptop", "laptop"]);
		expect(wrapper.find("[data-test=everyone] [data-test=kind]").attributes("data-kind")).toBe("tablet");
		expect(peers[0]!.attributes("style")).toContain(`--dev: ${deviceColourVar("a")}`);
		expect(wrapper.find(".led").exists()).toBe(false);
		expect(wrapper.find(".pin1").exists()).toBe(false);
	});

	it("shows each link with a word", () => {
		const wrapper = strip({ orientation });
		const peers = wrapper.findAll("[data-test=peer]");
		expect(peers[2]!.text()).toContain(orientation === "row" ? "JOINING" : "CONNECTING");
		expect(wrapper.findAll(".via")).toHaveLength(1);
		expect(wrapper.find(".rats").exists()).toBe(true);
	});

	it("picks a device, and everyone when it is tapped again", async () => {
		const wrapper = strip({ orientation });
		expect(wrapper.find("[data-test=everyone]").text()).not.toContain("→");
		await wrapper.findAll("[data-test=peer]")[1]!.trigger("click");
		expect(wrapper.emitted("pick")).toEqual([["b"]]);

		await wrapper.setProps({ recipient: "b" });
		expect(wrapper.findAll("[data-test=peer]")[1]!.attributes("aria-checked")).toBe("true");
		expect(wrapper.find("[data-test=everyone]").attributes("aria-checked")).toBe("false");
		expect(wrapper.find("[data-test=everyone]").text()).toContain("→ MAC");
		expect(wrapper.findAll("[data-test=peer]")[0]!.classes()).toContain("dim");
		await wrapper.findAll("[data-test=peer]")[1]!.trigger("click");
		expect(wrapper.emitted("pick")?.[1]).toEqual(["everyone"]);
	});

	it("lights steps of the trace while sending", () => {
		const wrapper = strip({ orientation, items: [sending] });
		expect(wrapper.findAll("[data-test=peer]")[0]!.text()).toContain(orientation === "row" ? "↑50%" : "SENDING 50%");
		expect(wrapper.findAll(".seg.lit").length).toBeGreaterThan(0);
	});

	it("offers an add slot until the room is full, and the whole board", async () => {
		const wrapper = strip({ orientation });
		await wrapper.find("[data-test=add-slot]").trigger("click");
		await wrapper.find("[data-test=open-board]").trigger("click");
		expect(wrapper.emitted("add")).toHaveLength(1);
		expect(wrapper.emitted("board")).toHaveLength(1);

		const seven = Array.from({ length: 7 }, (_, i): StageDevice => ({ id: `d${i}`, name: `D${i}`, link: "direct" }));
		await wrapper.setProps({ devices: seven });
		expect(wrapper.find("[data-test=add-slot]").exists()).toBe(false);
	});

	it("keeps a device that left for a moment, outlined and saying so, then lets it go", async () => {
		const wrapper = strip({ orientation });
		await wrapper.setProps({ devices: [mac, tablet] });

		const gone = wrapper.find("[data-test=peer-gone]");
		expect(gone.attributes("title")).toBe("Phone");
		expect(gone.text()).toContain("LEFT");
		expect(gone.classes()).toContain("gone");
		expect(gone.attributes("tabindex")).toBe("-1");
		await gone.trigger("click");
		expect(wrapper.emitted("pick")).toBeUndefined();

		vi.advanceTimersByTime(2600);
		await wrapper.vm.$nextTick();
		expect(wrapper.find("[data-test=peer-gone]").exists()).toBe(false);
	});

	it("flashes a device when a paste arrives from it", async () => {
		const wrapper = strip({ orientation });
		const received: TimelineEntry = { ...sending, id: "r", from: "b", fromName: "Mac", delivery: undefined };
		await wrapper.setProps({ items: [received] });
		await wrapper.vm.$nextTick();
		expect(wrapper.findAll("[data-test=peer]")[1]!.classes()).toContain("flash");
	});

	it("dims while offline", () => {
		expect(strip({ orientation, offline: true }).classes()).toContain("offline");
	});
});

describe("RoomStrip (column)", () => {
	it("has no tiny silkscreen labels, and ends in the add slot", () => {
		const wrapper = strip({ orientation: "column" });
		expect(wrapper.findAll("text.silk")).toHaveLength(0);
		expect(wrapper.find("[data-test=add-slot]").attributes("aria-label")).toBe("Add a device");
	});
});
