import type { Directive } from "vue";
import type { HLJSApi } from "highlight.js";

/**
 * Code highlighting, loaded on first use: highlight.js with its "common" set of
 * about 36 popular languages comes as its own chunk the first time a code paste
 * is shown, so it isn't part of the app's first download.
 */
let loading: Promise<HLJSApi> | null = null;

function loadHighlighter(): Promise<HLJSApi> {
	loading ??= import("highlight.js/lib/common").then((module) => module.default);
	return loading;
}

async function highlight(el: HTMLElement) {
	const hljs = await loadHighlighter();
	for (const code of el.querySelectorAll("code")) {
		// Re-highlighting needs the plain text back, and highlight.js refuses an element it already did.
		const text = code.textContent;
		code.textContent = text;
		delete code.dataset.highlighted;
		hljs.highlightElement(code);
	}
}

/** `v-highlightjs` on an element: highlights the `<code>` inside it, now and whenever it changes. */
export const highlightjs: Directive<HTMLElement> = {
	mounted: (el) => void highlight(el),
	updated: (el) => void highlight(el),
};
