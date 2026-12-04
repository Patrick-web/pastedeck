import { hashToken, isEventId, newSecret } from "../../shared/eventIds";
import type { EventLink } from "./links";
import { namedEvent } from "./nameKey";
import { importEventKey, makeKeyCheck } from "./crypto";
import { normalizePhrase } from "../../shared/phrase";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Create an event. The browser makes the encryption key and the host token;
 * the server only ever sees the token's hash. A named event (`name`) gets its id and key from the name instead (nameKey.ts), so its
 * link can be just the name; the host token is still random. Returns the
 * host's link details, "name-in-use" if a live event has that name, or null
 * if the server refused.
 */
export async function createEvent(
	fetcher: Fetch = (url, init) => fetch(url, init),
	turnstileToken?: string,
	name?: string,
): Promise<EventLink | "name-in-use" | null> {
	const hostToken = newSecret();
	const normalized = name === undefined ? undefined : normalizePhrase(name);
	if (normalized === null) return null;
	try {
		const named = normalized ? await namedEvent(normalized) : null;
		const key = named?.key ?? newSecret();
		const response = await fetcher("/api/events", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				hostHash: await hashToken(hostToken),
				keyCheck: await makeKeyCheck(await importEventKey(key)),
				...(named ? { eventId: named.eventId } : {}),
				...(turnstileToken ? { turnstileToken } : {}),
			}),
		});
		if (named && response.status === 409) return "name-in-use";
		if (response.status !== 201) return null;
		const body: unknown = await response.json();
		const eventId = typeof body === "object" && body !== null ? (body as Record<string, unknown>).eventId : null;
		if (typeof eventId !== "string" || !isEventId(eventId)) return null;
		if (!named || !normalized) return { eventId, key, hostToken };
		return eventId === named.eventId ? { eventId, key, hostToken, name: normalized } : null;
	} catch {
		return null;
	}
}
