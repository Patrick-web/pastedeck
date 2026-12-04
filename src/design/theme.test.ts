import { describe, expect, it } from "vitest";
import { contrast } from "./tokens";
import { DEFAULT_THEME, loadThemeSettings, resolveScheme, saveThemeSettings, THEME_ORDER, themeVariables, type ThemeSettings } from "./theme";

const env = { systemDark: false, contrastMore: false, pointer: "fine" as const };
const store = (value: string | null) => ({ getItem: () => value });

describe("theme settings", () => {

	it("starts in colour: Signature in blue, following the system's light or dark", () => {
		expect(DEFAULT_THEME).toEqual({ theme: "hue", scheme: "system", hue: 240 });
		expect(loadThemeSettings(store(null))).toEqual(DEFAULT_THEME);
		expect(resolveScheme(DEFAULT_THEME, true)).toBe("dark");
		expect(resolveScheme(DEFAULT_THEME, false)).toBe("light");
	});

	it("offers Mono, Graphite, Phosphor, Paper and Signature colour", () => {
		expect(THEME_ORDER).toEqual(["mono", "graphite", "phosphor", "paper", "hue"]);
	});

	it("keeps Graphite and Phosphor dark and Paper light whatever the setting", () => {
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "phosphor", scheme: "light" }, false)).toBe("dark");
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "graphite" }, false)).toBe("dark");
		expect(resolveScheme({ ...DEFAULT_THEME, theme: "paper", scheme: "dark" }, true)).toBe("light");
	});

	it("moves someone on the retired Amber theme to Signature colour in amber, dark", () => {
		expect(loadThemeSettings(store('{"theme":"amber","scheme":"system","hue":0}'))).toEqual({ theme: "hue", scheme: "dark", hue: 60 });
	});

	it("ignores saved values it doesn't know", () => {
		expect(loadThemeSettings(store("{not json"))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"neon","scheme":"dim","hue":"red"}'))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"paper","scheme":"dark","hue":-30}'))).toEqual({ theme: "paper", scheme: "dark", hue: 330 });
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

	/** Every theme in both schemes, Signature colour at a few hues. */
	const every = (): Array<[string, Record<string, string>]> => {
		const out: Array<[string, Record<string, string>]> = [];
		for (const theme of THEME_ORDER) {
			for (const systemDark of [false, true]) {
				for (const hue of theme === "hue" ? [0, 60, 150, 250, 300] : [0]) {
					out.push([`${theme}/${systemDark ? "dark" : "light"}/${hue}`, themeVariables({ ...DEFAULT_THEME, theme, hue }, { ...env, systemDark })]);
				}
			}
		}
		return out;
	};
	const v = (vars: Record<string, string>, name: string) => vars[name] ?? "";
	/** How far a #rrggbb colour is from grey: the spread of its channels. */
	const tint = (hex: string) => {
		const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
		return Math.max(r, g, b) - Math.min(r, g, b);
	};

	it("keeps text and secondary text readable (4.5:1) on every surface", () => {
		for (const [name, vars] of every()) {
			for (const surface of ["bg", "surface", "surface-overlay", "surface-sunken"]) {
				for (const ink of ["text", "text-secondary"]) {
					expect(contrast(v(vars, `--pd-color-${ink}`), v(vars, `--pd-color-${surface}`)), `${name}: ${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
				}
			}
			expect(contrast(v(vars, "--pd-color-on-inverse"), v(vars, "--pd-color-surface-inverse")), `${name}: on lit`).toBeGreaterThanOrEqual(4.5);
		}
	});

	it("keeps the page, text and lines near-neutral: the theme's colour is for lit things", () => {
		for (const [name, vars] of every()) {
			for (const role of ["bg", "surface", "text", "text-secondary", "border", "border-strong"]) {
				expect(tint(v(vars, `--pd-color-${role}`)), `${name}: ${role}`).toBeLessThanOrEqual(26);
			}
		}
		// ...and in the coloured themes, what's lit carries the colour.
		for (const theme of ["graphite", "phosphor", "paper"] as const) {
			expect(tint(v(themeVariables({ ...DEFAULT_THEME, theme }, env), "--pd-color-surface-inverse")), theme).toBeGreaterThan(60);
		}
	});

	it("gives status, eight devices and four paste kinds their own readable colours", () => {
		for (const [name, vars] of every()) {
			const status = ["success", "info", "warning", "danger"].map((s) => v(vars, `--pd-color-${s}`));
			const devices = Array.from({ length: 8 }, (_, i) => v(vars, `--pd-device-${i}`));
			const kinds = ["code", "link", "file", "image"].map((k) => v(vars, `--pd-kind-${k}`));
			expect(new Set(status).size, `${name}: status`).toBe(4);
			expect(new Set(devices).size, `${name}: devices`).toBe(8);
			expect(new Set(kinds).size, `${name}: kinds`).toBe(4);
			for (const [label, colours] of [["status", status], ["device", devices], ["kind", kinds]] as const) {
				for (const c of colours) {
					for (const surface of ["bg", "surface"]) {
						// Device names are text; status and kinds are icons and fills, but read as text too (errors).
						expect(contrast(c, v(vars, `--pd-color-${surface}`)), `${name}: ${label} ${c} on ${surface}`).toBeGreaterThanOrEqual(4.5);
					}
				}
			}
		}
	});
});
