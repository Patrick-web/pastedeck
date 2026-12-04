/**
 * A device's identity in a room. Each device keeps a secret key; the room
 * works out the device's public id from it and the room, so the id stays the
 * same after a reconnect, no device can take another's id without its key,
 * and the same device has unrelated ids in different rooms.
 */

/** 32 random bytes, base64url: 43 characters. */
const KEY = /^[A-Za-z0-9_-]{43}$/;

export function newDeviceKey(): string {
	return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function isDeviceKey(value: unknown): value is string {
	return typeof value === "string" && KEY.test(value);
}

/** The public id for a key in one room: the first 16 bytes of a SHA-256 of both, base64url (22 characters). */
export async function deviceIdFor(key: string, room: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`pastedeck device v1\n${room}\n${key}`));
	return base64url(new Uint8Array(digest).slice(0, 16));
}

function base64url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
