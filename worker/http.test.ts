import { describe, expect, it } from "vitest";
import { isEventId, newEventId } from "../shared/eventIds";
import { handleRequest, type RoomRouterEnv, type RouterDeps } from "./http";
import { CLOSE_NOT_ALLOWED, CLOSE_TOO_MANY } from "../shared/closeCodes";

/** Stand-in for "accept the WebSocket, then close it with this code" (Node has no WebSocketPair). */
const socketDeps: RouterDeps = {
	verifyTurnstile: async () => true,
	refuseSocket: (code, reason) => new Response(reason, { headers: { "X-Close-Code": String(code) } }),
};
const closeCode = (response: Response) => Number(response.headers.get("X-Close-Code"));

/** A room id: the hash of a room's name (phraseId), never the name itself. */
const CODE = "q83vEjRWeJCrze8SNFZ4kA";

function fakeEnv(allowed = "https://pastedeck.example,http://localhost:5173", limit = Infinity, eventLimit = Infinity) {
	const eventLimiterKeys: string[] = [];
	const roomsAsked: string[] = [];
	const limiterKeys: string[] = [];
	const eventsAsked: { id: string; method: string; path: string; body: string; upgrade: string | null }[] = [];
	const env: RoomRouterEnv = {
		ALLOWED_ORIGINS: allowed,
		ROOM_LIMITER: {
			limit: async ({ key }) => {
				limiterKeys.push(key);
				return { success: limiterKeys.filter((k) => k === key).length <= limit };
			},
		},
		ROOMS: {
			idFromName: (name: string) => name,
			get: (id: string) => ({
				fetch: async () => {
					roomsAsked.push(id);
					return new Response(`room ${id}`);
				},
			}),
		},
		EVENTS: {
			idFromName: (name: string) => name,
			get: (id: string) => ({
				fetch: async (request: Request) => {
					eventsAsked.push({
						id,
						method: request.method,
						path: new URL(request.url).pathname,
						body: request.method === "POST" ? await request.text() : "",
						upgrade: request.headers.get("Upgrade"),
					});
					return new Response(`event ${id}`, { status: request.method === "POST" ? 201 : 200 });
				},
			}),
		},
		ASSETS: { fetch: async () => new Response("static asset") },
		EVENT_LIMITER: {
			limit: async ({ key }) => {
				eventLimiterKeys.push(key);
				return { success: eventLimiterKeys.filter((k) => k === key).length <= eventLimit };
			},
		},
		TURNSTILE_SECRET: "turnstile-secret",
		TURNSTILE_SITE_KEY: "site-key",
		REPORT_EMAIL: "reports@pastedeck.example",
		ADMIN_TOKEN: "admin-token-that-is-long-enough-123",
	};
	return { env, roomsAsked, limiterKeys, eventsAsked, eventLimiterKeys };
}

function wsRequest(path: string, headers: Record<string, string> = {}) {
	return new Request(`https://pastedeck.example${path}`, {
		headers: { Upgrade: "websocket", Origin: "https://pastedeck.example", ...headers },
	});
}

