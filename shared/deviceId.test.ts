import { describe, expect, it } from "vitest";
import { deviceIdFor, isDeviceKey, newDeviceKey } from "./deviceId";

describe("device identity", () => {
	it("makes a new random secret key each time", () => {
		const a = newDeviceKey();
		expect(isDeviceKey(a)).toBe(true);
		expect(newDeviceKey()).not.toBe(a);
	});

	it("gives the same id for the same key, and a different one for another key", async () => {
		const key = newDeviceKey();
		expect(await deviceIdFor(key)).toBe(await deviceIdFor(key));
		expect(await deviceIdFor(newDeviceKey())).not.toBe(await deviceIdFor(key));
	});

	it("never reveals the key in the id", async () => {
		const key = newDeviceKey();
		const id = await deviceIdFor(key);
		expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
		expect(key).not.toContain(id);
	});

	it("accepts only well-formed keys", () => {
		expect(isDeviceKey("short")).toBe(false);
		expect(isDeviceKey("a".repeat(43))).toBe(true);
		expect(isDeviceKey(`${"a".repeat(42)}!`)).toBe(false);
		expect(isDeviceKey(5)).toBe(false);
	});
});
