import { phraseFromLink, phraseId } from "../../shared/phrase";

/**
 * The room's name from a link like https://…/#gdg-ke-2027-speaker1 (or an old
 * four-word one), normalized, or null. The name lives in the #fragment, which
 * browsers never send to the server, so it doesn't end up in request logs.
 */
export function roomFromHash(hash: string): string | null {
	return phraseFromLink(hash);
}

/**
 * The room's WebSocket URL on the page's own host. The path carries the
 * name's hash (`phraseId`), so the server never sees the name. In
 * development, Vite forwards /ws to the Worker (see vite.config.js).
 */
export async function roomSocketUrl(location: { protocol: string; host: string }, name: string): Promise<string> {
	const protocol = location.protocol === "https:" ? "wss:" : "ws:";
	return `${protocol}//${location.host}/ws/${await phraseId("room", name)}`;
}