describe("one address for the app", () => {
	it("sends pages on the workers.dev address to the main address, keeping the path and query", async () => {
		const { env } = fakeEnv();
		env.CANONICAL_ORIGIN = "https://pastedeck.pages.dev";
		const response = await handleRequest(new Request("https://pastedeck.someone.workers.dev/acceptable-use.html?x=1"), env, socketDeps);
		expect(response.status).toBe(301);
		expect(response.headers.get("Location")).toBe("https://pastedeck.pages.dev/acceptable-use.html?x=1");
	});

	it("still serves rooms and the API on the workers.dev address, for pages already open there", async () => {
		const { env, roomsAsked } = fakeEnv("https://pastedeck.someone.workers.dev");
		env.CANONICAL_ORIGIN = "https://pastedeck.pages.dev";
		const ws = new Request(`https://pastedeck.someone.workers.dev/ws/${CODE}`, {
			headers: { Upgrade: "websocket", Origin: "https://pastedeck.someone.workers.dev" },
		});
		expect((await handleRequest(ws, env, socketDeps)).status).toBe(200);
		expect(roomsAsked).toHaveLength(1);
		const config = await handleRequest(new Request("https://pastedeck.someone.workers.dev/api/config"), env, socketDeps);
		expect(config.status).toBe(200);
	});

	it("serves pages itself on any other address, or with no main address set", async () => {
		const { env } = fakeEnv();
		env.CANONICAL_ORIGIN = "https://pastedeck.pages.dev";
		expect(await (await handleRequest(new Request("http://localhost:8787/"), env, socketDeps)).text()).toBe("static asset");
		expect(await (await handleRequest(new Request("https://pastedeck.pages.dev/"), env, socketDeps)).text()).toBe("static asset");
		delete env.CANONICAL_ORIGIN;
		expect(await (await handleRequest(new Request("https://pastedeck.someone.workers.dev/"), env, socketDeps)).text()).toBe("static asset");
	});
});

