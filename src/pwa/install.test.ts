import { describe, expect, it } from "vitest";
import { dismissNudge, installMethod, markInstalled, readNudge, shouldNudge, type InstallEnv } from "./install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const MAC_SAFARI = IPAD_AS_MAC;
const MAC_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0";

const env = (over: Partial<InstallEnv>): InstallEnv => ({
	userAgent: MAC_CHROME,
	maxTouchPoints: 0,
	standalone: false,
	hasInstallApi: false,
	hasPrompt: false,
	...over,
});

describe("installMethod", () => {
	it("offers nothing inside the installed app", () => {
		expect(installMethod(env({ standalone: true, hasInstallApi: true, hasPrompt: true }))).toBe("none");
	});

	it("prefers the browser's install API, then its install prompt", () => {
		expect(installMethod(env({ hasInstallApi: true, hasPrompt: true }))).toBe("api");
		expect(installMethod(env({ hasPrompt: true }))).toBe("prompt");
	});

	it("shows Add to Home Screen steps on iPhone and iPad (which says it is a Mac)", () => {
		expect(installMethod(env({ userAgent: IPHONE, maxTouchPoints: 5 }))).toBe("ios");
		expect(installMethod(env({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 }))).toBe("ios");
	});

	it("shows Add to Dock steps in Safari on a Mac", () => {
		expect(installMethod(env({ userAgent: MAC_SAFARI }))).toBe("mac");
	});

	it("offers nothing where the browser can't install (Firefox, or Chrome before it is ready)", () => {
		expect(installMethod(env({ userAgent: FIREFOX }))).toBe("none");
		expect(installMethod(env({ userAgent: MAC_CHROME }))).toBe("none");
	});
});

function memory(): Pick<Storage, "getItem" | "setItem"> {
	const data = new Map<string, string>();
	return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("the install nudge", () => {
	const DAY = 24 * 60 * 60 * 1000;

	it("is shown until dismissed, then rests 30 days, then stops after a second dismissal", () => {
		const storage = memory();
		const now = 1_000 * DAY;
		expect(shouldNudge(readNudge(storage), now)).toBe(true);
		dismissNudge(storage, now);
		expect(shouldNudge(readNudge(storage), now + 29 * DAY)).toBe(false);
		expect(shouldNudge(readNudge(storage), now + 31 * DAY)).toBe(true);
		dismissNudge(storage, now + 31 * DAY);
		expect(shouldNudge(readNudge(storage), now + 400 * DAY)).toBe(false);
	});

	it("is never shown again once installed", () => {
		const storage = memory();
		markInstalled(storage);
		expect(shouldNudge(readNudge(storage), Date.now())).toBe(false);
	});

	it("treats unreadable or missing storage as a first visit", () => {
		const broken = { getItem: () => "{nope", setItem: () => {} };
		expect(readNudge(broken)).toEqual({ dismissals: 0, lastDismissed: 0, installed: false });
		const throwing = { getItem: () => { throw new Error("private"); }, setItem: () => { throw new Error("private"); } };
		expect(readNudge(throwing).dismissals).toBe(0);
		expect(() => dismissNudge(throwing, 1)).not.toThrow();
	});
});
