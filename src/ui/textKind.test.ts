import { describe, expect, it } from "vitest";
import { looksLikeCode, textLook } from "./textKind";

describe("textLook", () => {
	it("spots one-time codes", () => {
		expect(textLook("482 913")).toBe("otp");
		expect(textLook("12345678")).toBe("otp");
	});

	it("spots links", () => {
		expect(textLook("example.com/page")).toBe("link");
		expect(textLook(" https://example.com ")).toBe("link");
	});

	it("never calls a non-http scheme a link", () => {
		expect(textLook("javascript:alert(1)")).toBe("text");
	});

	it("spots formatted text", () => {
		expect(textLook("# Notes\n- **one**\n- two")).toBe("markdown");
	});

	it("leaves plain sentences as text", () => {
		expect(textLook("See you at 5, bring the keys.")).toBe("text");
	});
});

describe("looksLikeCode", () => {
	it("spots code", () => {
		expect(looksLikeCode("const a = () => {\n  return f(x);\n}")).toBe(true);
		expect(looksLikeCode("--- a/x\n+++ b/x\n@@ -1 +1 @@")).toBe(true);
	});

	it("leaves prose alone", () => {
		expect(looksLikeCode("Lunch at noon (maybe).")).toBe(false);
	});
});
