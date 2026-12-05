import { isEventId, newEventId } from "../shared/eventIds";
import { isKeyCheck } from "../shared/eventMessages";
import { CLOSE_NOT_ALLOWED, CLOSE_TOO_MANY } from "../shared/closeCodes";
import { neighbourhoodId, networkOf } from "./near";

interface DurableNamespace {
	idFromName(name: string): unknown;
	get(id: never): { fetch(request: Request): Promise<Response> };
}

/**
 * The parts of the Worker's environment that routing needs. Kept minimal so
 * it can be tested with plain objects; the real bindings satisfy it.
 */
export interface RoomRouterEnv {
	/** Comma-separated origins allowed to open a room WebSocket. */
	ALLOWED_ORIGINS: string;
	/** Cloudflare rate limiter for room connections, keyed by IP address. Optional. */
	ROOM_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
	ROOMS: DurableNamespace;
	/** One EventRoom Durable Object per event id (event mode). */
	EVENTS: DurableNamespace;
	ASSETS: { fetch(request: Request): Promise<Response> };
	/** Cloudflare rate limiter for creating events, keyed by IP address. Optional. */
	EVENT_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
	/** Turnstile secret (wrangler secret). Without it, events can only be created on localhost. */
	TURNSTILE_SECRET?: string;
	/** Turnstile site key, public; the app needs it to show the check. */
	TURNSTILE_SITE_KEY?: string;
	/** Where "Report this event" emails go. */
	REPORT_EMAIL?: string;
	/** Bearer token for the takedown endpoint (wrangler secret). Without it, there is no takedown endpoint. */
	ADMIN_TOKEN?: string;
	/**
	 * The app's one address (https://pastedeck.pages.dev). Pages asked for on the workers.dev
	 * address are sent there, so everyone installs the same app. Rooms and the API still answer
	 * on workers.dev, for pages already open there.
	 */
	CANONICAL_ORIGIN?: string;
	/**
	 * Secret salt for Nearby's neighbourhood ids (wrangler secret), so they can't be worked back
	 * to an address. Without it, Nearby only works when developing locally.
	 */
	NEAR_SALT?: string;
}

export interface RouterDeps {
	/** Ask Cloudflare whether a Turnstile token is real. */
	verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean>;
	/** Refuse a WebSocket so the page can tell why: accept it, then close it at once with this code. */
	refuseSocket(code: number, reason: string): Response;
}

const defaultDeps: RouterDeps = {
	async verifyTurnstile(token, secret, ip) {
		const form = new FormData();
		form.set("secret", secret);
		form.set("response", token);
		form.set("remoteip", ip);
		try {
			const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
			const result = (await response.json()) as { success?: unknown };
			return result.success === true;
		} catch {
			return false;
		}
	},
	refuseSocket(code, reason) {
		const pair = new WebSocketPair();
		const [client, server] = [pair[0], pair[1]];
		server.accept();
		server.close(code, reason);
		return new Response(null, { status: 101, webSocket: client });
	},
};

const ROOM_PATH = /^\/ws\/([^/]+)$/;
/** Nearby: devices on the same network, grouped by the Worker (near.ts). */
const NEAR_PATH = "/ws/near";
/** Set by this router on requests it sends to a neighbourhood; removed from anything a browser sends. */
const NEAR_MARK = "X-PD-Near";
/** Used for Nearby's ids on localhost, where there is no secret. */
const LOCAL_NEAR_SALT = "pastedeck-local-development";
/**
 * Named events (whose id the browser chose: the hash of the name) live apart from random
 * ones: their paths carry "n/" before the id and their Durable Objects are named
 * "named:<id>". So a chosen id can never land on a random event's Durable Object, even
 * one whose id is in a link someone has seen.
 */
const EVENT_ROUTE = "(n/)?([^/]+)";
const EVENT_PATH = new RegExp(`^/ws/event/${EVENT_ROUTE}$`);
const HOST_HASH = /^[0-9a-f]{64}$/;
const TAKEDOWN_PATH = new RegExp(`^/api/admin/events/${EVENT_ROUTE}/delete$`);
const LOCALHOST = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** Event file routes, handled by the event's Durable Object. Only these method/path pairs are forwarded. */
const FILE_ID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const EVENT_FILE_ROUTES: ReadonlyArray<[string, RegExp]> = [
	["POST", new RegExp(`^/api/events/${EVENT_ROUTE}/files$`)],
	["PUT", new RegExp(`^/api/events/${EVENT_ROUTE}/files/${FILE_ID}/parts/[1-9]\\d{0,4}$`)],
	["POST", new RegExp(`^/api/events/${EVENT_ROUTE}/files/${FILE_ID}/complete$`)],
	["GET", new RegExp(`^/api/events/${EVENT_ROUTE}/files/${FILE_ID}$`)],
];

/**
 * Route a request:
 * - `POST /api/events` creates an event;
 * - `/api/events/[n/]<id>/files/...` uploads and downloads that event's encrypted files;
 * - `/ws/event/[n/]<id>` opens a WebSocket to that event's Durable Object ("n/": a named event);
 * - `/ws/<room-id>` opens a WebSocket to that room's Durable Object (the id is a hash of the
 *   room's name, `phraseId`, so the server never sees the name);
 * - everything else is the app's static files.
 */
