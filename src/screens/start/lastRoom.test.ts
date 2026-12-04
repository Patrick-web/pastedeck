import { describe, expect, it } from "vitest";
import { forgetLastRoom, readLastRoom, saveLastRoom } from "./lastRoom";

function memory() {
	const map = new Map<string, string>();
	return {
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v),
		removeItem: (k: string) => void map.delete(k),
	};
}

describe("last room", () => {
	it("remembers the last room joined", () => {
		const s = memory();
		expect(readLastRoom(s)).toBeNull();
		saveLastRoom("maple-river-tiger-cloud", s);
		expect(readLastRoom(s)).toBe("maple-river-tiger-cloud");
		forgetLastRoom(s);
		expect(readLastRoom(s)).toBeNull();
	});

	it("remembers a chosen name", () => {
		const s = memory();
		saveLastRoom("gdg-ke-2027-café", s);
		expect(readLastRoom(s)).toBe("gdg-ke-2027-café");
	});

	it("ignores a saved value that isn't a room name", () => {
		const s = memory();
		s.setItem("pd-last-room", "a/b");
		expect(readLastRoom(s)).toBeNull();
		s.setItem("pd-last-room", "a-b-c-d-e-f-g");
		expect(readLastRoom(s)).toBeNull();
	});
});
