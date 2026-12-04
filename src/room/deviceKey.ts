import { isDeviceKey, newDeviceKey } from "../../shared/deviceId";

/** This device's secret key, which the room turns into its id (shared/deviceId.ts). */
export interface DeviceIdentity {
	key(): string;
	/** Start over as a new device: another tab is using this key. */
	renew(): void;
}

type KeyStorage = Pick<Storage, "getItem" | "setItem">;

const STORAGE_KEY = "pastedeck-device";

/**
 * A key kept in session storage: one per browser tab, kept across reloads
 * and reconnects. (A duplicated tab copies it; the room then replaces the
 * older tab's connection, and that tab renews its key.) Falls back to memory
 * if storage is blocked.
 */
export function storedDevice(storage: KeyStorage | null = defaultStorage()): DeviceIdentity {
	let key = read(storage) ?? newDeviceKey();
	write(storage, key);
	return {
		key: () => key,
		renew() {
			key = newDeviceKey();
			write(storage, key);
		},
	};
}

function read(storage: KeyStorage | null): string | null {
	try {
		const value = storage?.getItem(STORAGE_KEY);
		return isDeviceKey(value) ? value : null;
	} catch {
		return null;
	}
}

function write(storage: KeyStorage | null, key: string) {
	try {
		storage?.setItem(STORAGE_KEY, key);
	} catch {
		// Blocked storage: the key lives as long as the page.
	}
}

function defaultStorage(): KeyStorage | null {
	try {
		return globalThis.sessionStorage ?? null;
	} catch {
		return null;
	}
}
