import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { isRoomCode } from "../../../shared/roomCode";
import RoomPicker from "./RoomPicker.vue";

const joined = (wrapper: ReturnType<typeof mount>) => (wrapper.emitted("join") ?? []).map(([code]) => code);

describe("RoomPicker", () => {
	it("creates a new room", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=create-room]").trigger("click");

		const [code] = joined(wrapper);
		expect(typeof code === "string" && isRoomCode(code)).toBe(true);
	});

	it("offers to rejoin the last room, and only when there is one", async () => {
		expect(mount(RoomPicker).find("[data-test=rejoin]").exists()).toBe(false);
		const wrapper = mount(RoomPicker, { props: { lastRoom: "maple-river-tiger-cloud" } });

		expect(wrapper.find("[data-test=rejoin]").text()).toContain("maple river tiger cloud");
		await wrapper.find("[data-test=rejoin]").trigger("click");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("offers to host an event", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=host-event]").trigger("click");

		expect(wrapper.emitted("hostEvent")).toHaveLength(1);
	});

	it("shows why an event couldn't be created", () => {
		const wrapper = mount(RoomPicker, { props: { hostError: "Couldn't create the event." } });

		expect(wrapper.find("[data-test=host-error]").text()).toBe("Couldn't create the event.");
	});

	it("joins a room from the code someone typed", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=room-code-input]").setValue("  Maple river TIGER cloud ");
		await wrapper.find("form").trigger("submit");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("makes Join the primary key once a code is typed", async () => {
		const wrapper = mount(RoomPicker);
		const join = () => wrapper.find("[data-test=join]");
		expect(join().classes()).not.toContain("primary");

		await wrapper.find("[data-test=room-code-input]").setValue("maple");

		expect(join().classes()).toContain("primary");
	});

	it("explains when the code isn't valid", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=room-code-input]").setValue("maple river");
		await wrapper.find("form").trigger("submit");

		expect(joined(wrapper)).toEqual([]);
		expect(wrapper.find("[data-test=room-code-error]").text()).toMatch(/four words/i);
	});

	it("links the acceptable-use rules next to hosting an event", () => {
		const link = mount(RoomPicker).find("[data-test=acceptable-use]");
		expect(link.attributes("href")).toBe("/acceptable-use.html");
	});
});
