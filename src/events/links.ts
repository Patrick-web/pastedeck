import { isEventId, isSecret } from "../../shared/eventIds";

/** What an event link carries. hostToken is only in the host's link. */
export interface EventLink {
	eventId: string;
	key: string;
	hostToken?: string;
}

/**
 * The link to an event. Everything is in the #fragment, which browsers never
 * send to the server, so the key and host token stay on the devices.
 */
export function eventLink(origin: string, { eventId, key, hostToken }: EventLink): string {
	return `${origin}/#event=${[eventId, key, ...(hostToken ? [hostToken] : [])].join(".")}`;
}

/** The event from a link's #fragment, or null if it isn't an event link. */
export function eventFromHash(hash: string): EventLink | null {
	const match = /^#?event=(.+)$/.exec(hash);
	if (!match?.[1]) return null;
	const [eventId, key, hostToken, ...rest] = match[1].split(".");
	if (rest.length || !eventId || !key || !isEventId(eventId) || !isSecret(key)) return null;
	if (hostToken === undefined) return { eventId, key };
	return isSecret(hostToken) ? { eventId, key, hostToken } : null;
}

/** The event's WebSocket URL on the page's own host. */
export function eventSocketUrl(location: { protocol: string; host: string }, eventId: string): string {
	const protocol = location.protocol === "https:" ? "wss:" : "ws:";
	return `${protocol}//${location.host}/ws/event/${eventId}`;
}
