import { guessDeviceName } from "../../room/device";

/** What this device remembers between visits, and how Settings forgets it. */

const NAME_KEY = "pd-device-name";
export const DEVICE_NAME_MAX = 40;

/** Keys Paste Deck keeps in localStorage. Host links saved per event share a prefix (EventHost's savedKey). */
const KEYS = ["pd-theme", "pd-paint", "pd-last-room", "pd-install", "pd-near-auto", NAME_KEY];
const PREFIXES = ["pd-event-saved:"];

/** The name shown to the others in a room: the one set in Settings, else a guess from the user agent. */
export function readDeviceName(userAgent: string, storage: Pick<Storage, "getItem"> = localStorage): string {
	try {
		const saved = storage.getItem(NAME_KEY)?.trim();
		if (saved) return saved.slice(0, DEVICE_NAME_MAX);
	} catch {
		/* private mode */
	}
	return guessDeviceName(userAgent);
}

/** Save a name; an empty one goes back to the guess. */
export function saveDeviceName(name: string, storage: Pick<Storage, "setItem" | "removeItem"> = localStorage): void {
	const v = name.trim().slice(0, DEVICE_NAME_MAX);
	try {
		if (v) storage.setItem(NAME_KEY, v);
		else storage.removeItem(NAME_KEY);
	} catch {
		/* private mode: the name lasts this visit only */
	}
}

/** Remove everything Paste Deck saved on this device. */
export function forgetEverything(storage: Storage = localStorage): void {
	try {
		const found: string[] = [];
		for (let i = 0; i < storage.length; i++) {
			const key = storage.key(i);
			if (key && (KEYS.includes(key) || PREFIXES.some((p) => key.startsWith(p)))) found.push(key);
		}
		for (const key of found) storage.removeItem(key);
	} catch {
		/* nothing saved */
	}
}
