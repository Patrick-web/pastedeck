import { describe, expect, it } from "vitest";
import indexHtml from "../index.html?raw";

// Everything the browser loads as styles, fonts or scripts from these files.
const sources: Record<string, string> = {
	"index.html": indexHtml,
	...(import.meta.glob(["./**/*.vue", "./**/*.css", "./**/*.scss", "!./design/**"], {
		query: "?raw",
		import: "default",
		eager: true,
	}) as Record<string, string>),
};

/** URLs on other sites that a page would fetch: CSS url()/@import, <link href>, <script src>. */
function remoteLoads(text: string) {
	const patterns = [
		/@import\s+(?:url\()?\s*["']?(https?:)?\/\/[^"')\s]+/g,
		/url\(\s*["']?(?:https?:)?\/\/[^"')\s]+/g,
		/<link\b[^>]*\bhref=["'](?:https?:)?\/\/[^"']+/g,
		/<script\b[^>]*\bsrc=["'](?:https?:)?\/\/[^"']+/g,
	];
	return patterns.flatMap((p) => text.match(p) ?? []);
}

describe("third-party sites", () => {
	it("finds the files it checks", () => {
		expect(Object.keys(sources)).toContain("./App.vue");
	});

	it("loads no fonts, styles or scripts from other sites", () => {
		const found = Object.entries(sources).flatMap(([file, text]) => remoteLoads(text).map((url) => `${file}: ${url}`));
		expect(found).toEqual([]);
	});
});
