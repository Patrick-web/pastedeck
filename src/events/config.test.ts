import { describe, expect, it } from "vitest";
import { loadPublicConfig } from "./config";

describe("loadPublicConfig", () => {
	it("reads the report address and Turnstile site key", async () => {
		const config = await loadPublicConfig(async () =>
			Response.json({ reportEmail: "reports@pastedeck.example", turnstileSiteKey: "0x4AAA" }),
		);
		expect(config).toEqual({ reportEmail: "reports@pastedeck.example", turnstileSiteKey: "0x4AAA" });
	});

	it("keeps only plausible values, and nulls when the server can't say", async () => {
		expect(await loadPublicConfig(async () => Response.json({ reportEmail: "not an email", turnstileSiteKey: 5 }))).toEqual({
			reportEmail: null,
			turnstileSiteKey: null,
		});
		expect(await loadPublicConfig(async () => Promise.reject(new Error("offline")))).toEqual({ reportEmail: null, turnstileSiteKey: null });
	});
});
