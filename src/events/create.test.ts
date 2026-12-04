import { describe, expect, it, vi } from "vitest";
import { hashToken, isSecret, newEventId } from "../../shared/eventIds";
import { createEvent } from "./create";
import { namedEvent } from "./nameKey";
import { importEventKey, keyMatches } from "./crypto";

describe("createEvent", () => {
	it("keeps the key and host token in the browser and sends only the token's hash", async () => {
		const eventId = newEventId();
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ eventId }, { status: 201 }));

		const created = await createEvent(fetch);
		const link = typeof created === "object" ? created : null;

		expect(link?.eventId).toBe(eventId);
		expect(isSecret(link?.key ?? "")).toBe(true);
		expect(isSecret(link?.hostToken ?? "")).toBe(true);
		const [url, init] = fetch.mock.calls[0] ?? [];
		expect(url).toBe("/api/events");
		const body = JSON.parse(String(init?.body)) as { keyCheck: string };
		expect(body).toEqual({ hostHash: await hashToken(link?.hostToken ?? ""), keyCheck: expect.any(String) });
		expect(String(init?.body)).not.toContain(link?.key);
		// Attendees can tell straight away whether their link's key is the event's.
		expect(await keyMatches(await importEventKey(link?.key ?? ""), body.keyCheck)).toBe(true);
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

	it("creates a named event under its name's id, with the key from the name, and a random host token", async () => {
		const name = "gdg-ke-2027-speaker1";
		const named = await namedEvent(name);
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ eventId: named.eventId }, { status: 201 }));

		const link = await createEvent(fetch, undefined, name);

		expect(link).toEqual({ ...named, hostToken: expect.any(String), name });
		expect(typeof link === "object" && isSecret(link?.hostToken ?? "")).toBe(true);
		const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
		expect(body).toEqual({ hostHash: expect.any(String), eventId: named.eventId, keyCheck: expect.any(String) });
		expect(JSON.stringify(body)).not.toContain(named.key);
		expect(JSON.stringify(body)).not.toContain("speaker1");
	});

	it("normalizes the name first, and refuses one that isn't a name", async () => {
		const named = await namedEvent("gdg-ke");
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ eventId: named.eventId }, { status: 201 }));

		expect(await createEvent(fetch, undefined, "GDG KE")).toMatchObject({ ...named, name: "gdg-ke" });
		expect(await createEvent(fetch, undefined, "a/b")).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("says so when a live event already has the name", async () => {
		expect(await createEvent(async () => new Response("Name in use", { status: 409 }), undefined, "gdg-ke")).toBe("name-in-use");
	});

	it("is null when the server answers with another event's id", async () => {
		expect(await createEvent(async () => Response.json({ eventId: newEventId() }, { status: 201 }), undefined, "gdg-ke")).toBeNull();
	});
});
