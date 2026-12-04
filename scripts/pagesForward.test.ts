import { describe, expect, it, vi } from "vitest";
import { forward } from "./pagesForward";

describe("forward (pastedeck.pages.dev to the Worker)", () => {
	it("hands the request to the Worker unchanged, so its origin and rate-limit checks still apply", async () => {
		const reply = new Response("ok");
		const fetch = vi.fn(async () => reply);
		const request = new Request("https://pastedeck.pages.dev/ws/abc", { headers: { Origin: "https://pastedeck.pages.dev", "CF-Connecting-IP": "203.0.113.7" } });

		expect(await forward({ request, env: { PASTEDECK: { fetch } } })).toBe(reply);
		expect(fetch).toHaveBeenCalledWith(request);
	});

	it("says it isn't set up when the Worker binding is missing (preview builds)", async () => {
		const response = await forward({ request: new Request("https://x.pastedeck.pages.dev/api/config"), env: {} });
		expect(response.status).toBe(503);
	});
});
