import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import ThemePreview from "./ThemePreview.vue";
import PasteCard from "../../ui/PasteCard.vue";
import { themeVariables, type ThemeId } from "../../design/theme";

type Props = { themeId: ThemeId; scheme: "light" | "dark"; hue: number; contrastMore?: boolean };
const mountPreview = (props: Props) => mount(ThemePreview, { props, global: { directives: { highlightjs: {} } } });

describe("ThemePreview", () => {
	it("sets the theme's own variables on the preview only", () => {
		const wrapper = mountPreview({ themeId: "paper", scheme: "dark", hue: 0 });
		const want = themeVariables({ theme: "paper", scheme: "dark", hue: 0 }, { systemDark: false, contrastMore: false, pointer: "fine" });
		const screen = wrapper.find("[data-test=preview-screen]").element as HTMLElement;
		expect(screen.style.getPropertyValue("--pd-color-bg")).toBe(want["--pd-color-bg"]);
		expect(screen.style.getPropertyValue("--pd-code-keyword")).toBe(want["--pd-code-keyword"]);
		expect(document.documentElement.style.getPropertyValue("--pd-color-bg")).toBe("");
	});

	it("shows the real parts: a code paste card, keys and status colours", () => {
		const wrapper = mountPreview({ themeId: "vfd", scheme: "light", hue: 0 });
		const card = wrapper.findComponent(PasteCard);
		expect(card.exists()).toBe(true);
		expect(card.props("entry").paste.paste_type).toBe("code");
		expect(wrapper.find(".btn.primary").exists()).toBe(true);
		expect(wrapper.findAll("[data-test=preview-status] span")).toHaveLength(4);
	});

	it("can't be used or read as part of the page, and says what it shows", () => {
		const wrapper = mountPreview({ themeId: "copper", scheme: "dark", hue: 0 });
		expect(wrapper.find("[data-test=preview-screen]").attributes("inert")).toBeDefined();
		expect(wrapper.find("figcaption").text()).toBe("Copper · Dark");
	});

	it("follows increased contrast", () => {
		const normal = mountPreview({ themeId: "graphite", scheme: "dark", hue: 0 });
		const more = mountPreview({ themeId: "graphite", scheme: "dark", hue: 0, contrastMore: true });
		const v = (w: ReturnType<typeof mountPreview>) => (w.find("[data-test=preview-screen]").element as HTMLElement).style.getPropertyValue("--pd-color-text-secondary");
		expect(v(more)).not.toBe(v(normal));
	});
});
