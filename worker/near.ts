/**
 * Nearby: devices on the same network find each other without a room name. The Worker groups
 * connections by the public address they come from, the way Snapdrop does: devices behind one
 * home router share it. The address itself is never stored or passed on, only an HMAC of its
 * network with a secret salt, so the id can't be worked back to an address (there are few
 * enough IPv4 addresses to try them all against a plain hash).
 */

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HEX_GROUP = /^[0-9a-f]{1,4}$/;

/**
 * The network an address belongs to, for grouping: an IPv4 address whole ("v4:203.0.113.7"),
 * an IPv6 address cut to its /64 ("v6:2001:db8:1:2"), which is what one home network gets.
 * Null if it isn't an address.
 */
export function networkOf(raw: string): string | null {
	const ip = raw.trim().toLowerCase();
	const mapped = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
	if (IPV4.test(mapped)) return validIpv4(mapped) ? `v4:${mapped}` : null;
	const groups = expandIpv6(ip);
	return groups ? `v6:${groups.slice(0, 4).join(":")}` : null;
}

function validIpv4(ip: string): boolean {
	return ip.split(".").every((part) => Number(part) <= 255 && String(Number(part)) === part);
}

/** The eight groups of an IPv6 address, without leading zeros, or null. */
function expandIpv6(ip: string): string[] | null {
	const halves = ip.split("::");
	if (halves.length > 2) return null;
	const head = halves[0] ? halves[0].split(":") : [];
	const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
	const missing = 8 - head.length - tail.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
	const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
	if (!groups.every((g) => HEX_GROUP.test(g))) return null;
	return groups.map((g) => parseInt(g, 16).toString(16));
}

/** The neighbourhood's id: HMAC-SHA256 of the network with the salt, 16 bytes as base64url (a room id's shape). */
export async function neighbourhoodId(network: string, salt: string): Promise<string> {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
	const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(network))).slice(0, 16);
	return btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
