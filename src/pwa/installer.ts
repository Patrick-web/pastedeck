import { reactive } from "vue";
import { installMethod, markInstalled, type InstallMethod } from "./install";

/** Chrome's beforeinstallprompt event (not in TypeScript's DOM types). */
interface InstallPromptEvent extends Event {
	prompt(): Promise<void>;
	userChoice: Promise<{ outcome: string }>;
}

/** The parts of window the installer uses, so tests can pass a fake. */
export interface InstallerWindow {
	addEventListener(type: string, listener: (e: Event) => void): void;
	navigator: { userAgent: string; maxTouchPoints: number; standalone?: boolean; install?: () => Promise<unknown> };
	matchMedia(query: string): { matches: boolean; addEventListener(type: "change", listener: () => void): void };
	localStorage: Pick<Storage, "getItem" | "setItem">;
}

export type InstallResult = "installed" | "dismissed" | "failed" | "steps";

export interface InstallerState {
	method: InstallMethod;
	standalone: boolean;
	/** True while the browser's install dialog is open. */
	busy: boolean;
	/** How the last attempt ended, to say so. */
	outcome: Exclude<InstallResult, "steps"> | null;
}

/**
 * Watches for the browser's install events and installs Paste Deck from our own button.
 * Call install() straight from a click: browsers need the click to still be "fresh".
 */
export function createInstaller(win: InstallerWindow) {
	let saved: InstallPromptEvent | null = null;
	const standaloneQuery = win.matchMedia("(display-mode: standalone)");
	const state: InstallerState = reactive({ method: "none" as InstallMethod, standalone: false, busy: false, outcome: null });

	function refresh() {
		state.standalone = standaloneQuery.matches || win.navigator.standalone === true;
		state.method = installMethod({
			userAgent: win.navigator.userAgent,
			maxTouchPoints: win.navigator.maxTouchPoints,
			standalone: state.standalone,
			hasInstallApi: typeof win.navigator.install === "function",
			hasPrompt: saved !== null,
		});
	}

	win.addEventListener("beforeinstallprompt", (e) => {
		// Keep Chrome's own mini bar away: we ask at a better moment, from our own button.
		e.preventDefault();
		saved = e as InstallPromptEvent;
		refresh();
	});
	win.addEventListener("appinstalled", () => {
		saved = null;
		state.outcome = "installed";
		markInstalled(win.localStorage);
		refresh();
	});
	standaloneQuery.addEventListener("change", refresh);
	refresh();

	async function install(): Promise<InstallResult> {
		const method = state.method;
		if (method === "ios" || method === "mac") return "steps";
		if (method === "none") return "failed";
		state.busy = true;
		let result: Exclude<InstallResult, "steps">;
		try {
			if (method === "api" && win.navigator.install) {
				// Called before any await, so the click still counts.
				await win.navigator.install();
				result = "installed";
			} else {
				const event = saved;
				saved = null;
				if (!event) throw new Error("no prompt");
				await event.prompt();
				result = (await event.userChoice).outcome === "accepted" ? "installed" : "dismissed";
			}
		} catch (error) {
			result = error instanceof DOMException && error.name === "AbortError" ? "dismissed" : "failed";
		}
		state.busy = false;
		state.outcome = result;
		if (result === "installed") markInstalled(win.localStorage);
		refresh();
		return result;
	}

	return { state, install };
}

export type Installer = ReturnType<typeof createInstaller>;

let shared: Installer | null = null;

/** The app's one installer. Created at start-up (main.js), so the browser's early event isn't missed. */
export function appInstaller(): Installer {
	// Old browsers and test DOMs have no matchMedia: then nothing is installed.
	const matchMedia: InstallerWindow["matchMedia"] =
		typeof window.matchMedia === "function" ? (q) => window.matchMedia(q) : () => ({ matches: false, addEventListener: () => {} });
	shared ??= createInstaller({
		addEventListener: (type, listener) => window.addEventListener(type, listener),
		navigator: window.navigator as InstallerWindow["navigator"],
		matchMedia,
		localStorage: window.localStorage,
	});
	return shared;
}
