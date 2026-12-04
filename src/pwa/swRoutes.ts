/**
 * What the service worker does with each request:
 *   share  a POST from another app's share sheet (manifest share_target)
 *   page   a page load: network first, the saved copy when offline
 *   file   the app's own files (hashed, so they never change): from the device, else the network
 *   pass   everything else, untouched: rooms and events (/ws), the API, Turnstile, other sites
 */
export type Route = "share" | "page" | "file" | "pass";

export function routeFor(request: { url: string; method: string; mode: string }, origin: string): Route {
	const url = new URL(request.url);
	if (url.origin !== origin) return "pass";
	if (url.pathname === "/share" && request.method === "POST") return "share";
	if (request.method !== "GET") return "pass";
	if (url.pathname.startsWith("/ws/") || url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return "pass";
	if (request.mode === "navigate") return "page";
	return "file";
}

/**
 * Only the system share sheet (Sec-Fetch-Site: none) or the app itself may share in. Any
 * website could post a form to /share and fill someone's composer; those are refused.
 */
export function shareAllowed(headers: Headers): boolean {
	const site = headers.get("Sec-Fetch-Site");
	return site === "none" || site === "same-origin";
}
