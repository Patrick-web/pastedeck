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

	it("offers eight themes, Signature colour last", () => {
		expect(THEME_ORDER).toEqual(["mono", "graphite", "phosphor", "paper", "copper", "vfd", "ultraviolet", "hue"]);
	});

	it("follows the light/dark setting in every theme", () => {
		for (const theme of THEME_ORDER) {
			expect(resolveScheme({ ...DEFAULT_THEME, theme, scheme: "light" }, true), theme).toBe("light");
			expect(resolveScheme({ ...DEFAULT_THEME, theme, scheme: "dark" }, false), theme).toBe("dark");
			const light = themeVariables({ ...DEFAULT_THEME, theme, scheme: "light" }, env);
			const dark = themeVariables({ ...DEFAULT_THEME, theme, scheme: "dark" }, env);
			expect(contrast(light["--pd-color-bg"] ?? "", "#000000"), theme).toBeGreaterThan(contrast(dark["--pd-color-bg"] ?? "", "#000000") * 5);
		}
	});

	it("raises contrast when the system asks for more", () => {
		for (const theme of THEME_ORDER) {
			for (const scheme of ["light", "dark"] as const) {
				const more = themeVariables({ ...DEFAULT_THEME, theme, scheme }, { ...env, contrastMore: true });
				const on = (fg: string) => contrast(more[`--pd-color-${fg}`] ?? "", more["--pd-color-bg"] ?? "");
				expect(on("text-secondary"), `${theme}/${scheme} secondary`).toBeGreaterThanOrEqual(7);
				expect(on("text-muted"), `${theme}/${scheme} muted`).toBeGreaterThanOrEqual(4.5);
				expect(on("border"), `${theme}/${scheme} border`).toBeGreaterThanOrEqual(3);
			}
		}
	});

	it("ignores saved values it doesn't know", () => {
		expect(loadThemeSettings(store("{not json"))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"neon","scheme":"dim","hue":"red"}'))).toEqual(DEFAULT_THEME);
		expect(loadThemeSettings(store('{"theme":"amber","scheme":"dark","hue":0}'))).toEqual({ ...DEFAULT_THEME, scheme: "dark", hue: 0 });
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
		for (const theme of THEME_ORDER.filter((t) => t !== "mono")) {
			for (const scheme of ["light", "dark"] as const) {
				expect(tint(v(themeVariables({ ...DEFAULT_THEME, theme, scheme }, env), "--pd-color-surface-inverse")), `${theme}/${scheme}`).toBeGreaterThan(60);
			}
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
