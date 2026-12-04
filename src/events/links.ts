import { isEventId, isSecret } from "../../shared/eventIds";
import { normalizePhrase, phraseId } from "../../shared/phrase";
import { namedEvent } from "./nameKey";

/**
 * What an event link carries. hostToken is only in the host's link. name is
 * there for named events (normalized, like "gdg-ke-2027-speaker1").
 */
export interface EventLink {
	eventId: string;
	key: string;
	hostToken?: string;
	name?: string;
}

/**
 * The link to an event. Everything is in the #fragment, which browsers never
 * send to the server, so the key and host token stay on the devices.
 *
 * - Random event: `#event=<id>.<key>` (attendees), `#event=<id>.<key>.<hostToken>` (host).
 * - Named event, attendees: `#e=<name>`. The id and key come from the name (nameKey.ts).
 * - Named event, host: `#event=<id>.<key>.<hostToken>&n=<name>`. Hosting works from the
 *   id, key and token alone; the name rides along only so the host's screens can show
 *   it and hand out the `#e=` link. A name that isn't the event's is dropped on reading.
 */
export function eventLink(origin: string, { eventId, key, hostToken, name }: EventLink): string {
	if (name && !hostToken) return `${origin}/#e=${encodeURIComponent(name)}`;
	const parts = [eventId, key, ...(hostToken ? [hostToken] : [])].join(".");
	return `${origin}/#event=${parts}${name ? `&n=${encodeURIComponent(name)}` : ""}`;
}

/**
 * How the server's paths name the event: its id, or "n/<id>" for a named
 * event, whose id the browser chose (worker/http.ts keeps those apart).
 */
export function eventRoute({ eventId, name }: EventLink): string {
	return name ? `n/${eventId}` : eventId;
}

/** The link to give attendees: no host token, and just the name for a named event. */
export function attendeeLink(origin: string, { eventId, key, name }: EventLink): string {
	return eventLink(origin, { eventId, key, ...(name ? { name } : {}) });
}

/** A normalized name from its percent-encoded form in a link, or null. */
function decodeName(text: string): string | null {
	try {
		return normalizePhrase(decodeURIComponent(text));
	} catch {
		return null;
	}
}

/**
 * The event from an `#event=` link's #fragment, or null if it isn't one. It
 * doesn't check that a host link's name belongs to the event (resolveEventLink does).
 * Name links (`#e=`) need the key worked out, so only resolveEventLink reads them.
 */
export function eventFromHash(hash: string): EventLink | null {
	const match = /^#?event=([^&]+)(?:&n=([^&]+))?$/.exec(hash);
	if (!match?.[1]) return null;
	const [eventId, key, hostToken, ...rest] = match[1].split(".");
	if (rest.length || !eventId || !key || !isEventId(eventId) || !isSecret(key)) return null;
	const name = match[2] ? decodeName(match[2]) : null;
	const named = name ? { name } : {};
	if (hostToken === undefined) return { eventId, key, ...named };
	return isSecret(hostToken) ? { eventId, key, hostToken, ...named } : null;
}

/**
 * Whether the #fragment is an event link (`#e=` or `#event=`), even a broken
 * one, so it is never read as a room's name (a room named "e=…" would lose
 * to the event link; nobody types that).
 */
export function isEventHash(hash: string): boolean {
	return /^#?(e|event)=/.test(hash);
}

/** The event from any event link: `#e=<name>` (worked out from the name) or `#event=…`. */
export async function resolveEventLink(hash: string): Promise<EventLink | null> {
	const byName = /^#?e=(.+)$/.exec(hash);
	if (byName?.[1]) {
		const name = decodeName(byName[1]);
		return name ? { ...(await namedEvent(name)), name } : null;
	}
	const link = eventFromHash(hash);
	if (!link?.name) return link;
	if ((await phraseId("event", link.name)) === link.eventId) return link;
	const { eventId, key, hostToken } = link;
	return hostToken ? { eventId, key, hostToken } : { eventId, key };
}

/** The event's WebSocket URL on the page's own host. */
export function eventSocketUrl(location: { protocol: string; host: string }, eventId: string): string {
	const protocol = location.protocol === "https:" ? "wss:" : "ws:";
	return `${protocol}//${location.host}/ws/event/${eventId}`;
}