describe("handleRequest", () => {
	it("sends a WebSocket for a room to that room's Durable Object", async () => {
		const { env, roomsAsked } = fakeEnv();

		const response = await handleRequest(wsRequest(`/ws/${CODE}`), env);

		expect(await response.text()).toBe(`room ${CODE}`);
		expect(roomsAsked).toEqual([CODE]);
	});

	it("refuses other sites with a close code the page can read (browsers hide a refused upgrade's status)", async () => {
		const { env, roomsAsked } = fakeEnv();

		const response = await handleRequest(wsRequest(`/ws/${CODE}`, { Origin: "https://evil.example" }), env, socketDeps);

		expect(closeCode(response)).toBe(CLOSE_NOT_ALLOWED);
		expect(roomsAsked).toEqual([]);
	});

	it("refuses connections without an Origin", async () => {
		const { env } = fakeEnv();
		const request = new Request(`https://pastedeck.example/ws/${CODE}`, { headers: { Upgrade: "websocket" } });

		expect(closeCode(await handleRequest(request, env, socketDeps))).toBe(CLOSE_NOT_ALLOWED);
	});

	it("still answers 403 to a request from another site that isn't a WebSocket", async () => {
		const { env } = fakeEnv();
		const request = new Request(`https://pastedeck.example/ws/${CODE}`, { headers: { Origin: "https://evil.example" } });

		expect((await handleRequest(request, env, socketDeps)).status).toBe(403);
	});

	it("always allows the page this Worker serves, wherever it is deployed", async () => {
		const { env, roomsAsked } = fakeEnv("http://localhost:5173");

		await handleRequest(wsRequest(`/ws/${CODE}`), env);

		expect(roomsAsked).toEqual([CODE]);
	});

	it("allows the local dev server when it is configured", async () => {
		const { env, roomsAsked } = fakeEnv();

		await handleRequest(wsRequest(`/ws/${CODE}`, { Origin: "http://localhost:5173" }), env);

		expect(roomsAsked).toEqual([CODE]);
	});

	it("refuses room paths that aren't a room id (a name, or anything else)", async () => {
		const { env, roomsAsked } = fakeEnv();

		for (const path of ["/ws/abc", "/ws/abandon-ability-able-about", `/ws/${CODE}x`, `/ws/${CODE}/x`, "/ws/"]) {
			expect((await handleRequest(wsRequest(path), env)).status).toBe(400);
		}
		expect(roomsAsked).toEqual([]);
	});

	it("asks for a WebSocket upgrade on room paths", async () => {
		const { env } = fakeEnv();
		const request = new Request(`https://pastedeck.example/ws/${CODE}`, {
			headers: { Origin: "https://pastedeck.example" },
		});

		expect((await handleRequest(request, env)).status).toBe(426);
	});

	it("limits how many room connections one IP address can open", async () => {
		const { env, roomsAsked, limiterKeys } = fakeEnv(undefined, 2);
		const from = (ip: string) => wsRequest(`/ws/${CODE}`, { "CF-Connecting-IP": ip });

		const codes = [];
		for (const ip of ["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]) codes.push(closeCode(await handleRequest(from(ip), env, socketDeps)));

		// 0: let through to the room; CLOSE_TOO_MANY: refused.
		expect(codes).toEqual([0, 0, CLOSE_TOO_MANY, 0]);
		expect(roomsAsked).toHaveLength(3);
		expect(limiterKeys).toEqual(["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]);
	});

	it("doesn't count requests it refuses anyway", async () => {
		const { env, limiterKeys } = fakeEnv();

		await handleRequest(wsRequest("/ws/abc"), env);
		await handleRequest(wsRequest(`/ws/${CODE}`, { Origin: "https://evil.example" }), env, socketDeps);

		expect(limiterKeys).toEqual([]);
	});

	it("still works without a limiter configured", async () => {
		const { env, roomsAsked } = fakeEnv();
		delete env.ROOM_LIMITER;

		await handleRequest(wsRequest(`/ws/${CODE}`), env);

		expect(roomsAsked).toEqual([CODE]);
	});

	it("serves the app for everything else", async () => {
		const { env } = fakeEnv();

		const response = await handleRequest(new Request("https://pastedeck.example/"), env);

		expect(await response.text()).toBe("static asset");
	});
});

const HOST_HASH = "a".repeat(64);
/** Turnstile check stand-in: only the token "human" passes. */
const turnstile = {
	asked: [] as { token: string; secret: string; ip: string }[],
	async verify(token: string, secret: string, ip: string) {
		turnstile.asked.push({ token, secret, ip });
		return token === "human";
	},
};
const deps: RouterDeps = { ...socketDeps, verifyTurnstile: (token: string, secret: string, ip: string) => turnstile.verify(token, secret, ip) };

function createRequest(body: unknown, headers: Record<string, string> = {}, base = "https://pastedeck.example") {
	const withToken = typeof body === "object" && body !== null ? { turnstileToken: "human", ...body } : body;
	return new Request(`${base}/api/events`, {
		method: "POST",
		headers: { Origin: "https://pastedeck.example", "Content-Type": "application/json", ...headers },
		body: JSON.stringify(withToken),
	});
}

describe("creating an event", () => {
	it("makes a new event id and gives the event only the host token's hash", async () => {
		const { env, eventsAsked } = fakeEnv();

		const response = await handleRequest(createRequest({ hostHash: HOST_HASH }), env, deps);

		expect(response.status).toBe(201);
		const { eventId } = (await response.json()) as { eventId: string };
		expect(isEventId(eventId)).toBe(true);
		expect(eventsAsked).toEqual([
			{ id: eventId, method: "POST", path: "/create", body: JSON.stringify({ eventId, hostHash: HOST_HASH }), upgrade: null },
		]);
	});

	it("creates a named event under the id the browser asks for, kept apart from random events", async () => {
		const { env, eventsAsked } = fakeEnv();
		const eventId = newEventId();

		const response = await handleRequest(createRequest({ hostHash: HOST_HASH, eventId }), env, deps);

		expect(response.status).toBe(201);
		expect(await response.json()).toEqual({ eventId });
		// A chosen id never reaches a random event's Durable Object, so nobody can take over one's id.
		expect(eventsAsked).toEqual([
			{ id: `named:${eventId}`, method: "POST", path: "/create", body: JSON.stringify({ eventId, hostHash: HOST_HASH, named: true }), upgrade: null },
		]);
	});

	it("passes the key check on to the event, and refuses one that isn't one", async () => {
		const { env, eventsAsked } = fakeEnv();
		const keyCheck = "A".repeat(60);

		expect((await handleRequest(createRequest({ hostHash: HOST_HASH, keyCheck }), env, deps)).status).toBe(201);
		expect(JSON.parse(eventsAsked[0]?.body ?? "{}")).toMatchObject({ keyCheck });

		expect((await handleRequest(createRequest({ hostHash: HOST_HASH, keyCheck: "<script>" }), env, deps)).status).toBe(400);
		expect((await handleRequest(createRequest({ hostHash: HOST_HASH, keyCheck: "A".repeat(300) }), env, deps)).status).toBe(400);
		expect(eventsAsked).toHaveLength(1);
	});

	it("refuses a named event's id that isn't an event id", async () => {
		const { env, eventsAsked } = fakeEnv();

		expect((await handleRequest(createRequest({ hostHash: HOST_HASH, eventId: "../etc" }), env, deps)).status).toBe(400);
		expect((await handleRequest(createRequest({ hostHash: HOST_HASH, eventId: 7 }), env, deps)).status).toBe(400);
		expect(eventsAsked).toEqual([]);
	});

	it("answers 409 when a live event already has that name", async () => {
		const { env } = fakeEnv();
		env.EVENTS = { idFromName: (name: string) => name, get: () => ({ fetch: async () => new Response("Event exists", { status: 409 }) }) };

		const response = await handleRequest(createRequest({ hostHash: HOST_HASH, eventId: newEventId() }), env, deps);

		expect(response.status).toBe(409);
	});

	it("refuses other sites, other methods and bad bodies", async () => {
		const { env, eventsAsked } = fakeEnv();

		expect((await handleRequest(createRequest({ hostHash: HOST_HASH }, { Origin: "https://evil.example" }), env, deps)).status).toBe(403);
		expect((await handleRequest(new Request("https://pastedeck.example/api/events", { headers: { Origin: "https://pastedeck.example" } }), env)).status).toBe(405);
		expect((await handleRequest(createRequest({ hostHash: "short" }), env, deps)).status).toBe(400);
		expect((await handleRequest(createRequest("nope"), env, deps)).status).toBe(400);
		expect(eventsAsked).toEqual([]);
	});

	it("needs a Turnstile token that Cloudflare confirms", async () => {
		const { env, eventsAsked } = fakeEnv();
		turnstile.asked = [];

		const bot = await handleRequest(createRequest({ hostHash: HOST_HASH, turnstileToken: "bot" }, { "CF-Connecting-IP": "9.9.9.9" }), env, deps);
		const missing = await handleRequest(createRequest({ hostHash: HOST_HASH, turnstileToken: undefined }), env, deps);

		expect(bot.status).toBe(403);
		expect(missing.status).toBe(403);
		expect(turnstile.asked).toEqual([{ token: "bot", secret: "turnstile-secret", ip: "9.9.9.9" }]);
		expect(eventsAsked).toEqual([]);
	});

	it("refuses to create events when Turnstile isn't set up, except on localhost", async () => {
		const { env } = fakeEnv("http://localhost:8787");
		delete env.TURNSTILE_SECRET;

		expect((await handleRequest(createRequest({ hostHash: HOST_HASH }), env, deps)).status).toBe(503);
		const local = createRequest({ hostHash: HOST_HASH, turnstileToken: "anything" }, { Origin: "http://localhost:8787" }, "http://localhost:8787");
		expect((await handleRequest(local, env, deps)).status).toBe(201);
	});

	it("limits how many events one IP address can create, before asking Turnstile", async () => {
		const { env, eventLimiterKeys } = fakeEnv(undefined, Infinity, 2);
		turnstile.asked = [];
		const from = (ip: string) => createRequest({ hostHash: HOST_HASH }, { "CF-Connecting-IP": ip });

		const statuses = [];
		for (const ip of ["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]) statuses.push((await handleRequest(from(ip), env, deps)).status);

		expect(statuses).toEqual([201, 201, 429, 201]);
		expect(eventLimiterKeys).toEqual(["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]);
		expect(turnstile.asked).toHaveLength(3);
	});

	it("answers 404 for API paths it doesn't know", async () => {
		const { env } = fakeEnv();
		const request = new Request("https://pastedeck.example/api/nothing", { headers: { Origin: "https://pastedeck.example" } });

		expect((await handleRequest(request, env)).status).toBe(404);
	});
});

describe("event WebSockets", () => {
	it("sends them to that event's Durable Object", async () => {
		const { env, eventsAsked, roomsAsked } = fakeEnv();
		const id = newEventId();

		const response = await handleRequest(wsRequest(`/ws/event/${id}`), env);

		expect(await response.text()).toBe(`event ${id}`);
		expect(eventsAsked).toMatchObject([{ id, upgrade: "websocket" }]);
		expect(roomsAsked).toEqual([]);
	});

	it("sends a named event's sockets to the named event's Durable Object", async () => {
		const { env, eventsAsked } = fakeEnv();
		const id = newEventId();

		const response = await handleRequest(wsRequest(`/ws/event/n/${id}`), env);

		expect(await response.text()).toBe(`event named:${id}`);
		expect(eventsAsked).toMatchObject([{ id: `named:${id}`, path: `/ws/event/n/${id}` }]);
		expect((await handleRequest(wsRequest("/ws/event/n/not-an-id"), env)).status).toBe(400);
		expect((await handleRequest(wsRequest(`/ws/event/x/${id}`), env)).status).toBe(400);
	});

	it("checks the id, the origin and the connection limit", async () => {
		const { env, eventsAsked } = fakeEnv(undefined, 1);
		const id = newEventId();

		expect((await handleRequest(wsRequest("/ws/event/not-an-id"), env)).status).toBe(400);
		expect(closeCode(await handleRequest(wsRequest(`/ws/event/${id}`, { Origin: "https://evil.example" }), env, socketDeps))).toBe(CLOSE_NOT_ALLOWED);
		await handleRequest(wsRequest(`/ws/event/${id}`, { "CF-Connecting-IP": "1.1.1.1" }), env, socketDeps);
		expect(closeCode(await handleRequest(wsRequest(`/ws/event/${id}`, { "CF-Connecting-IP": "1.1.1.1" }), env, socketDeps))).toBe(CLOSE_TOO_MANY);
		expect(eventsAsked).toHaveLength(1);
	});
});

describe("event files", () => {
	const id = newEventId();
	const fileId = crypto.randomUUID();

	it("sends uploads to the event's Durable Object, path and all", async () => {
		const { env, eventsAsked } = fakeEnv();
		const request = new Request(`https://pastedeck.example/api/events/${id}/files`, {
			method: "POST",
			headers: { Origin: "https://pastedeck.example" },
			body: "{}",
		});

		await handleRequest(request, env);

		expect(eventsAsked).toMatchObject([{ id, method: "POST", path: `/api/events/${id}/files` }]);
	});

	it("sends a named event's files to the named event's Durable Object", async () => {
		const { env, eventsAsked } = fakeEnv();

		await handleRequest(new Request(`https://pastedeck.example/api/events/n/${id}/files/${fileId}`), env);

		expect(eventsAsked).toMatchObject([{ id: `named:${id}`, method: "GET", path: `/api/events/n/${id}/files/${fileId}` }]);
	});

	it("lets anyone with the link download, without an Origin header", async () => {
		const { env, eventsAsked } = fakeEnv();

		const response = await handleRequest(new Request(`https://pastedeck.example/api/events/${id}/files/${fileId}`), env);

		expect(response.status).toBe(200);
		expect(eventsAsked).toMatchObject([{ id, method: "GET", path: `/api/events/${id}/files/${fileId}` }]);
	});

	it("forwards only the file routes it knows, so odd paths can't skip the origin check", async () => {
		const { env, eventsAsked } = fakeEnv();
		const get = (path: string) => new Request(`https://pastedeck.example${path}`, { headers: { Upgrade: "websocket" } });

		for (const path of [
			`/api/events/${id}/files/${fileId}/x/y`,
			`/api/events/${id}/files/${fileId}/parts/1`,
			`/api/events/${id}/files/${fileId}/complete`,
			`/api/events/${id}/files`,
			`/api/events/${id}/files/not-a-uuid`,
		]) {
			expect((await handleRequest(get(path), env)).status).toBe(404);
		}
		expect(eventsAsked).toEqual([]);
	});

	it("still checks the origin for uploads, and the event id", async () => {
		const { env, eventsAsked } = fakeEnv();
		const upload = (path: string, origin = "https://evil.example") =>
			new Request(`https://pastedeck.example${path}`, { method: "PUT", headers: { Origin: origin }, body: "x" });

		expect((await handleRequest(upload(`/api/events/${id}/files/${fileId}/parts/1`), env)).status).toBe(403);
		expect((await handleRequest(upload(`/api/events/nope/files/${fileId}/parts/1`, "https://pastedeck.example"), env)).status).toBe(400);
		expect(eventsAsked).toEqual([]);
	});
});

describe("public config", () => {
	it("gives the app the report address and the Turnstile site key, no secrets", async () => {
		const { env } = fakeEnv();

		const response = await handleRequest(new Request("https://pastedeck.example/api/config"), env);

		expect(await response.json()).toEqual({ reportEmail: "reports@pastedeck.example", turnstileSiteKey: "site-key" });
		// Not cached: a changed setting (say, a new Turnstile key) must apply at once.
		expect(response.headers.get("Cache-Control")).toBe("no-store");
	});

	it("gives nulls for what isn't configured", async () => {
		const { env } = fakeEnv();
		delete env.REPORT_EMAIL;
		delete env.TURNSTILE_SITE_KEY;

		expect(await (await handleRequest(new Request("https://pastedeck.example/api/config"), env)).json()).toEqual({
			reportEmail: null,
			turnstileSiteKey: null,
		});
	});
});

describe("admin takedown", () => {
	const id = newEventId();
	const takedown = (token: string | null, eventId = id) =>
		new Request(`https://pastedeck.example/api/admin/events/${eventId}/delete`, {
			method: "POST",
			headers: token ? { Authorization: `Bearer ${token}` } : {},
		});

	it("deletes the event with the admin token, from anywhere (no Origin needed)", async () => {
		const { env, eventsAsked } = fakeEnv();

		const response = await handleRequest(takedown("admin-token-that-is-long-enough-123"), env);

		expect(response.status).toBe(200);
		expect(eventsAsked).toEqual([{ id, method: "POST", path: "/takedown", body: "", upgrade: null }]);
	});

	it("takes down a named event in the named events' Durable Objects", async () => {
		const { env, eventsAsked } = fakeEnv();

		const response = await handleRequest(takedown("admin-token-that-is-long-enough-123", `n/${id}`), env);

		expect(response.status).toBe(200);
		expect(eventsAsked).toMatchObject([{ id: `named:${id}`, path: "/takedown" }]);
	});

	it("refuses a wrong or missing token and bad ids, and doesn't exist without ADMIN_TOKEN", async () => {
		const { env, eventsAsked } = fakeEnv();

		expect((await handleRequest(takedown("wrong"), env)).status).toBe(403);
		expect((await handleRequest(takedown(null), env)).status).toBe(403);
		expect((await handleRequest(takedown("admin-token-that-is-long-enough-123", "nope"), env)).status).toBe(400);
		delete env.ADMIN_TOKEN;
		expect((await handleRequest(takedown("admin-token-that-is-long-enough-123"), env)).status).toBe(404);
		expect(eventsAsked).toEqual([]);
	});
});

describe("Nearby: /ws/near", () => {
	/** A router whose rooms remember which Durable Object each request reached, and its Nearby mark. */
	function nearEnv(salt: string | null = "test-salt") {
		const { env, limiterKeys } = fakeEnv();
		const reached: { id: string; near: string | null }[] = [];
		env.ROOMS = {
			idFromName: (name: string) => name,
			get: (id: string) => ({
				fetch: async (request: Request) => {
					reached.push({ id, near: request.headers.get("X-PD-Near") });
					return new Response(`room ${id}`);
				},
			}),
		};
		if (salt !== null) env.NEAR_SALT = salt;
		return { env, reached, limiterKeys };
	}
	const from = (ip: string, extra: Record<string, string> = {}) => wsRequest("/ws/near", { "CF-Connecting-IP": ip, ...extra });

	it("puts devices on one network in one neighbourhood, marked as Nearby", async () => {
		const { env, reached } = nearEnv();
		await handleRequest(from("203.0.113.7"), env, socketDeps);
		await handleRequest(from("203.0.113.7"), env, socketDeps);
		expect(reached).toHaveLength(2);
		expect(reached[0]!.id).toMatch(/^near:[A-Za-z0-9_-]{22}$/);
		expect(reached[1]!.id).toBe(reached[0]!.id);
		expect(reached[0]!.near).toBe("1");
		expect(reached[0]!.id).not.toContain("203");
	});

	it("keeps other networks apart, and groups IPv6 devices by their /64", async () => {
		const { env, reached } = nearEnv();
		for (const ip of ["203.0.113.7", "198.51.100.1", "2001:db8:1:2::10", "2001:db8:1:2:ffff::20"]) await handleRequest(from(ip), env, socketDeps);
		const ids = reached.map((r) => r.id);
		expect(ids[0]).not.toBe(ids[1]);
		expect(ids[2]).toBe(ids[3]);
		expect(ids[2]).not.toBe(ids[0]);
	});

	it("refuses other sites, plain requests, and too many connections", async () => {
		const { env, reached } = nearEnv();
		expect(closeCode(await handleRequest(from("203.0.113.7", { Origin: "https://evil.example" }), env, socketDeps))).toBe(CLOSE_NOT_ALLOWED);
		const plain = await handleRequest(new Request("https://pastedeck.example/ws/near", { headers: { Origin: "https://pastedeck.example" } }), env, socketDeps);
		expect(plain.status).toBe(426);

		const limited = fakeEnv(undefined, 1);
		limited.env.NEAR_SALT = "s";
		await handleRequest(from("203.0.113.7"), limited.env, socketDeps);
		expect(closeCode(await handleRequest(from("203.0.113.7"), limited.env, socketDeps))).toBe(CLOSE_TOO_MANY);
		expect(reached).toHaveLength(0);
	});

	it("isn't open without a salt, except when developing locally", async () => {
		const { env, reached } = nearEnv(null);
		const refused = await handleRequest(from("203.0.113.7"), env, socketDeps);
		expect(closeCode(refused)).toBe(CLOSE_NOT_ALLOWED);
		expect(await refused.text()).toBe("Nearby isn't set up here");

		const local = new Request("http://localhost:8787/ws/near", { headers: { Upgrade: "websocket", Origin: "http://localhost:5173", "CF-Connecting-IP": "127.0.0.1" } });
		await handleRequest(local, env, socketDeps);
		expect(reached).toHaveLength(1);
	});

	it("refuses a connection whose address it can't read", async () => {
		const { env, reached } = nearEnv();
		expect(closeCode(await handleRequest(wsRequest("/ws/near"), env, socketDeps))).toBe(CLOSE_NOT_ALLOWED);
		expect(reached).toHaveLength(0);
	});

	it("doesn't let a browser mark an ordinary room as Nearby", async () => {
		const { env, reached } = nearEnv();
		await handleRequest(wsRequest(`/ws/${CODE}`, { "X-PD-Near": "1" }), env, socketDeps);
		expect(reached).toEqual([{ id: CODE, near: null }]);
	});
});
