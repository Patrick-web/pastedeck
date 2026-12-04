import { describe, expect, it } from "vitest";
import { isRoomCode, newRoomCode, normalizeRoomCode, ROOM_CODE_WORDS } from "./roomCode";

describe("newRoomCode", () => {
	it("makes a code of four lowercase words joined by dashes", () => {
		const code = newRoomCode();

		expect(code.split("-")).toHaveLength(ROOM_CODE_WORDS);
		expect(code).toMatch(/^[a-z]+(-[a-z]+){3}$/);
		expect(isRoomCode(code)).toBe(true);
	});

	it("doesn't repeat itself", () => {
		const codes = new Set(Array.from({ length: 2000 }, newRoomCode));

		expect(codes.size).toBe(2000);
	});
});

describe("normalizeRoomCode", () => {
	it("accepts what people actually type", () => {
		expect(normalizeRoomCode("  Abandon Ability-able   ABOUT ")).toBe("abandon-ability-able-about");
		expect(normalizeRoomCode("abandon_ability.able,about")).toBe("abandon-ability-able-about");
	});

	it("returns null when it isn't a valid code", () => {
		expect(normalizeRoomCode("abandon-ability-able")).toBeNull();
		expect(normalizeRoomCode("abandon-ability-able-about-above")).toBeNull();
		expect(normalizeRoomCode("abandon-ability-able-notaword")).toBeNull();
		expect(normalizeRoomCode("")).toBeNull();
	});
});

describe("isRoomCode", () => {
	it("only accepts the exact normalized form", () => {
		expect(isRoomCode("abandon-ability-able-about")).toBe(true);
		expect(isRoomCode("Abandon-ability-able-about")).toBe(false);
		expect(isRoomCode("abandon ability able about")).toBe(false);
		expect(isRoomCode("../../etc-passwd-x-y")).toBe(false);
	});
});
