import { describe, expect, it } from "vitest";
import { pagesRedirect } from "./pagesRedirect";

const TARGET = "https://pastedeck.justpatrick.workers.dev";

function build(env: Record<string, string | undefined>) {
	const emitted: { fileName: string; source: string }[] = [];
	const plugin = pagesRedirect(TARGET, env);
	const generateBundle = plugin.generateBundle as (this: unknown) => void;
	generateBundle.call({ emitFile: (file: { fileName: string; source: string }) => emitted.push(file) });
	return emitted;
}

describe("pagesRedirect", () => {
	it("sends every path on the old Pages site to the Worker", () => {
		expect(build({ CF_PAGES: "1" })).toEqual([
			{ type: "asset", fileName: "_redirects", source: `/* ${TARGET}/:splat 301\n` },
		]);
	});

	it("adds nothing to other builds (the Worker serves the same dist/)", () => {
		expect(build({})).toEqual([]);
	});
});
