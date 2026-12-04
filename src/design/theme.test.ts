import { describe, expect, it } from "vitest";
import { contrast } from "./tokens";
import { DEFAULT_THEME, loadThemeSettings, resolveScheme, saveThemeSettings, THEME_ORDER, themeVariables, type ThemeSettings } from "./theme";

const env = { systemDark: false, contrastMore: false, pointer: "fine" as const };
const store = (value: string | null) => ({ getItem: () => value });

describe("theme settings", () => {
	it("defaults to black and white, following the system's light or dark", () => {
		expect(loadThemeSettings(store(null))).toEqual(DEFAULT_THEME);
		expect(DEFAULT_THEME.theme).toBe("mono");
		expect(resolveScheme(DEFAULT_THEME, true)).toBe("dark");
		expect(resolveScheme(DEFAULT_THEME, false)).toBe("light");
	});

	it("keeps Phosphor and Amber dark and Paper light whatever the setting", () => {
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "phosphor", scheme: "light" }, false)).toBe("dark");
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "amber" }, false)).toBe("dark");
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "paper", scheme: "dark" }, true)).toBe("light");
	});

	it("ignores saved values it doesn't know", () => {
		expect(loadThemeSettings(store("{not json"))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"neon","scheme":"dim","hue":"red"}'))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"amber","scheme":"dark","hue":-30}'))).toEqual({ theme: "amber", scheme: "dark", hue: 330 });
	});

	it("saves what it loads", () => {
		let saved = "";
		const settings: ThemeSettings = { theme: "paper", scheme: "light", hue: 120 };
		saveThemeSettings(settings, { setItem: (_k, v) => (saved = v) });
		expect(loadThemeSettings(store(saved))).toEqual(settings);
	});
});

describe("theme variables", () => {
	it("has square corners and the two bundled faces in every theme", () => {
		for (const theme of THEME_ORDER) {
			const vars = themeVariables({ ...DEFAULT_THEME, theme }, env);
			expect(vars["--pd-radius-card"]).toBe("0px");
			expect(vars["--pd-radius-control"]).toBe("0px");
			expect(vars["--pd-font-ui"]).toContain("Google Sans Flex");
			expect(vars["--pd-font-display"]).toContain("Space Grotesk");
		}
	});

	it("fills the whole hierarchy ladder in every theme and scheme", () => {
		const names = ["bg", "surface", "surface-overlay", "surface-sunken", "surface-inverse", "on-inverse", "border-subtle", "border", "border-strong", "text", "text-secondary", "text-muted", "danger", "warning"];
		for (const theme of THEME_ORDER) {
			for (const systemDark of [false, true]) {
				const vars = themeVariables({ ...DEFAULT_THEME, theme }, { ...env, systemDark });
				for (const n of names) expect(vars[`--pd-color-${n}`], `${theme} ${n}`).toBeTruthy();
			}
		}
	});

	it("keeps secondary text readable (4.5:1) on the page in the fixed-colour themes", () => {
		for (const theme of ["mono", "phosphor", "amber", "paper"] as const) {
			for (const systemDark of [false, true]) {
				const vars = themeVariables({ ...DEFAULT_THEME, theme }, { ...env, systemDark });
				expect(contrast(vars["--pd-color-text-secondary"]!, vars["--pd-color-bg"]!), theme).toBeGreaterThanOrEqual(4.5);
			}
		}
	});
});
