import { describe, expect, it } from "vitest";
import { limitFileName, middleOfName } from "./fileName";

describe("limitFileName", () => {
	it("leaves a name within the limit alone", () => {
		expect(limitFileName("report.pdf", 255)).toBe("report.pdf");
	});

	it("shortens a long name but keeps its extension", () => {
		const long = `${"Board pack ".repeat(30)}final.pdf`;
		const out = limitFileName(long, 255);
		expect(out.length).toBe(255);
		expect(out.endsWith(".pdf")).toBe(true);
	});

	it("cuts a long name without an extension at the limit", () => {
		expect(limitFileName("a".repeat(300), 255)).toBe("a".repeat(255));
	});

	it("never splits an emoji in two", () => {
		const out = limitFileName(`${"😀".repeat(200)}.png`, 255);
		expect(out.endsWith(".png")).toBe(true);
		expect(out).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
	});
});

describe("middleOfName", () => {
	it("keeps short names whole", () => {
		expect(middleOfName("notes.pdf", 34)).toBe("notes.pdf");
	});

	it("keeps the start and the end, where names differ", () => {
		const out = middleOfName("Q3-2027 Northwind board pack FINAL v12 reviewed.pdf", 34);
		expect(out.length).toBe(34);
		expect(out).toContain("…");
		expect(out.startsWith("Q3-2027")).toBe(true);
		expect(out.endsWith("viewed.pdf")).toBe(true);
	});
});
