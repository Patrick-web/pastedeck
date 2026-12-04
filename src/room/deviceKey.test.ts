import { describe, expect, it } from "vitest";
import { isDeviceKey } from "../../shared/deviceId";
import { storedDevice } from "./deviceKey";

function memoryStorage() {
	const items = new Map<string, string>();
	return {
		getItem: (k: string) => items.get(k) ?? null,
		setItem: (k: string, v: string) => void items.set(k, v),
	};
}

describe("this tab's device key", () => {
	it("makes a key the first time and keeps it, so a reload rejoins as the same device", () => {
		const storage = memoryStorage();
		const key = storedDevice(storage).key();

		expect(isDeviceKey(key)).toBe(true);
		expect(storedDevice(storage).key()).toBe(key);
	});

	it("replaces a stored key that isn't well formed", () => {
		const storage = memoryStorage();
		storage.setItem("pastedeck-device", "junk");

		expect(isDeviceKey(storedDevice(storage).key())).toBe(true);
	});

	it("makes a new key when renewed, and keeps that one", () => {
		const storage = memoryStorage();
		const device = storedDevice(storage);
		const before = device.key();

		device.renew();

		expect(device.key()).not.toBe(before);
		expect(storedDevice(storage).key()).toBe(device.key());
	});

	it("still works when storage can't be used", () => {
		const broken = {
			getItem: () => {
				throw new Error("blocked");
			},
			setItem: () => {
				throw new Error("blocked");
			},
		};
		const device = storedDevice(broken);
		expect(isDeviceKey(device.key())).toBe(true);
		expect(device.key()).toBe(device.key());
	});
});
