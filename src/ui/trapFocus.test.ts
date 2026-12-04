import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, withDirectives } from "vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { trapFocus } from "./trapFocus";

enableAutoUnmount(afterEach);

const Dialog = defineComponent({
	render: () =>
		h("div", [
			h("button", { "data-test": "outside" }, "Outside"),
			withDirectives(
				h("section", { role: "dialog" }, [
					h("button", { "data-test": "first" }, "First"),
					h("button", { disabled: true }, "Off"),
					h("a", { href: "#x", "data-test": "middle" }, "Link"),
					h("span", { tabindex: "-1" }, "Not in the order"),
					h("input", { "data-test": "last" }),
				]),
				[[trapFocus]],
			),
		]),
});

function setup() {
	const wrapper = mount(Dialog, { attachTo: document.body });
	const el = (test: string) => wrapper.find<HTMLElement>(`[data-test=${test}]`).element;
	const tab = (shiftKey = false) => {
		const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
		(document.activeElement ?? document.body).dispatchEvent(event);
		return event;
	};
	return { el, tab };
}

describe("trapFocus", () => {
	it("wraps Tab from the last control to the first", () => {
		const { el, tab } = setup();
		el("last").focus();

		expect(tab().defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(el("first"));
	});

	it("wraps Shift+Tab from the first control to the last", () => {
		const { el, tab } = setup();
		el("first").focus();

		expect(tab(true).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(el("last"));
	});

	it("leaves Tab alone between controls inside", () => {
		const { el, tab } = setup();
		el("middle").focus();

		expect(tab().defaultPrevented).toBe(false);
	});

	it("brings focus back in when it is somewhere else on the page", () => {
		const { el, tab } = setup();
		el("outside").focus();

		expect(tab().defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(el("first"));
	});
});
