import { toBase64Url } from "../../shared/eventIds";
import { phraseId } from "../../shared/phrase";

/**
 * A named event (one whose host chose its name, like "GDG KE 2027 SPEAKER1")
 * needs no secret in its link: the browser works out the event id and the
 * key from the name. The server sees only the id (phraseId, a hash); the key
 * never leaves the browser. Anyone who knows the name can read the event,
 * which is the point (names are not secret; decided 2026-12-04). PBKDF2 only
 * makes trying names in bulk against stolen ciphertext slower.
 */
const SALT = new TextEncoder().encode("pastedeck event key v1");
const ITERATIONS = 200_000;

/** The event's 256-bit key, as base64url (the same shape as a random key), from its normalized name. */
export async function eventKeyFromName(name: string): Promise<string> {
	const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(name), "PBKDF2", false, ["deriveBits"]);
	const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: SALT, iterations: ITERATIONS }, material, 256);
	return toBase64Url(new Uint8Array(bits));
}

/** The id and key of the event with this normalized name. */
export async function namedEvent(name: string): Promise<{ eventId: string; key: string }> {
	const [eventId, key] = await Promise.all([phraseId("event", name), eventKeyFromName(name)]);
	return { eventId, key };
}
