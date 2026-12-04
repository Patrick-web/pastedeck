import { describe, expect, it } from "vitest";
import { precacheList, PUBLIC_FILES, swVersion } from "./serviceWorker";

describe("what the service worker keeps on the device", () => {
	it("keeps the app's code, styles and Latin fonts, but not other scripts' fonts, maps or the page itself", () => {
		const list = precacheList([
			"index.html",
			"assets/index-abc.js",
			"assets/index-abc.css",
			"assets/languages-xyz.js",
			"assets/index-abc.js.map",
			"assets/google-sans-flex-latin-wght-normal-1.woff2",
			"assets/google-sans-flex-latin-ext-wght-normal-2.woff2",
			"assets/google-sans-flex-nushu-wght-normal-3.woff2",
		]);
		expect(list).toEqual([
			"/assets/index-abc.js",
			"/assets/index-abc.css",
			"/assets/languages-xyz.js",
			"/assets/google-sans-flex-latin-wght-normal-1.woff2",
			...PUBLIC_FILES,
		]);
	});

	it("gets a new version whenever a kept file changes", () => {
		expect(swVersion(["/a-1.js"])).toBe(swVersion(["/a-1.js"]));
		expect(swVersion(["/a-1.js"])).not.toBe(swVersion(["/a-2.js"]));
	});
});
