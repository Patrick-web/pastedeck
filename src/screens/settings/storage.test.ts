import { describe, expect, it } from "vitest";
import { DEVICE_NAME_MAX, forgetEverything, readDeviceName, saveDeviceName } from "./storage";

/** A Storage with only what these functions use. */
function memory(entries: Record<string, string> = {}): Storage {
	const map = new Map(Object.entries(entries));
	return {
		get length() {
			return map.size;
		},
		key: (i: number) => [...map.keys()][i] ?? null,
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
		removeItem: (k: string) => void map.delete(k),
		clear: () => map.clear(),
	};
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";

describe("device name", () => {
	it("is the guessed name until one is saved", () => {
		const storage = memory();
		expect(readDeviceName(IPHONE, storage)).toBe("iPhone");

		saveDeviceName("  Kitchen iPad ", storage);
		expect(readDeviceName(IPHONE, storage)).toBe("Kitchen iPad");
	});

	it("goes back to the guess when saved empty", () => {
		const storage = memory({ "pd-device-name": "Old" });
		saveDeviceName("   ", storage);
		expect(readDeviceName(IPHONE, storage)).toBe("iPhone");
		expect(storage.getItem("pd-device-name")).toBeNull();
	});

	it("keeps at most the maximum length, also from storage", () => {
		const storage = memory({ "pd-device-name": "x".repeat(80) });
		expect(readDeviceName(IPHONE, storage)).toHaveLength(DEVICE_NAME_MAX);
		saveDeviceName("y".repeat(80), storage);
		expect(storage.getItem("pd-device-name")).toHaveLength(DEVICE_NAME_MAX);
	});

	it("falls back to the guess when storage throws", () => {
		const broken = { getItem: () => { throw new Error("private mode"); } };
		expect(readDeviceName(IPHONE, broken)).toBe("iPhone");
	});
});

describe("forgetEverything", () => {
	it("clears the theme, last room, device name and saved host links, and nothing else", () => {
		const storage = memory({
			"pd-theme": "{}",
			"pd-last-room": "maple-river-tiger-cloud",
			"pd-device-name": "Mine",
			"pd-near-auto": "1",
			"pd-event-saved:abc": "1",
			"pd-event-saved:def": "1",
			"other-app": "keep",
		});

		forgetEverything(storage);

		expect(Object.keys(Object.fromEntries([...Array(storage.length)].map((_, i) => [storage.key(i), 1])))).toEqual(["other-app"]);
	});
});
