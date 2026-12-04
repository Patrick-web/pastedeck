import { describe, expect, it, vi } from "vitest";
import { hashToken, isSecret, newEventId } from "../../shared/eventIds";
import { createEvent } from "./create";

describe("createEvent", () => {
	it("keeps the key and host token in the browser and sends only the token's hash", async () => {
		const eventId = newEventId();
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ eventId }, { status: 201 }));

		const link = await createEvent(fetch);

		expect(link?.eventId).toBe(eventId);
		expect(isSecret(link?.key ?? "")).toBe(true);
		expect(isSecret(link?.hostToken ?? "")).toBe(true);
		const [url, init] = fetch.mock.calls[0] ?? [];
		expect(url).toBe("/api/events");
		expect(JSON.parse(String(init?.body))).toEqual({ hostHash: await hashToken(link?.hostToken ?? "") });
		expect(String(init?.body)).not.toContain(link?.key);
	});

	it("sends the bot check's token when there is one", async () => {
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ eventId: newEventId() }, { status: 201 }));

		await createEvent(fetch, "turnstile-token");

		expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toMatchObject({ turnstileToken: "turnstile-token" });
	});

	it("is null when the server refuses or answers nonsense", async () => {
		expect(await createEvent(async () => new Response("no", { status: 429 }))).toBeNull();
		expect(await createEvent(async () => Response.json({ eventId: "../etc" }, { status: 201 }))).toBeNull();
		expect(await createEvent(async () => Promise.reject(new Error("offline")))).toBeNull();
	});
});
