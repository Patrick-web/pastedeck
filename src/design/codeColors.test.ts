import { describe, expect, it } from "vitest";
import { CODE_ROLES, codeColors } from "./codeColors";
import { skinTokens } from "./tokens";
import { THEME_ORDER, themeFor } from "./theme";

/** WCAG contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
	const lum = (hex: string) => {
		const [r, g, bl] = [1, 3, 5].map((i) => {
			const c = parseInt(hex.slice(i, i + 2), 16) / 255;
			return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		}) as [number, number, number];
		return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
	};
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
	return (x + 0.05) / (y + 0.05);
}

describe("code colours", () => {
	for (const id of THEME_ORDER.filter((t) => t !== "hue")) {
		for (const scheme of ["light", "dark"] as const) {
			it(`${id} (${scheme}): every role is readable on the card and sunken surfaces`, () => {
				const theme = themeFor(id, scheme, skinTokens("signature", { scheme, hue: 0, contrastMore: false, pointer: "fine" }));
				const colors = codeColors(id, theme.scheme ?? scheme, 0);
				for (const role of CODE_ROLES) {
					for (const bg of [theme.surface.raised, theme.surface.sunken]) {
						expect(contrast(colors[role], bg), `${role} on ${bg}`).toBeGreaterThanOrEqual(4.5);
					}
				}
			});
		}
	}

	it("gives the roles distinct colours, so code isn't one colour", () => {
		for (const id of THEME_ORDER) {
			const c = codeColors(id, "dark", 220);
			expect(new Set([c.keyword, c.string, c.number, c.title, c.type]).size).toBe(5);
		}
	});

	it("follows the Signature hue", () => {
		expect(codeColors("hue", "dark", 30).keyword).not.toBe(codeColors("hue", "dark", 200).keyword);
	});
});
