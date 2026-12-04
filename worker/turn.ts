import { type IceServer, readIceServers } from "../shared/signaling";

/** How long Cloudflare's TURN credentials last. Cloudflare allows up to 48 hours. */
export const TURN_TTL_SECONDS = 24 * 3600;
/** Fetch new credentials once fewer than this many ms are left, so every device gets at least 12 hours. */
const REFRESH_WHEN_LEFT_MS = 12 * 3600_000;
/** After Cloudflare fails, wait this long before asking again. */
const RETRY_AFTER_FAILURE_MS = 60_000;

export interface TurnKey {
	TURN_KEY_ID?: string;
	TURN_KEY_API_TOKEN?: string;
}

/** Cached servers, or a recent failure (iceServers null) so a broken API isn't called on every join. */
export interface IceCache {
	iceServers: IceServer[] | null;
	expiresAt: number;
}

export interface GetIceServersOptions {
	fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
	/** Where the room keeps credentials, so they survive hibernation. */
	cache: { get(): IceCache | undefined; put(value: IceCache): void };
	now: number;
}

/**
 * STUN and TURN servers for the devices in a room, with short-lived
 * Cloudflare TURN credentials. Cached per room until they have less than
 * 12 hours left. Returns null if there is no TURN key or Cloudflare can't be
 * reached; devices then use STUN only.
 */
export async function getIceServers(
	key: TurnKey,
	{ fetcher = (url, init) => fetch(url, init), cache, now }: GetIceServersOptions,
): Promise<IceServer[] | null> {
	if (!key.TURN_KEY_ID || !key.TURN_KEY_API_TOKEN) return null;
	const cached = cache.get();
	if (cached?.iceServers && cached.expiresAt - now > REFRESH_WHEN_LEFT_MS) return cached.iceServers;
	if (cached && !cached.iceServers && now < cached.expiresAt) return null;
	const failed = () => {
		cache.put({ iceServers: null, expiresAt: now + RETRY_AFTER_FAILURE_MS });
		return null;
	};

	try {
		const response = await fetcher(
			`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(key.TURN_KEY_ID)}/credentials/generate-ice-servers`,
			{
				method: "POST",
				headers: { Authorization: `Bearer ${key.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
				body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
			},
		);
		if (!response.ok) return failed();
		const body: unknown = await response.json();
		const iceServers = readIceServers(typeof body === "object" && body !== null && "iceServers" in body ? body.iceServers : null);
		if (!iceServers) return failed();
		cache.put({ iceServers, expiresAt: now + TURN_TTL_SECONDS * 1000 });
		return iceServers;
	} catch {
		return failed();
	}
}
