/**
 * Nearby: devices on the same network see each other without a room name (the Worker groups
 * them by network, worker/near.ts). Opened with the link `#nearby`; in it, each tab shows up as
 * a random "Adjective Animal", never its device name, since anyone on the network can see it.
 */

export const NEARBY_HASH = "#nearby";
const NAME_KEY = "pd-near-name";

/** Whether the link opens Nearby. A room called just "nearby" can't be opened by link. */
export function isNearbyHash(hash: string): boolean {
	return hash.toLowerCase() === NEARBY_HASH;
}

/** Nearby's WebSocket URL on the page's own host. */
export function nearbySocketUrl(location: { protocol: string; host: string }): string {
	return `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws/near`;
}

export const ADJECTIVES = [
	"Amber", "Brave", "Calm", "Clever", "Coral", "Crimson", "Dusty", "Eager", "Gentle", "Golden", "Happy", "Hidden", "Jolly", "Kind", "Lucky",
	"Mellow", "Misty", "Nimble", "Proud", "Quick", "Quiet", "Rapid", "Silver", "Sleepy", "Sunny", "Swift", "Tidy", "Violet", "Witty", "Zesty",
] as const;
export const ANIMALS = [
	"Badger", "Bear", "Beaver", "Crane", "Deer", "Dolphin", "Eagle", "Falcon", "Fox", "Gecko", "Hare", "Heron", "Ibis", "Koala", "Lemur",
	"Lion", "Lynx", "Moose", "Otter", "Owl", "Panda", "Parrot", "Puffin", "Raven", "Robin", "Seal", "Swan", "Tiger", "Turtle", "Zebra",
] as const;

function isOurName(name: string): boolean {
	const [adjective, animal, extra] = name.split(" ");
	return extra === undefined && (ADJECTIVES as readonly string[]).includes(adjective ?? "") && (ANIMALS as readonly string[]).includes(animal ?? "");
}

/** This tab's Nearby name: made at random once, then kept for the tab (sessionStorage, like the device key). */
export function nearbyName(
	storage: Pick<Storage, "getItem" | "setItem"> | null = defaultStorage(),
	random: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32,
): string {
	const kept = safely(() => storage?.getItem(NAME_KEY) ?? null);
	if (kept && isOurName(kept)) return kept;
	const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
	const name = `${pick(ADJECTIVES)} ${pick(ANIMALS)}`;
	safely(() => storage?.setItem(NAME_KEY, name));
	return name;
}

function defaultStorage(): Storage | null {
	return safely(() => globalThis.sessionStorage ?? null);
}

/** Storage can throw (private modes, blocked cookies): carry on without it. */
function safely<T>(read: () => T): T | null {
	try {
		return read();
	} catch {
		return null;
	}
}

/** A short code from a device's id (which only that device's key can claim), shown beside its chosen name. */
export function nearbyCode(id: string): string {
	return id.slice(0, 4).toUpperCase();
}

const AUTO_KEY = "pd-near-auto";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Whether Nearby shows every device's pastes without asking (Block still applies). Kept on this device, off by default. */
export function readAutoAllow(storage: Store | null = localStore()): boolean {
	return safely(() => storage?.getItem(AUTO_KEY)) === "1";
}

export function saveAutoAllow(on: boolean, storage: Store | null = localStore()): void {
	safely(() => (on ? storage?.setItem(AUTO_KEY, "1") : storage?.removeItem(AUTO_KEY)));
}

function localStore(): Storage | null {
	return safely(() => globalThis.localStorage ?? null);
}
