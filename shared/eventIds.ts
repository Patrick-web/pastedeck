/**
 * Ids and secrets for event mode (docs/code-review.md §7). All are random
 * bytes written as base64url, so they fit in a link without escaping.
 *
 * - Event id: 128 bits. Names the event's Durable Object and R2 folder. The server sees it.
 * - Key: 256 bits. Encrypts everything in the event. Only ever in the link's #fragment.
 * - Host token: 256 bits. Lets the host post. The server stores only its SHA-256.
 */

const EVENT_ID_BYTES = 16;
const SECRET_BYTES = 32;
const BASE64URL = /^[A-Za-z0-9_-]*$/;

export function newEventId(): string {
	return toBase64Url(crypto.getRandomValues(new Uint8Array(EVENT_ID_BYTES)));
}

/** A new event key or host token. */
export function newSecret(): string {
	return toBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
}

export function isEventId(text: string): boolean {
	return fromBase64Url(text)?.length === EVENT_ID_BYTES;
}

export function isSecret(text: string): boolean {
	return fromBase64Url(text)?.length === SECRET_BYTES;
}

export function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** The bytes, or null if the text isn't unpadded base64url. */
export function fromBase64Url(text: string): Uint8Array | null {
	if (!BASE64URL.test(text) || text.length % 4 === 1) return null;
	try {
		const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
		return Uint8Array.from(binary, (char) => char.charCodeAt(0));
	} catch {
		return null;
	}
}

/** Hex SHA-256 of a host token, as the server stores it. */
export async function hashToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
