import { normalizeRoomCode } from "../../shared/roomCode";

/**
 * The room code from a link like https://…/#maple-river-tiger-cloud, or
 * null. The code lives in the #fragment, which browsers never send to the
 * server, so it doesn't end up in request logs.
 */
export function roomFromHash(hash: string): string | null {
	let text: string;
	try {
		text = decodeURIComponent(hash.replace(/^#/, ""));
	} catch {
		return null;
	}
	return normalizeRoomCode(text);
}

/**
 * The room's WebSocket URL on the page's own host. In development, Vite
 * forwards /ws to the Worker (see vite.config.js).
 */
export function roomSocketUrl(location: { protocol: string; host: string }, code: string): string {
	const protocol = location.protocol === "https:" ? "wss:" : "ws:";
	return `${protocol}//${location.host}/ws/${code}`;
}
