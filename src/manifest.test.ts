import { describe, expect, it } from "vitest";
import raw from "../public/site.webmanifest?raw";

const manifest = JSON.parse(raw);
const publicFiles = Object.keys(import.meta.glob("../public/*")).map((path) => path.slice("../public".length));

describe("web app manifest", () => {
	it("names the app so it can be installed", () => {
		expect(manifest.name).toBe("Paste Deck");
		expect(manifest.short_name).toBeTruthy();
		expect(manifest.start_url).toBe("/");
		expect(manifest.display).toBe("standalone");
	});

	it("points only at icons that exist", () => {
		expect(manifest.icons.length).toBeGreaterThan(0);
		for (const icon of manifest.icons) expect(publicFiles).toContain(icon.src);
	});
});
