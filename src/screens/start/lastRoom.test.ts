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

	it("ignores a saved value that isn't a room code", () => {
		const s = memory();
		s.setItem("pd-last-room", "<script>");
		expect(readLastRoom(s)).toBeNull();
	});
});
