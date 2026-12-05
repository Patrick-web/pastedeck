import { describe, expect, it } from "vitest";
import { CODE_ROLES, codeVariables } from "./codeColors";
import { themeFor } from "./theme";

// Contrast and how far apart the roles are: colorPairs.test.ts, for every theme and setting.
describe("code colours", () => {
	it("gives each role a --pd-code-<role> variable", () => {
		const vars = codeVariables(themeFor("mono", "dark").code);
		expect(Object.keys(vars)).toEqual(CODE_ROLES.map((r) => `--pd-code-${r}`));
	});

	it("follows the Signature hue", () => {
		expect(themeFor("hue", "dark", 30).code.keyword).not.toBe(themeFor("hue", "dark", 200).code.keyword);
	});
});
