import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import StatusStrip from "./StatusStrip.vue";

describe("StatusStrip", () => {
	it("announces the state on the left and puts what needs attention on the right", () => {
		const wrapper = mount(StatusStrip, {
			props: { statusTest: "room-status" },
			slots: { default: "Live · 3 devices", right: '<p class="st-item" data-test="warn">Nearly full</p>' },
		});
		const state = wrapper.find("[data-test=room-status]");

		expect(wrapper.element.tagName).toBe("FOOTER");
		expect(state.attributes("role")).toBe("status");
		expect(state.text()).toBe("Live · 3 devices");
		expect(wrapper.find("[data-test=warn]").text()).toBe("Nearly full");
	});

	it("pads wider on wide screens", async () => {
		const wrapper = mount(StatusStrip, { slots: { default: "Live" } });
		expect(wrapper.classes()).not.toContain("wide");
		await wrapper.setProps({ wide: true });
		expect(wrapper.classes()).toContain("wide");
	});
});
