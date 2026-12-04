import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import InstallSteps from "./InstallSteps.vue";
import InstallNudge from "./InstallNudge.vue";

describe("InstallSteps", () => {
	it("shows the iPhone steps, and copies the room's link so the added app can open it", async () => {
		const writeText = vi.fn(async () => {});
		Object.assign(navigator, { clipboard: { writeText } });
		const wrapper = mount(InstallSteps, { props: { method: "ios", roomLink: "https://pastedeck.pages.dev/#maple-river" } });
		expect(wrapper.text()).toContain("Add to Home Screen");
		await wrapper.find("[data-test=copy-room-link]").trigger("click");
		await flushPromises();
		expect(writeText).toHaveBeenCalledWith("https://pastedeck.pages.dev/#maple-river");
		expect(wrapper.find("[data-test=copy-room-link]").text()).toBe("Copied");
	});

	it("shows the Mac steps, and no link button outside a room", () => {
		const wrapper = mount(InstallSteps, { props: { method: "mac" } });
		expect(wrapper.text()).toContain("File › Add to Dock");
		expect(wrapper.find("[data-test=copy-room-link]").exists()).toBe(false);
	});
});

describe("InstallNudge", () => {
	it("offers Install where the browser can, Show me where it can't", async () => {
		const prompt = mount(InstallNudge, { props: { method: "prompt" } });
		expect(prompt.find("[data-test=nudge-install]").text()).toBe("Install");
		await prompt.find("[data-test=nudge-install]").trigger("click");
		await prompt.find("[data-test=nudge-dismiss]").trigger("click");
		expect(prompt.emitted("install")).toHaveLength(1);
		expect(prompt.emitted("dismiss")).toHaveLength(1);
		expect(mount(InstallNudge, { props: { method: "ios" } }).find("[data-test=nudge-install]").text()).toBe("Show me");
	});

	it("keeps the button focusable but inert while the browser's dialog is open", async () => {
		const wrapper = mount(InstallNudge, { props: { method: "api", busy: true } });
		const button = wrapper.find("[data-test=nudge-install]");
		expect(button.attributes("aria-disabled")).toBe("true");
		expect(button.attributes("disabled")).toBeUndefined();
		await button.trigger("click");
		expect(wrapper.emitted("install")).toBeUndefined();
	});
});
