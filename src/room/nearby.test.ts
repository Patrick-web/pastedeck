import { describe, expect, it } from "vitest";
import { ANIMALS, ADJECTIVES, isNearbyHash, NEARBY_HASH, nearbyName, nearbySocketUrl, readAutoAllow, saveAutoAllow } from "./nearby";

function memory(): Pick<Storage, "getItem" | "setItem"> & { data: Record<string, string> } {
	const data: Record<string, string> = {};
	return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe("Nearby links", () => {
	it("is #nearby, in any case, and nothing else", () => {
		expect(NEARBY_HASH).toBe("#nearby");
		expect(isNearbyHash("#nearby")).toBe(true);
		expect(isNearbyHash("#Nearby")).toBe(true);
		for (const other of ["", "#", "#nearby-room", "#near", "#e=nearby", "#maple-river-tiger-cloud"]) expect(isNearbyHash(other), other).toBe(false);
	});

	it("connects to /ws/near on the page's own host", () => {
		expect(nearbySocketUrl({ protocol: "https:", host: "pastedeck.pages.dev" })).toBe("wss://pastedeck.pages.dev/ws/near");
		expect(nearbySocketUrl({ protocol: "http:", host: "localhost:5173" })).toBe("ws://localhost:5173/ws/near");
	});
});

describe("nearbyName", () => {
	it("is a random Adjective Animal, never the device's own name", () => {
		const name = nearbyName(memory(), () => 0);
		expect(name).toBe(`${ADJECTIVES[0]} ${ANIMALS[0]}`);
		const [adjective, animal] = nearbyName(memory()).split(" ");
		expect(ADJECTIVES).toContain(adjective);
		expect(ANIMALS).toContain(animal);
	});

	it("stays the same for this tab", () => {
		const storage = memory();
		const first = nearbyName(storage);
		expect(nearbyName(storage, () => 0.99)).toBe(first);
	});

	it("makes a new one if the kept one isn't a name it would make", () => {
		const storage = memory();
		storage.setItem("pd-near-name", "Patrick's iPhone");
		expect(nearbyName(storage, () => 0)).toBe(`${ADJECTIVES[0]} ${ANIMALS[0]}`);
	});

	it("still works without storage", () => {
		expect(nearbyName(null, () => 0)).toBe(`${ADJECTIVES[0]} ${ANIMALS[0]}`);
	});

	it("has enough names that two devices rarely match", () => {
		expect(ADJECTIVES.length * ANIMALS.length).toBeGreaterThanOrEqual(400);
		expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
		expect(new Set(ANIMALS).size).toBe(ANIMALS.length);
	});
});

describe("auto-allow", () => {
	it("is off until turned on, and is remembered", () => {
		const storage = { ...memory(), removeItem(k: string) { delete this.data[k]; } };
		expect(readAutoAllow(storage)).toBe(false);
		saveAutoAllow(true, storage);
		expect(readAutoAllow(storage)).toBe(true);
		saveAutoAllow(false, storage);
		expect(readAutoAllow(storage)).toBe(false);
		expect(storage.data).toEqual({});
	});

	it("is off when storage can't be read", () => {
		const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => {} };
		expect(readAutoAllow(broken)).toBe(false);
		expect(() => saveAutoAllow(true, broken)).not.toThrow();
	});
});
