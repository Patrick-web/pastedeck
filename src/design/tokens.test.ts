import { describe, expect, it } from "vitest";
import { contrast, cssVariables, oklch, SCHEMES, SKINS, skinTokens, type ColorSet } from "./tokens";

// Signature colours come from the user's hue, so check hues all round the wheel.
const HUES = Array.from({ length: 12 }, (_, i) => i * 30);

function everyColorSet(): Array<{ name: string; colors: ColorSet }> {
	const sets: Array<{ name: string; colors: ColorSet }> = [];
	for (const skin of SKINS) {
		for (const scheme of SCHEMES) {
			for (const more of [false, true]) {
				for (const hue of skin === "signature" ? HUES : [0]) {
					const colors = skinTokens(skin, { scheme, hue, contrastMore: more }).colors;
					sets.push({ name: `${skin} ${scheme}${more ? " more-contrast" : ""}${skin === "signature" ? ` hue ${hue}` : ""}`, colors });
				}
			}
		}
	}
	return sets;
}

describe("contrast", () => {
	it("matches known WCAG values", () => {
		expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
		expect(contrast("#FFFFFF", "#0088FF")).toBeCloseTo(3.52, 2);
		expect(contrast("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
	});
});

describe("oklch", () => {
	it("converts to sRGB hex", () => {
		expect(oklch(1, 0, 0)).toBe("#FFFFFF");
		expect(oklch(0, 0, 0)).toBe("#000000");
		expect(oklch(0.6279, 0.2577, 29.23)).toBe("#FF0000");
	});

	it("brings out-of-gamut colours back into sRGB instead of clipping channels", () => {
		expect(oklch(0.9, 0.4, 145)).toMatch(/^#[0-9A-F]{6}$/);
	});
});

describe("skin colours meet WCAG 2.2 AA", () => {
	const sets = everyColorSet();

	it.each(sets)("$name: body and secondary text on every surface ≥ 4.5", ({ colors }) => {
		for (const surface of [colors.bg, colors.surface, colors.surfaceRaised, colors.surfaceSunken]) {
			expect(contrast(colors.text, surface)).toBeGreaterThanOrEqual(4.5);
			expect(contrast(colors.textSecondary, surface)).toBeGreaterThanOrEqual(4.5);
		}
	});

	it.each(sets)("$name: links and status text on bg and surface ≥ 4.5", ({ colors }) => {
		for (const surface of [colors.bg, colors.surface]) {
			for (const fg of [colors.accentText, colors.danger, colors.success]) {
				expect(contrast(fg, surface)).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	it.each(sets)("$name: labels on filled buttons ≥ 4.5", ({ colors }) => {
		expect(contrast(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
		expect(contrast(colors.onDanger, colors.danger)).toBeGreaterThanOrEqual(4.5);
	});

	it.each(sets)("$name: focus ring, accent and warning icons against bg ≥ 3", ({ colors }) => {
		for (const fg of [colors.focus, colors.accent, colors.warning]) {
			expect(contrast(fg, colors.bg)).toBeGreaterThanOrEqual(3);
		}
	});
});

describe("sizes follow the platform minimums", () => {
	it("keeps touch targets at the platform minimum", () => {
		expect(skinTokens("ios").size.target).toBeGreaterThanOrEqual(44);
		expect(skinTokens("android").size.target).toBeGreaterThanOrEqual(48);
		expect(skinTokens("signature").size.target).toBeGreaterThanOrEqual(44);
	});

	it("uses touch sizes for desktop skins under a coarse pointer", () => {
		expect(skinTokens("mac").size.target).toBe(28);
		expect(skinTokens("mac", { pointer: "coarse" }).size.target).toBeGreaterThanOrEqual(44);
		expect(skinTokens("windows", { pointer: "coarse" }).size.target).toBeGreaterThanOrEqual(44);
	});

	it("never sets body text below the platform default", () => {
		expect(skinTokens("ios").type.body.size).toBe(17);
		expect(skinTokens("mac").type.body.size).toBe(13);
		expect(skinTokens("windows").type.body.size).toBe(14);
		for (const skin of SKINS) expect(skinTokens(skin).type.caption.size).toBeGreaterThanOrEqual(10);
	});
});

describe("cssVariables", () => {
	it("flattens a skin into --pd-* custom properties", () => {
		const vars = cssVariables(skinTokens("ios", { scheme: "dark" }));
		expect(vars["--pd-color-bg"]).toBe("#000000");
		expect(vars["--pd-type-body-size"]).toBe("17px");
		expect(vars["--pd-radius-card"]).toMatch(/px$/);
		expect(vars["--pd-font-ui"]).toContain("-apple-system");
		expect(Object.keys(vars).every((name) => name.startsWith("--pd-"))).toBe(true);
	});
});
