import { describe, expect, it } from "vitest";
import { getIceServers, type IceCache, TURN_TTL_SECONDS } from "./turn";

const KEY = { TURN_KEY_ID: "key-id", TURN_KEY_API_TOKEN: "secret" };
const HOUR = 3600_000;

const cloudflareResponse = {
	iceServers: [
		{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
		{
			urls: [
				"turn:turn.cloudflare.com:3478?transport=udp",
				"turns:turn.cloudflare.com:5349?transport=tcp",
				"https://not-a-turn-url.example",
			],
			username: "user",
			credential: "pass",
		},
	],
};

function setup({ response = cloudflareResponse as unknown, status = 201 } = {}) {
	const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
	const fetcher = async (url: string, init?: RequestInit) => {
		calls.push({ url, init });
		return new Response(JSON.stringify(response), { status });
	};
	let stored: IceCache | undefined;
	const cache = { get: () => stored, put: (value: IceCache) => void (stored = value) };
	return { calls, fetcher, cache, stored: () => stored };
}

describe("getIceServers", () => {
	it("asks Cloudflare for credentials that last 24 hours", async () => {
		const { calls, fetcher, cache } = setup();

		await getIceServers(KEY, { fetcher, cache, now: 0 });

		expect(calls).toHaveLength(1);
		expect(calls[0]?.url).toBe("https://rtc.live.cloudflare.com/v1/turn/keys/key-id/credentials/generate-ice-servers");
		expect(calls[0]?.init?.method).toBe("POST");
		expect(new Headers(calls[0]?.init?.headers).get("Authorization")).toBe("Bearer secret");
		expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ ttl: TURN_TTL_SECONDS });
	});

	it("keeps only STUN and TURN addresses", async () => {
		const { fetcher, cache } = setup();

		expect(await getIceServers(KEY, { fetcher, cache, now: 0 })).toEqual([
			{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
			{
				urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:5349?transport=tcp"],
				username: "user",
				credential: "pass",
			},
		]);
	});

	it("reuses cached credentials while they have more than 12 hours left", async () => {
		const { calls, fetcher, cache } = setup();

		await getIceServers(KEY, { fetcher, cache, now: 0 });
		await getIceServers(KEY, { fetcher, cache, now: 11 * HOUR });
		expect(calls).toHaveLength(1);

		await getIceServers(KEY, { fetcher, cache, now: 13 * HOUR });
		expect(calls).toHaveLength(2);
	});

	it("gives null without a TURN key, so rooms use STUN only", async () => {
		const { calls, fetcher, cache } = setup();

		expect(await getIceServers({}, { fetcher, cache, now: 0 })).toBeNull();
		expect(calls).toEqual([]);
	});

	it("gives null when Cloudflare fails or answers with something unexpected", async () => {
		expect(await getIceServers(KEY, { ...setup({ status: 500 }), now: 0 })).toBeNull();
		expect(await getIceServers(KEY, { ...setup({ response: { nope: true } }), now: 0 })).toBeNull();
		const throwing = { ...setup(), fetcher: async () => Promise.reject(new Error("offline")) };
		expect(await getIceServers(KEY, { ...throwing, now: 0 })).toBeNull();
	});

	it("doesn't ask again for a minute after Cloudflare failed", async () => {
		const failing = setup({ status: 500 });

		await getIceServers(KEY, { ...failing, now: 0 });
		await getIceServers(KEY, { ...failing, now: 30_000 });
		expect(failing.calls).toHaveLength(1);

		await getIceServers(KEY, { ...failing, now: 61_000 });
		expect(failing.calls).toHaveLength(2);
	});
});
