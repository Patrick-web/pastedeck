/**
 * Overlays enter with one shared set of animations (motion.css), so every sheet, dialog,
 * menu and the install nudge move alike. This scans the templates: every cut-corner modal
 * and every menu must carry one of the entrance classes, and no component may keep its own
 * copy of those keyframes.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const MOTION_CSS = readFileSync(join(__dirname, "motion.css"), "utf8");
const ENTRANCES = ["pd-rise", "pd-drop", "pd-lift", "pd-pop"];

function vueFiles(dir: string): string[] {
	const out: string[] = [];
	for (const f of readdirSync(dir)) {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) out.push(...vueFiles(p));
		else if (p.endsWith(".vue")) out.push(p);
	}
	return out;
}

/** Opening tags in a file's template that match `test`. */
function openingTags(file: string, test: (tag: string) => boolean): string[] {
	const src = readFileSync(file, "utf8");
	const template = src.slice(0, src.indexOf("<script"));
	return (template.match(/<[a-zA-Z][^>]*>/g) ?? []).filter(test);
}

const files = vueFiles(SRC);
const hasEntrance = (tag: string) => ENTRANCES.some((c) => tag.includes(c));

describe("overlay motion", () => {
	it("defines each entrance once, from the motion tokens", () => {
		for (const name of ENTRANCES) expect(MOTION_CSS).toContain(`.${name}`);
		expect(MOTION_CSS).toContain("var(--pd-motion-medium");
		expect(MOTION_CSS).toContain("var(--pd-motion-ease-enter");
	});

	it("every cut-corner dialog or sheet enters with a shared animation", () => {
		const missing: string[] = [];
		for (const file of files) {
			for (const tag of openingTags(file, (t) => /role="(alert)?dialog"/.test(t) && t.includes("pd-cut"))) {
				if (!hasEntrance(tag)) missing.push(`${file.slice(SRC.length)}: ${tag.slice(0, 80)}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("every menu enters with the stepped fade", () => {
		const missing: string[] = [];
		for (const file of files) {
			for (const tag of openingTags(file, (t) => t.includes('role="menu"'))) {
				if (!tag.includes("pd-pop")) missing.push(`${file.slice(SRC.length)}: ${tag.slice(0, 80)}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("the install nudge lifts in", () => {
		const [root] = openingTags(join(SRC, "pwa/InstallNudge.vue"), (t) => t.includes('class="nudge'));
		expect(root).toContain("pd-lift");
	});

	it("no component keeps its own copy of the entrance keyframes", () => {
		const copies = files.filter((f) => /@keyframes (drop-in|rise)\b/.test(readFileSync(f, "utf8")));
		expect(copies.map((f) => f.slice(SRC.length))).toEqual([]);
	});
});
