import { normalizePhrase } from "../../../shared/phrase";

const KEY = "pd-last-room";

/** The last room this device joined (its normalized name), offered as "Rejoin" on the start screen. */
export function readLastRoom(storage: Pick<Storage, "getItem"> = localStorage): string | null {
	try {
		const code = storage.getItem(KEY);
		return code ? normalizePhrase(code) : null;
	} catch {
		return null;
	}
}

export function saveLastRoom(code: string, storage: Pick<Storage, "setItem"> = localStorage): void {
	try {
		storage.setItem(KEY, code);
	} catch {
		/* private mode: nothing to remember */
	}
}

export function forgetLastRoom(storage: Pick<Storage, "removeItem"> = localStorage): void {
	try {
		storage.removeItem(KEY);
	} catch {
		/* nothing saved */
	}
}
