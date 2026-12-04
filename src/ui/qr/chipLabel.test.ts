import { describe, expect, it } from "vitest";
import { chipLabel } from "./chipLabel";

describe("chipLabel", () => {
	it("names a room link by its four words", () => {
		expect(chipLabel("https://pastedeck.example/#maple-river-tiger-cloud")).toBe("JOIN · 4 WORDS");
	});

	it("names an attendee link as a join code", () => {
		expect(chipLabel("https://pastedeck.example/#event=abc123.k3y")).toBe("SCAN TO JOIN");
	});

	it("marks a host link (with its host token) as private", () => {
		expect(chipLabel("https://pastedeck.example/#event=abc123.k3y.t0ken")).toBe("HOST LINK · PRIVATE");
	});

	it("falls back to scan to join for anything else", () => {
		expect(chipLabel("not a link")).toBe("SCAN TO JOIN");
	});
});