export async function handleRequest(request: Request, env: RoomRouterEnv, deps: RouterDeps = defaultDeps): Promise<Response> {
	const url = new URL(request.url);
	const isApi = url.pathname.startsWith("/api/");
	if (!isApi && !url.pathname.startsWith("/ws/")) {
		if (env.CANONICAL_ORIGIN && url.hostname.endsWith(".workers.dev")) {
			return Response.redirect(`${env.CANONICAL_ORIGIN}${url.pathname}${url.search}`, 301);
		}
		return env.ASSETS.fetch(request);
	}

	// Browsers don't apply CORS to WebSockets, and the API is only for this app, so check the page's origin.
	// Pages this Worker serves itself are always allowed; ALLOWED_ORIGINS adds others (the Vite dev server).
	const origin = request.headers.get("Origin");
	const originOk = origin !== null && (origin === url.origin || allowedOrigins(env).has(origin));

	if (isApi) {
		if (url.pathname === "/api/config" && request.method === "GET") return publicConfig(env);
		// Admins use this from a terminal, so it has no Origin; the token is the check.
		const takedownMatch = TAKEDOWN_PATH.exec(url.pathname);
		if (takedownMatch && request.method === "POST") return takedown(request, env, takedownMatch[2] ?? "", Boolean(takedownMatch[1]));
		// Downloads are plain GETs, which pages don't send an Origin with; the files are encrypted anyway.
		if (!originOk && request.method !== "GET") return new Response("Forbidden", { status: 403 });
		if (url.pathname === "/api/events") return originOk ? createEvent(request, env, deps) : new Response("Forbidden", { status: 403 });
		for (const [method, route] of EVENT_FILE_ROUTES) {
			const match = request.method === method ? route.exec(url.pathname) : null;
			if (!match) continue;
			const eventId = match[2] ?? "";
			if (!isEventId(eventId)) return new Response("Unknown event", { status: 400 });
			return eventObject(env, eventId, Boolean(match[1])).fetch(request);
		}
		return new Response("Not found", { status: 404 });
	}

	if (url.pathname === NEAR_PATH) return openNearby(request, env, deps, originOk);

	const eventMatch = EVENT_PATH.exec(url.pathname);
	const eventId = eventMatch ? (eventMatch[2] ?? "") : undefined;
	const roomId = eventId === undefined ? ROOM_PATH.exec(url.pathname)?.[1] : undefined;
	// A room id has the same shape as an event id: 16 bytes as base64url.
	if (eventId !== undefined ? !isEventId(eventId) : !roomId || !isEventId(roomId)) {
		return new Response(eventId !== undefined ? "Unknown event" : "Unknown room", { status: 400 });
	}
	const isWebSocket = request.headers.get("Upgrade")?.toLowerCase() === "websocket";
	if (!originOk) return isWebSocket ? deps.refuseSocket(CLOSE_NOT_ALLOWED, "not allowed from this site") : new Response("Forbidden", { status: 403 });
	if (!isWebSocket) return new Response("Expected a WebSocket", { status: 426 });

	if (await overLimit(request, env)) return deps.refuseSocket(CLOSE_TOO_MANY, "too many connections; try again in a minute");

	// The same id always reaches the same Durable Object, wherever the device is.
	if (eventId !== undefined) return eventObject(env, eventId, Boolean(eventMatch?.[1])).fetch(request);
	return env.ROOMS.get(env.ROOMS.idFromName(roomId as string) as never).fetch(marked(request, false));
}

/** Each connection can hand out TURN credentials or join an event, so cap how often one address can open them. */
async function overLimit(request: Request, env: RoomRouterEnv): Promise<boolean> {
	if (!env.ROOM_LIMITER) return false;
	const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
	return !(await env.ROOM_LIMITER.limit({ key: ip })).success;
}

/**
 * GET /ws/near: join the neighbourhood of the network this connection comes from. It is an
 * ordinary Room Durable Object, named "near:<HMAC of the network>" and told it is Nearby (so it
 * hands out no TURN credentials). The address itself goes no further than this function.
 */
async function openNearby(request: Request, env: RoomRouterEnv, deps: RouterDeps, originOk: boolean): Promise<Response> {
	const isWebSocket = request.headers.get("Upgrade")?.toLowerCase() === "websocket";
	if (!originOk) return isWebSocket ? deps.refuseSocket(CLOSE_NOT_ALLOWED, "not allowed from this site") : new Response("Forbidden", { status: 403 });
	if (!isWebSocket) return new Response("Expected a WebSocket", { status: 426 });
	if (await overLimit(request, env)) return deps.refuseSocket(CLOSE_TOO_MANY, "too many connections; try again in a minute");
	const salt = env.NEAR_SALT || (LOCALHOST.has(new URL(request.url).hostname) ? LOCAL_NEAR_SALT : "");
	if (!salt) return deps.refuseSocket(CLOSE_NOT_ALLOWED, "Nearby isn't set up here");
	const network = networkOf(request.headers.get("CF-Connecting-IP") ?? "");
	if (!network) return deps.refuseSocket(CLOSE_NOT_ALLOWED, "Nearby can't tell which network you're on");
	const id = await neighbourhoodId(network, salt);
	return env.ROOMS.get(env.ROOMS.idFromName(`near:${id}`) as never).fetch(marked(request, true));
}

