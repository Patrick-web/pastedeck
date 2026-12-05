import { describe, expect, it } from "vitest";
import { linkFromScan } from "./scanLink";

const HERE = "http://localhost:5173";
const ID = "A".repeat(22);
const KEY = "B".repeat(43);

describe("linkFromScan", () => {
	it("takes the #fragment of a room link on Paste Deck's own sites", () => {
		expect(linkFromScan("https://pastedeck.pages.dev/#maple-river-tiger-cloud", HERE)).toBe("#maple-river-tiger-cloud");
		expect(linkFromScan("https://pastedeck.justpatrick.workers.dev/#gdg-ke-2027", HERE)).toBe("#gdg-ke-2027");
		expect(linkFromScan(`${HERE}/#maple-river`, HERE)).toBe("#maple-river");
		// A branch preview of the site
		expect(linkFromScan("https://59517ddc.pastedeck.pages.dev/#maple-river", HERE)).toBe("#maple-river");
	});

	it("normalizes a room name, so the link opens the room it names", () => {
		expect(linkFromScan("https://pastedeck.pages.dev/#Maple-River", HERE)).toBe("#maple-river");
	});

	it("takes event and Nearby links", () => {
		expect(linkFromScan("https://pastedeck.pages.dev/#e=gdg-ke-2027", HERE)).toBe("#e=gdg-ke-2027");
		expect(linkFromScan(`https://pastedeck.pages.dev/#event=${ID}.${KEY}`, HERE)).toBe(`#event=${ID}.${KEY}`);
		expect(linkFromScan("https://pastedeck.pages.dev/#nearby", HERE)).toBe("#nearby");
	});

	it("refuses other sites, even with a room-like fragment", () => {
		expect(linkFromScan("https://example.com/#maple-river", HERE)).toBeNull();
		expect(linkFromScan("https://pastedeck.pages.dev.example.com/#maple-river", HERE)).toBeNull();
		expect(linkFromScan("https://evilpastedeck.pages.dev/#maple-river", HERE)).toBeNull();
		expect(linkFromScan("http://pastedeck.pages.dev/#maple-river", HERE)).toBeNull();
		expect(linkFromScan("javascript:alert(1)//#maple-river", HERE)).toBeNull();
	});

	it("refuses anything that isn't a link to a room, event or Nearby", () => {
		expect(linkFromScan("maple river tiger cloud", HERE)).toBeNull();
		expect(linkFromScan("WIFI:S:Home;T:WPA;P:secret;;", HERE)).toBeNull();
		expect(linkFromScan("https://pastedeck.pages.dev/", HERE)).toBeNull();
		expect(linkFromScan("https://pastedeck.pages.dev/#", HERE)).toBeNull();
		expect(linkFromScan("https://pastedeck.pages.dev/#event=broken", HERE)).toBeNull();
		expect(linkFromScan("https://pastedeck.pages.dev/#e=", HERE)).toBeNull();
		expect(linkFromScan("", HERE)).toBeNull();
	});
});
