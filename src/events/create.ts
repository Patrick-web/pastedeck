import { hashToken, isEventId, newSecret } from "../../shared/eventIds";
import type { EventLink } from "./links";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Create an event. The browser makes the encryption key and the host token;
 * the server only ever sees the token's hash. Returns the host's link
 * details, or null if the server refused.
 */
export async function createEvent(
	fetcher: Fetch = (url, init) => fetch(url, init),
	turnstileToken?: string,
): Promise<EventLink | null> {
	const key = newSecret();
	const hostToken = newSecret();
	try {
		const response = await fetcher("/api/events", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ hostHash: await hashToken(hostToken), ...(turnstileToken ? { turnstileToken } : {}) }),
		});
		if (response.status !== 201) return null;
		const body: unknown = await response.json();
		const eventId = typeof body === "object" && body !== null ? (body as Record<string, unknown>).eventId : null;
		return typeof eventId === "string" && isEventId(eventId) ? { eventId, key, hostToken } : null;
	} catch {
		return null;
	}
}
