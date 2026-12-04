type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Public settings from the Worker (GET /api/config). */
export interface PublicConfig {
	/** Where "Report this event" emails go; null hides the link. */
	reportEmail: string | null;
	/** Turnstile site key; null means the server doesn't ask for a bot check (local development). */
	turnstileSiteKey: string | null;
}

const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,255}$/;
const SITE_KEY = /^[0-9A-Za-z_-]{1,100}$/;

export async function loadPublicConfig(fetcher: Fetch = (url, init) => fetch(url, init)): Promise<PublicConfig> {
	try {
		const body: unknown = await (await fetcher("/api/config")).json();
		const { reportEmail, turnstileSiteKey } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
		return {
			reportEmail: typeof reportEmail === "string" && EMAIL.test(reportEmail) ? reportEmail : null,
			turnstileSiteKey: typeof turnstileSiteKey === "string" && SITE_KEY.test(turnstileSiteKey) ? turnstileSiteKey : null,
		};
	} catch {
		return { reportEmail: null, turnstileSiteKey: null };
	}
}
