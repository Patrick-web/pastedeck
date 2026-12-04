// Secrets set with `wrangler secret put` (and .dev.vars locally), so
// `wrangler types` can't see them. Both are optional: without them rooms
// hand out STUN only.
interface Env {
	/** Cloudflare Realtime TURN key id. */
	TURN_KEY_ID?: string;
	/** That TURN key's secret (Cloudflare calls it the API token). */
	TURN_KEY_API_TOKEN?: string;
}
