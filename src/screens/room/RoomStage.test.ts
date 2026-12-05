import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import RoomStage from "./RoomStage.vue";
import type { StageDevice } from "./roomModel";
import type { TimelineEntry } from "../../timeline/types";

const phone: StageDevice = { id: "a", name: "Phone", link: "direct", kind: "phone" };
const mac: StageDevice = { id: "b", name: "Mac", link: "relayed", kind: "computer" };
const tablet: StageDevice = { id: "c", name: "Tablet", link: "connecting" };

function stage(props: Record<string, unknown> = {}) {
	return mount(RoomStage, {
		props: { devices: [phone, mac, tablet], selfName: "Laptop", code: "maple-river-tiger-cloud", items: [], arrivals: [], width: 600, height: 400, ...props },
	});
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("RoomStage", () => {
	it("draws a package per device, named, in a radiogroup with you as Everyone", () => {
		const wrapper = stage();
		expect(wrapper.findAll("[data-test=peer]").map((p) => p.attributes("title"))).toEqual(["Phone", "Mac", "Tablet"]);
		expect(wrapper.find("[role=radiogroup]").exists()).toBe(true);
		expect(wrapper.find("[data-test=everyone]").attributes("aria-checked")).toBe("true");
	});

	it("shows how each device is linked", () => {
		const wrapper = stage();
		const words = wrapper.findAll("[data-test=peer]").map((p) => p.text());
		expect(words[1]).toContain("RELAYED");
		expect(words[2]).toContain("CONNECTING");
		expect(wrapper.findAll("[data-test=via]")).toHaveLength(1);
		expect(wrapper.find(".rats").exists()).toBe(true);
	});

	it("shows each device's type as an icon, and no arrow while sending to everyone", () => {
		const wrapper = stage({ selfKind: "phone" });
		expect(wrapper.findAll("[data-test=peer] [data-test=kind]").map((k) => k.attributes("data-kind"))).toEqual(["phone", "laptop", "laptop"]);
		expect(wrapper.find("[data-test=everyone] [data-test=kind]").attributes("data-kind")).toBe("phone");
		expect(wrapper.find("[data-test=everyone]").text()).not.toContain("→");
	});

	it("picks one device, and Everyone again when it is tapped twice", async () => {
		const wrapper = stage();
		await wrapper.findAll("[data-test=peer]")[0]!.trigger("click");
		expect(wrapper.emitted("pick")).toEqual([["a"]]);

		await wrapper.setProps({ recipient: "a" });
		expect(wrapper.findAll("[data-test=peer]")[0]!.attributes("aria-checked")).toBe("true");
		expect(wrapper.find("[data-test=everyone]").text()).toContain("→ PHONE");
		await wrapper.findAll("[data-test=peer]")[0]!.trigger("click");
		expect(wrapper.emitted("pick")?.[1]).toEqual(["everyone"]);
	});

	it("lights steps of the trace as your paste goes", () => {
		const entry: TimelineEntry = {
			id: "p",
			paste: { id: "p", paste_type: "text", text_content: "x", live_paste: true },
			from: "me",
			fromName: "You",
			at: 0,
			to: "everyone",
			delivery: { a: { state: "sending", bytes: 50, total: 100 } },
		};
		const wrapper = stage({ items: [entry] });
		expect(wrapper.findAll("[data-test=peer]")[0]!.text()).toContain("SENDING 50%");
		expect(wrapper.findAll(".seg.lit").length).toBeGreaterThan(0);
	});

	it("keeps a ghost of a device that left, for a moment", async () => {
		const wrapper = stage();
		await wrapper.setProps({ devices: [mac, tablet] });

		expect(wrapper.find("[data-test=peer-gone]").attributes("title")).toBe("Phone");
		expect(wrapper.find("[data-test=peer-gone]").text()).toContain("LEFT");
		vi.advanceTimersByTime(2600);
		await wrapper.vm.$nextTick();
		expect(wrapper.find("[data-test=peer-gone]").exists()).toBe(false);
	});

	it("shows how to add a device when you are alone", () => {
		const wrapper = stage({ devices: [] });
		expect(wrapper.find("[data-test=pairing]").exists()).toBe(true);
		expect(wrapper.find("[data-test=peer]").exists()).toBe(false);
	});

	it("dims while offline", () => {
		expect(stage({ offline: true }).classes()).toContain("offline");
	});
});
