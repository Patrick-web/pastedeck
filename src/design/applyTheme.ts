import { reactive, watchEffect } from "vue";
import { loadThemeSettings, resolveScheme, saveThemeSettings, themeVariables, type ThemeSettings } from "./theme";

/** The page colour index.html paints first (key "pd-paint"). */
function savePaint(bg: string): void {
	try {
		localStorage.setItem("pd-paint", bg);
	} catch {
		/* private mode: the first paint uses the system's light/dark */
	}
}

/** The theme setting, shared by the app and the settings sheet. Saved on every change. */
export const themeSettings: ThemeSettings = reactive(loadThemeSettings());

/** The system's light/dark, increased contrast and pointer, kept current by applyTheme(). */
export const themeEnv = reactive({ systemDark: false, contrastMore: false, coarse: false });

/**
 * Keep <html>'s --pd-* variables in step with the setting, the system's light/dark,
 * increased contrast and the pointer. Call once at start-up.
 */
export function applyTheme(root: HTMLElement = document.documentElement): void {
	const dark = matchMedia("(prefers-color-scheme: dark)");
	const more = matchMedia("(prefers-contrast: more)");
	const coarse = matchMedia("(pointer: coarse)");
	const env = themeEnv;
	Object.assign(env, { systemDark: dark.matches, contrastMore: more.matches, coarse: coarse.matches });
	dark.addEventListener("change", (e) => (env.systemDark = e.matches));
	more.addEventListener("change", (e) => (env.contrastMore = e.matches));
	coarse.addEventListener("change", (e) => (env.coarse = e.matches));

	watchEffect(() => {
		const settings = { theme: themeSettings.theme, scheme: themeSettings.scheme, hue: themeSettings.hue };
		const vars = themeVariables(settings, { systemDark: env.systemDark, contrastMore: env.contrastMore, pointer: env.coarse ? "coarse" : "fine" });
		for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
		root.dataset.scheme = resolveScheme(settings, env.systemDark);
		root.dataset.theme = settings.theme;
		const bg = vars["--pd-color-bg"] ?? "#000000";
		document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
		// index.html paints this colour before the app loads, so the installed app doesn't flash.
		root.style.background = bg;
		savePaint(bg);
		saveThemeSettings(settings);
	});
}