/** The request with the Nearby mark set (from this router) or removed (whatever a browser sent). */
function marked(request: Request, near: boolean): Request {
	if (!near && !request.headers.has(NEAR_MARK)) return request;
	const headers = new Headers(request.headers);
	if (near) headers.set(NEAR_MARK, "1");
	else headers.delete(NEAR_MARK);
	return new Request(request, { headers });
}

/** The event's Durable Object. Named events have their own ("named:<id>"), apart from random ones. */
function eventObject(env: RoomRouterEnv, eventId: string, named: boolean) {
	return env.EVENTS.get(env.EVENTS.idFromName(named ? `named:${eventId}` : eventId) as never);
}

/**
 * POST /api/events {hostHash, eventId?}: make a new event and return its id. The
 * browser keeps the key and the host token; the event only gets the token's hash.
 * A named event brings its own id (the hash of its name, shared/phrase.ts); if a
 * live event already has it, the answer is 409. Without one, the id is random.
 */
async function createEvent(request: Request, env: RoomRouterEnv, deps: RouterDeps): Promise<Response> {
	if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
	// Without a Turnstile secret, refuse rather than let bots in, except when developing locally.
	const local = LOCALHOST.has(new URL(request.url).hostname);
	if (!env.TURNSTILE_SECRET && !local) return new Response("Creating events isn't set up here", { status: 503 });
	const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
	if (env.EVENT_LIMITER && !(await env.EVENT_LIMITER.limit({ key: ip })).success) {
		return new Response("Too many events. Try again in a minute.", { status: 429 });
	}
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		body = null;
	}
	const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
	const { hostHash, eventId: chosenId } = fields;
	if (typeof hostHash !== "string" || !HOST_HASH.test(hostHash)) return new Response("Bad request", { status: 400 });
	if (chosenId !== undefined && (typeof chosenId !== "string" || !isEventId(chosenId))) return new Response("Bad request", { status: 400 });
	const { keyCheck } = fields;
	if (keyCheck !== undefined && !isKeyCheck(keyCheck)) return new Response("Bad request", { status: 400 });
	if (env.TURNSTILE_SECRET) {
		const token = fields.turnstileToken;
		if (typeof token !== "string" || !token || token.length > 2048) return new Response("Bot check failed", { status: 403 });
		if (!(await deps.verifyTurnstile(token, env.TURNSTILE_SECRET, ip))) return new Response("Bot check failed", { status: 403 });
	}

	// A chosen id only ever goes to a named event's Durable Object, never a random one's.
	const named = typeof chosenId === "string";
	const eventId = named ? chosenId : newEventId();
	const created = await eventObject(env, eventId, named).fetch(
		new Request("https://event.internal/create", { method: "POST", body: JSON.stringify({ eventId, hostHash, ...(named ? { named } : {}), ...(keyCheck !== undefined ? { keyCheck } : {}) }) }),
	);
	if (created.status === 409) return new Response("Name in use", { status: 409 });
	if (created.status !== 201) return new Response("Could not create the event", { status: 500 });
	return Response.json({ eventId }, { status: 201 });
}

/** GET /api/config: public settings the app needs. Never secrets. */
function publicConfig(env: RoomRouterEnv): Response {
	return Response.json(
		{ reportEmail: env.REPORT_EMAIL || null, turnstileSiteKey: env.TURNSTILE_SITE_KEY || null },
		{ headers: { "Cache-Control": "no-store" } },
	);
}

/** POST /api/admin/events/[n/]<id>/delete with the admin token: delete an event now (abuse reports), and for good: its id is never free again. */
async function takedown(request: Request, env: RoomRouterEnv, eventId: string, named: boolean): Promise<Response> {
	if (!env.ADMIN_TOKEN) return new Response("Not found", { status: 404 });
	const given = request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
	if (!(await sameSecret(given, env.ADMIN_TOKEN))) return new Response("Forbidden", { status: 403 });
	if (!isEventId(eventId)) return new Response("Unknown event", { status: 400 });
	const done = await eventObject(env, eventId, named).fetch(new Request("https://event.internal/takedown", { method: "POST" }));
	return new Response(done.ok ? "Deleted" : "Unknown event", { status: done.ok ? 200 : 404 });
}

/** Compare secrets without leaking, through timing, how much of a guess was right. */
async function sameSecret(a: string, b: string): Promise<boolean> {
	const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
	const [x, y] = await Promise.all([digest(a), digest(b)]);
	let diff = 0;
	for (let i = 0; i < x.length; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
	return diff === 0;
}

function allowedOrigins(env: RoomRouterEnv): Set<string> {
	return new Set(
		env.ALLOWED_ORIGINS.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
	);
}
