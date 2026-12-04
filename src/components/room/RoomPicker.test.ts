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

	it("joins a room from the code someone typed", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=room-code-input]").setValue("  Maple river TIGER cloud ");
		await wrapper.find("form").trigger("submit");

		expect(joined(wrapper)).toEqual(["maple-river-tiger-cloud"]);
	});

	it("explains when the code isn't valid", async () => {
		const wrapper = mount(RoomPicker);

		await wrapper.find("[data-test=room-code-input]").setValue("maple river");
		await wrapper.find("form").trigger("submit");

		expect(joined(wrapper)).toEqual([]);
		expect(wrapper.find("[data-test=room-code-error]").text()).toMatch(/four words/i);
	});
});
