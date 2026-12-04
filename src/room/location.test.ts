import { describe, expect, it } from "vitest";
import { roomFromHash, roomSocketUrl } from "./location";

describe("roomFromHash", () => {
	it("reads a room code from the link's #fragment", () => {
		expect(roomFromHash("#abandon-ability-able-about")).toBe("abandon-ability-able-about");
		expect(roomFromHash("#Abandon%20Ability%20Able%20About")).toBe("abandon-ability-able-about");
	});

	it("ignores anything that isn't a room code", () => {
		expect(roomFromHash("")).toBeNull();
		expect(roomFromHash("#")).toBeNull();
		expect(roomFromHash("#hello")).toBeNull();
		expect(roomFromHash("#%E0%A4%A")).toBeNull();
	});
});

describe("roomSocketUrl", () => {
	it("uses the page's own host, with wss on https", () => {
		expect(roomSocketUrl({ protocol: "https:", host: "pastedeck.example" }, "abandon-ability-able-about")).toBe(
			"wss://pastedeck.example/ws/abandon-ability-able-about",
		);
		expect(roomSocketUrl({ protocol: "http:", host: "localhost:5173" }, "abandon-ability-able-about")).toBe(
			"ws://localhost:5173/ws/abandon-ability-able-about",
		);
	});
});
