import type { Directive } from "vue";
import "./code.css";

/**
 * Code highlighting, loaded on first use: highlight.js with 21 languages (languages.ts)
 * comes as its own chunk the first time a code paste is shown, so it isn't part of the
 * app's first download. Colours come from the theme (code.css, codeColors.ts).
 */
type Highlighter = typeof import("./languages").default;

let loading: Promise<Highlighter> | null = null;

function loadHighlighter(): Promise<Highlighter> {
	loading ??= import("./languages").then((module) => module.default);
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
