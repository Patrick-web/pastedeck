import { describe, expect, it } from "vitest";
import { phraseId } from "../../shared/phrase";
import { roomFromHash, roomSocketUrl } from "./location";

describe("roomFromHash", () => {
	it("reads an old four-word room link", () => {
		expect(roomFromHash("#abandon-ability-able-about")).toBe("abandon-ability-able-about");
		expect(roomFromHash("#Abandon%20Ability%20Able%20About")).toBe("abandon-ability-able-about");
	});

	it("reads a chosen name, folding case and full-width letters", () => {
		expect(roomFromHash("#GDG-KE-2027-SPEAKER1")).toBe("gdg-ke-2027-speaker1");
		expect(roomFromHash("#%EF%BC%A7%EF%BC%A4%EF%BC%A7")).toBe("gdg");
		expect(roomFromHash("#caf%C3%A9")).toBe("café");
	});

	it("ignores anything that isn't a name", () => {
		expect(roomFromHash("")).toBeNull();
		expect(roomFromHash("#")).toBeNull();
		expect(roomFromHash("#a-b-c-d-e-f-g")).toBeNull();
		expect(roomFromHash("#%E0%A4%A")).toBeNull();
	});
});

describe("roomSocketUrl", () => {
	it("names the room by its hash, never by its name, on the page's own host", async () => {
		const id = await phraseId("room", "abandon-ability-able-about");
		expect(await roomSocketUrl({ protocol: "https:", host: "pastedeck.example" }, "abandon-ability-able-about")).toBe(
			`wss://pastedeck.example/ws/${id}`,
		);
		expect(await roomSocketUrl({ protocol: "http:", host: "localhost:5173" }, "abandon-ability-able-about")).toBe(
			`ws://localhost:5173/ws/${id}`,
		);
	});
});
