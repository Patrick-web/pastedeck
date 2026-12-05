import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import raw from "../public/site.webmanifest?raw";
import { readLaunch } from "./pwa/launch";

const manifest = JSON.parse(raw);
const publicFiles = Object.keys(import.meta.glob("../public/**/*")).map((path) => path.slice("../public".length));

describe("web app manifest", () => {
	it("names the app and gives it one fixed identity, so it can be installed", () => {
		expect(manifest.id).toBe("/");
		expect(manifest.name).toBe("Paste Deck");
		expect(manifest.short_name.length).toBeLessThanOrEqual(12);
		expect(manifest.start_url).toBe("/");
		expect(manifest.display).toBe("standalone");
	});

	it("has a description that fits Chrome's install sheet (about 324 characters)", () => {
		expect(manifest.description.length).toBeGreaterThan(40);
		expect(manifest.description.length).toBeLessThanOrEqual(300);
	});

	it("points only at icons that exist, with 192 and 512 sizes for every purpose", () => {
		for (const icon of manifest.icons) expect(publicFiles).toContain(icon.src);
		for (const purpose of ["any", "maskable"]) {
			const sizes = manifest.icons.filter((i: { purpose: string }) => i.purpose === purpose).map((i: { sizes: string }) => i.sizes);
			expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
		}
		// Never "any maskable" in one entry: the padding a mask needs would shrink the plain icon.
		expect(manifest.icons.every((i: { purpose: string }) => !i.purpose.includes(" "))).toBe(true);
		expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "monochrome")).toBe(true);
	});

	it("has screenshots for Chrome's richer install sheet, on phones and on desktops", () => {
		for (const form of ["narrow", "wide"]) {
			const shots = manifest.screenshots.filter((s: { form_factor: string }) => s.form_factor === form);
			expect(shots.length).toBeGreaterThan(0);
			// Chrome's rules: one aspect ratio per form factor, 320–3840 px a side, the long side at most 2.3 × the short.
			const ratios = new Set(shots.map((s: { sizes: string }) => s.sizes));
			expect(ratios.size).toBe(1);
			for (const shot of shots) {
				expect(publicFiles).toContain(shot.src);
				const [w, h] = shot.sizes.split("x").map(Number);
				expect(Math.min(w, h)).toBeGreaterThanOrEqual(320);
				expect(Math.max(w, h)).toBeLessThanOrEqual(3840);
				expect(Math.max(w, h) / Math.min(w, h)).toBeLessThanOrEqual(2.3);
				expect(shot.label).toBeTruthy();
			}
		}
		expect(manifest.screenshots.length).toBeLessThanOrEqual(8);
	});

	it("declares each screenshot at the size the image really is", () => {
		for (const shot of manifest.screenshots) {
			// A PNG keeps its width and height at bytes 16–23 of the file.
			const png = readFileSync(`public${shot.src}`);
			expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, shot.src).toBe(shot.sizes);
		}
	});

	it("has shortcuts the app understands", () => {
		const starts = manifest.shortcuts.map((s: { url: string }) => readLaunch(new URL(s.url, "https://x").search).start);
		expect(starts).toEqual(["room", "nearby", "event"]);
	});

	it("takes shares as a POST of text and files to /share, which the service worker handles", () => {
		expect(manifest.share_target).toMatchObject({ action: "/share", method: "POST", enctype: "multipart/form-data" });
		expect(manifest.share_target.params).toMatchObject({ title: "title", text: "text", url: "url" });
		expect(manifest.share_target.params.files[0].name).toBe("files");
	});

	it("reuses the open window when launched again", () => {
		expect(manifest.launch_handler.client_mode[0]).toBe("focus-existing");
	});
});
