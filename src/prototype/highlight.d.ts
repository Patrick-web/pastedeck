// PROTOTYPE: the installed highlight.js ships no types for its per-file entry points.
declare module "highlight.js/lib/core" {
	interface HighlightResult {
		value: string;
	}
	interface HLJS {
		registerLanguage(name: string, language: unknown): void;
		getLanguage(name: string): unknown;
		highlight(code: string, options: { language: string }): HighlightResult;
	}
	const hljs: HLJS;
	export default hljs;
}
declare module "highlight.js/lib/languages/*" {
	const language: unknown;
	export default language;
}
