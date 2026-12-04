/**
 * Which way this browser can install Paste Deck, and when to suggest it.
 *
 *   api     navigator.install() (Chrome and Edge desktop, 156+)
 *   prompt  the saved beforeinstallprompt event (Chrome, Edge, Samsung Internet, Android)
 *   ios     no event: show the steps (Share › Add to Home Screen), iPhone and iPad, any browser
 *   mac     no event: show the steps (File › Add to Dock), Safari on a Mac
 *   none    already installed, or this browser can't install (Firefox)
 *
 * The nudge in a room is shown after the first paste, at most twice: after "Not now" it
 * rests for 30 days, after a second "Not now" it stops. Settings always has the row.
 */
export type InstallMethod = "api" | "prompt" | "ios" | "mac" | "none";

export interface InstallEnv {
	userAgent: string;
	maxTouchPoints: number;
	/** Running as the installed app (display-mode: standalone, or navigator.standalone on iOS). */
	standalone: boolean;
	/** navigator.install exists. */
	hasInstallApi: boolean;
	/** A beforeinstallprompt event has been saved and not used yet. */
	hasPrompt: boolean;
}

export function installMethod(env: InstallEnv): InstallMethod {
	if (env.standalone) return "none";
	if (env.hasInstallApi) return "api";
	if (env.hasPrompt) return "prompt";
	const ua = env.userAgent;
	// iPadOS asks for the desktop site, so it says "Macintosh"; only touch tells it apart.
	if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && env.maxTouchPoints > 1)) return "ios";
	if (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari/.test(ua) && !/Chrome|Chromium|Edg\/|Firefox|OPR\//.test(ua)) return "mac";
	return "none";
}

export interface NudgeState {
	dismissals: number;
	lastDismissed: number;
	installed: boolean;
}

const KEY = "pd-install";
const DAY = 24 * 60 * 60 * 1000;
const REST = 30 * DAY;
const FRESH: NudgeState = { dismissals: 0, lastDismissed: 0, installed: false };

export function readNudge(storage: Pick<Storage, "getItem"> = localStorage): NudgeState {
	try {
		const raw: unknown = JSON.parse(storage.getItem(KEY) ?? "null");
		if (!raw || typeof raw !== "object") return { ...FRESH };
		const r = raw as Record<string, unknown>;
		return {
			dismissals: typeof r.dismissals === "number" ? r.dismissals : 0,
			lastDismissed: typeof r.lastDismissed === "number" ? r.lastDismissed : 0,
			installed: r.installed === true,
		};
	} catch {
		return { ...FRESH };
	}
}

function save(storage: Pick<Storage, "getItem" | "setItem">, change: (s: NudgeState) => NudgeState): void {
	try {
		storage.setItem(KEY, JSON.stringify(change(readNudge(storage))));
	} catch {
		/* private mode: the nudge comes back next time, which is fine */
	}
}

export function shouldNudge(state: NudgeState, now: number): boolean {
	if (state.installed || state.dismissals >= 2) return false;
	return state.dismissals === 0 || now - state.lastDismissed >= REST;
}

export function dismissNudge(storage: Pick<Storage, "getItem" | "setItem"> = localStorage, now = Date.now()): void {
	save(storage, (s) => ({ ...s, dismissals: s.dismissals + 1, lastDismissed: now }));
}

export function markInstalled(storage: Pick<Storage, "getItem" | "setItem"> = localStorage): void {
	save(storage, (s) => ({ ...s, installed: true }));
}
