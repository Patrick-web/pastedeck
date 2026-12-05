import { describe, expect, it } from "vitest";
import { readLaunch, withoutLaunch } from "./launch";

describe("readLaunch", () => {
	it("reads the home-screen shortcuts", () => {
		expect(readLaunch("?do=new-room")).toEqual({ start: "room", share: null });
		expect(readLaunch("?do=host-event")).toEqual({ start: "event", share: null });
		expect(readLaunch("?do=nearby")).toEqual({ start: "nearby", share: null });
		expect(readLaunch("?do=other")).toEqual({ start: null, share: null });
	});

	it("reads a share handed over by the service worker", () => {
		expect(readLaunch("?share=0b6c3f9e-1d2a-4c5b-9e8f-7a6b5c4d3e2f").share).toBe("0b6c3f9e-1d2a-4c5b-9e8f-7a6b5c4d3e2f");
		expect(readLaunch("?share=failed").share).toBe("failed");
		expect(readLaunch("?share=../../x").share).toBeNull();
		expect(readLaunch("").share).toBeNull();
	});

	it("drops only its own parts from the address", () => {
		expect(withoutLaunch("/", "?do=new-room&x=1", "#maple-river")).toBe("/?x=1#maple-river");
		expect(withoutLaunch("/", "?share=failed", "")).toBe("/");
	});
});
