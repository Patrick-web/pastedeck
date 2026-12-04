/**
 * `v-trap-focus`: keeps Tab and Shift+Tab inside a modal dialog while it is open, wrapping
 * from the last control to the first and back, and bringing focus back in if it is
 * elsewhere on the page. When dialogs stack (a confirm over a sheet), the newest one traps.
 * Register it on the component: `directives: { trapFocus }`.
 */
import type { Directive } from "vue";

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]';

/** Open dialogs, oldest first; only the last one traps. */
const open: HTMLElement[] = [];

function focusables(root: HTMLElement): HTMLElement[] {
	return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
		(el) => !el.hasAttribute("disabled") && el.getAttribute("tabindex") !== "-1" && !el.closest("[hidden], [inert]"),
	);
}

function onKeydown(event: KeyboardEvent) {
	const root = open.at(-1);
	if (event.key !== "Tab" || !root) return;
	const items = focusables(root);
	const first = items[0];
	const last = items.at(-1);
	if (!first || !last) {
		// Nothing to tab to: stay on the dialog itself.
		event.preventDefault();
		return;
	}
	const active = document.activeElement;
	const inside = active instanceof Node && root.contains(active);
	if (!inside || (event.shiftKey ? active === first : active === last)) {
		event.preventDefault();
		(event.shiftKey && inside ? last : first).focus();
	}
}

export const trapFocus: Directive<HTMLElement> = {
	mounted(el) {
		if (open.length === 0) document.addEventListener("keydown", onKeydown);
		open.push(el);
	},
	unmounted(el) {
		const i = open.indexOf(el);
		if (i >= 0) open.splice(i, 1);
		if (open.length === 0) document.removeEventListener("keydown", onKeydown);
	},
};
