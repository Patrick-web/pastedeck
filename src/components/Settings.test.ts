import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import Settings from "./Settings.vue";

beforeEach(() => {
	localStorage.clear();
	document.head.innerHTML = '<meta name="theme-color" content="#F2E1E1">';
	document.body.innerHTML = '<div class="app"></div>';
});
afterEach(() => localStorage.clear());

const mountSettings = () => mount(Settings, { props: { showSettings: true }, attachTo: document.body });

describe("Settings", () => {
	it("says dark mode is off, then on after switching it on", async () => {
		const wrapper = mountSettings();
		expect(wrapper.find("[data-test=dark-mode-state]").text()).toBe("Off");

		await wrapper.find("[data-test=dark-mode]").trigger("click");

		expect(wrapper.find("[data-test=dark-mode-state]").text()).toBe("On");
		wrapper.unmount();
	});
});
