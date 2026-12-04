import { fromBase64Url, toBase64Url } from "../../shared/eventIds";

/**
 * End-to-end encryption for event mode. The key comes from the link's
 * #fragment and never leaves the browser; the server stores only what
 * these functions produce. AES-256-GCM, with a random 12-byte IV per message.
 */

const IV_BYTES = 12;

/** Import the 256-bit key from an event link. Throws if it isn't one. */
export async function importEventKey(secret: string): Promise<CryptoKey> {
	const raw = fromBase64Url(secret);
	if (raw?.length !== 32) throw new Error("not an event key");
	return crypto.subtle.importKey("raw", new Uint8Array(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** Encrypt a JSON value: base64url of IV + ciphertext. */
export async function encryptJson(key: CryptoKey, value: unknown): Promise<string> {
	const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
	const plain = new TextEncoder().encode(JSON.stringify(value));
	const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
	const out = new Uint8Array(IV_BYTES + sealed.length);
	out.set(iv);
	out.set(sealed, IV_BYTES);
	return toBase64Url(out);
}

const KEY_CHECK = "pastedeck event key";

/**
 * A short value only this key opens to the expected text. The host makes it
 * when creating the event; the event hands it to everyone joining, so a link
 * with the wrong key is spotted at once rather than looking like an empty event.
 */
export function makeKeyCheck(key: CryptoKey): Promise<string> {
	return encryptJson(key, { check: KEY_CHECK });
}

/** Whether `check` (from makeKeyCheck) was made with this key. */
export async function keyMatches(key: CryptoKey, check: string): Promise<boolean> {
	const value = await decryptJson(key, check);
	return typeof value === "object" && value !== null && (value as Record<string, unknown>).check === KEY_CHECK;
}

/** Decrypt what encryptJson made. Null if it was changed, uses another key, or isn't JSON. */
export async function decryptJson(key: CryptoKey, blob: string): Promise<unknown> {
	const bytes = fromBase64Url(blob);
	if (!bytes || bytes.length <= IV_BYTES + 16) return null;
	try {
		const plain = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: bytes.slice(0, IV_BYTES) },
			key,
			bytes.slice(IV_BYTES),
		);
		return JSON.parse(new TextDecoder().decode(plain));
	} catch {
		return null;
	}
}
