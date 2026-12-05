import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import SettingsSheet from "./SettingsSheet.vue";
import { themeSettings } from "../design/applyTheme";
import { DEFAULT_THEME } from "../design/theme";
import { guessDeviceName } from "../room/device";
import { appInstaller } from "../pwa/installer";

const GUESS = guessDeviceName(navigator.userAgent);

function setup() {
	return mount(SettingsSheet, { attachTo: document.body });
}

beforeEach(() => {
	localStorage.clear();
	Object.assign(themeSettings, { theme: "mono", scheme: "system", hue: 0 });
});
afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = "";
});

describe("SettingsSheet", () => {
	it("closes from the close key, Escape and the scrim", async () => {
		const wrapper = setup();
		await wrapper.find("[data-test=close-settings]").trigger("click");
		await wrapper.find("[data-test=settings]").trigger("keydown", { key: "Escape" });
		await wrapper.find("[data-test=settings]").trigger("click");
		expect(wrapper.emitted("close")).toHaveLength(3);
	});

	it("picks a theme from tiles that show it in light and dark", async () => {
		const wrapper = setup();
		await wrapper.find("[data-test=theme-row]").trigger("click");
		const tiles = wrapper.findAll("[data-test^=theme-][role=radio]");
		expect(tiles).toHaveLength(8);
		expect(wrapper.find("[data-test=theme-mono]").attributes("aria-checked")).toBe("true");
		const copper = wrapper.find("[data-test=theme-copper]");
		expect((copper.find("[data-test=half-light]").element as HTMLElement).style.getPropertyValue("--pd-color-bg")).not.toBe(
			(copper.find("[data-test=half-dark]").element as HTMLElement).style.getPropertyValue("--pd-color-bg"),
		);

		await wrapper.find("[data-test=theme-paper]").trigger("click");
		expect(themeSettings.theme).toBe("paper");
		expect(wrapper.find("[data-test=theme-paper]").attributes("aria-checked")).toBe("true");

		await wrapper.find("[data-test=theme-paper]").trigger("keydown", { key: "ArrowRight" });
		expect(themeSettings.theme).toBe("copper");
		await wrapper.find("[data-test=back]").trigger("click");
		expect(wrapper.find("[data-test=theme-row]").text()).toContain("Copper");
	});

	it("previews the theme being looked at, in the light or dark chosen there", async () => {
		const wrapper = setup();
		await wrapper.find("[data-test=theme-row]").trigger("click");
		expect(wrapper.find("[data-test=theme-preview] figcaption").text()).toBe("Mono · Light");

		await wrapper.find("[data-test=theme-vfd]").trigger("focus");
		expect(wrapper.find("[data-test=theme-preview] figcaption").text()).toBe("VFD · Light");
		await wrapper.find("[data-test=scheme-dark]").trigger("click");
		expect(themeSettings.scheme).toBe("dark");
		expect(wrapper.find("[data-test=theme-preview] figcaption").text()).toBe("VFD · Dark");

		await wrapper.find("[data-test=theme-vfd]").trigger("blur");
		expect(wrapper.find("[data-test=theme-preview] figcaption").text()).toBe("Mono · Dark");
	});

	it("sets light or dark in every theme", async () => {
		const wrapper = setup();
		await wrapper.find("[data-test=scheme-dark]").trigger("click");
		expect(themeSettings.scheme).toBe("dark");
		expect(wrapper.find("[data-test=scheme-dark]").attributes("aria-checked")).toBe("true");

		for (const theme of ["graphite", "phosphor", "paper"] as const) {
			themeSettings.theme = theme;
			await flushPromises();
			await wrapper.find("[data-test=scheme-light]").trigger("click");
			expect(themeSettings.scheme, theme).toBe("light");
		}
	});

	it("offers a colour only for the signature theme", async () => {
		const wrapper = setup();
		expect(wrapper.find("[data-test=colour-row]").exists()).toBe(false);

		themeSettings.theme = "hue";
		await flushPromises();
		await wrapper.find("[data-test=colour-row]").trigger("click");
		await wrapper.find("[data-test=hue-210]").trigger("click");
		expect(themeSettings.hue).toBe(210);
	});

	it("renames this device, and goes back to the guess when emptied", async () => {
		const wrapper = setup();
		expect(wrapper.find("[data-test=device-name-row]").text()).toContain(GUESS);

		await wrapper.find("[data-test=device-name-row]").trigger("click");
		await wrapper.find("[data-test=device-name]").setValue("Kitchen tablet");
		await wrapper.find("[data-test=name-form]").trigger("submit");

		expect(localStorage.getItem("pd-device-name")).toBe("Kitchen tablet");
		expect(wrapper.emitted("device-name")).toEqual([["Kitchen tablet"]]);
		expect(wrapper.find("[data-test=device-name-row]").text()).toContain("Kitchen tablet");

		await wrapper.find("[data-test=device-name-row]").trigger("click");
		await wrapper.find("[data-test=device-name]").setValue("  ");
		await wrapper.find("[data-test=name-form]").trigger("submit");
		expect(localStorage.getItem("pd-device-name")).toBeNull();
		expect(wrapper.emitted("device-name")?.[1]).toEqual([GUESS]);
	});

	it("forgets the last room, with Undo for 10 seconds", async () => {
		vi.useFakeTimers();
		localStorage.setItem("pd-last-room", "maple-river-tiger-cloud");
		const wrapper = setup();
		expect(wrapper.find("[data-test=last-room]").text()).toContain("maple river tiger cloud");

		await wrapper.find("[data-test=forget-last-room]").trigger("click");
		expect(localStorage.getItem("pd-last-room")).toBeNull();
		expect(wrapper.emitted("last-room")).toEqual([[null]]);
		expect(wrapper.find("[data-test=last-room]").text()).toContain("None");

		await wrapper.find("[data-test=undo]").trigger("click");
		expect(localStorage.getItem("pd-last-room")).toBe("maple-river-tiger-cloud");
		expect(wrapper.emitted("last-room")?.[1]).toEqual(["maple-river-tiger-cloud"]);

		await wrapper.find("[data-test=forget-last-room]").trigger("click");
		vi.advanceTimersByTime(10_000);
		await flushPromises();
		expect(wrapper.find("[data-test=undo]").exists()).toBe(false);
	});

	it("forgets everything only after a confirm", async () => {
		localStorage.setItem("pd-last-room", "maple-river-tiger-cloud");
		localStorage.setItem("pd-device-name", "Mine");
		localStorage.setItem("pd-event-saved:abc", "1");
		themeSettings.theme = "paper";
		const wrapper = setup();

		await wrapper.find("[data-test=privacy-row]").trigger("click");
		await wrapper.find("[data-test=forget-everything]").trigger("click");
		expect(localStorage.getItem("pd-device-name")).toBe("Mine");

		await wrapper.find("[data-test=cancel-forget]").trigger("click");
		expect(wrapper.find("[data-test=confirm-forget]").exists()).toBe(false);

		await wrapper.find("[data-test=forget-everything]").trigger("click");
		await wrapper.find("[data-test=confirm-forget]").trigger("click");
		await flushPromises();

		expect(themeSettings.theme).toBe(DEFAULT_THEME.theme);
		expect(localStorage.length).toBe(0);
		expect(wrapper.emitted("device-name")).toEqual([[GUESS]]);
		expect(wrapper.emitted("last-room")).toEqual([[null]]);
	});
});

describe("SettingsSheet: installing", () => {
	afterEach(() => {
		appInstaller().state.method = "none";
		appInstaller().state.standalone = false;
	});

	it("has no App section where the browser can't install", () => {
		expect(setup().find("[data-test=install-row]").exists()).toBe(false);
	});

	it("shows Safari's steps from the Add to Home Screen row", async () => {
		appInstaller().state.method = "ios";
		const wrapper = setup();
		const row = wrapper.find("[data-test=install-row]");
		expect(row.text()).toContain("Add to Home Screen");
		await row.trigger("click");
		await flushPromises();
		expect(wrapper.find("[data-test=install-steps]").exists()).toBe(true);
	});

	it("says it is installed inside the app", () => {
		appInstaller().state.standalone = true;
		expect(setup().find("[data-test=installed-row]").text()).toContain("Installed");
	});
});
