/**
 * What a scanned QR code may open: only a Paste Deck link (its own sites, https, or the page's
 * own origin) to a room, an event or Nearby. Only the link's #fragment is used, applied to the app
 * that is already open, so nothing scanned is ever opened as a page.
 */
import { normalizePhrase, phraseFromLink } from "../../shared/phrase";
import { eventFromHash } from "../events/links";
import { isNearbyHash, NEARBY_HASH } from "../room/nearby";

/** Paste Deck's address, its branch previews (`<id>.pastedeck.pages.dev`) and the old workers.dev one. */
const SITES = [/^(?:[a-z0-9-]+\.)?pastedeck\.pages\.dev$/, /^pastedeck\.justpatrick\.workers\.dev$/];

function decode(text: string): string | null {
	try {
		return decodeURIComponent(text);
	} catch {
		return null;
	}
}

/** The #fragment to open for a scanned code, or null if it isn't a Paste Deck link to something. */
export function linkFromScan(text: string, origin: string): string | null {
	let url: URL;
	try {
		url = new URL(text.trim());
	} catch {
		return null;
	}
	const ours = url.origin === origin || (url.protocol === "https:" && SITES.some((site) => site.test(url.hostname)));
	if (!ours) return null;
	const hash = url.hash;
	if (isNearbyHash(hash)) return NEARBY_HASH;
	const named = /^#e=(.+)$/.exec(hash);
	if (named?.[1]) {
		const name = normalizePhrase(decode(named[1]) ?? "");
		return name ? `#e=${encodeURIComponent(name)}` : null;
	}
	if (/^#event=/.test(hash)) return eventFromHash(hash) ? hash : null;
	if (/^#e=/.test(hash)) return null;
	const room = phraseFromLink(hash);
	return room ? `#${encodeURIComponent(room)}` : null;
}
