import { isEventId, newEventId } from "../shared/eventIds";
import { isRoomCode } from "../shared/roomCode";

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
}

const ROOM_PATH = /^\/ws\/([^/]+)$/;
const EVENT_PATH = /^\/ws\/event\/([^/]+)$/;
const HOST_HASH = /^[0-9a-f]{64}$/;
/** Event file routes, handled by the event's Durable Object. Only these method/path pairs are forwarded. */
const FILE_ID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const EVENT_FILE_ROUTES: ReadonlyArray<[string, RegExp]> = [
	["POST", /^\/api\/events\/([^/]+)\/files$/],
	["PUT", new RegExp(`^/api/events/([^/]+)/files/${FILE_ID}/parts/[1-9]\\d{0,4}$`)],
	["POST", new RegExp(`^/api/events/([^/]+)/files/${FILE_ID}/complete$`)],
	["GET", new RegExp(`^/api/events/([^/]+)/files/${FILE_ID}$`)],
];

/**
 * Route a request:
 * - `POST /api/events` creates an event;
 * - `/api/events/<id>/files/...` uploads and downloads that event's encrypted files;
 * - `/ws/event/<id>` opens a WebSocket to that event's Durable Object;
 * - `/ws/<room-code>` opens a WebSocket to that room's Durable Object;
 * - everything else is the app's static files.
 */
export async function handleRequest(request: Request, env: RoomRouterEnv): Promise<Response> {
	const url = new URL(request.url);
	const isApi = url.pathname.startsWith("/api/");
	if (!isApi && !url.pathname.startsWith("/ws/")) return env.ASSETS.fetch(request);

	// Browsers don't apply CORS to WebSockets, and the API is only for this app, so check the page's origin.
	// Pages this Worker serves itself are always allowed; ALLOWED_ORIGINS adds others (the Vite dev server).
	const origin = request.headers.get("Origin");
	const originOk = origin !== null && (origin === url.origin || allowedOrigins(env).has(origin));

	if (isApi) {
		// Downloads are plain GETs, which pages don't send an Origin with; the files are encrypted anyway.
		if (!originOk && request.method !== "GET") return new Response("Forbidden", { status: 403 });
		if (url.pathname === "/api/events") return originOk ? createEvent(request, env) : new Response("Forbidden", { status: 403 });
		for (const [method, route] of EVENT_FILE_ROUTES) {
			const eventId = request.method === method ? route.exec(url.pathname)?.[1] : undefined;
			if (eventId === undefined) continue;
			if (!isEventId(eventId)) return new Response("Unknown event", { status: 400 });
			const event = env.EVENTS.get(env.EVENTS.idFromName(eventId) as never);
			return event.fetch(request);
		}
		return new Response("Not found", { status: 404 });
	}

	const eventId = EVENT_PATH.exec(url.pathname)?.[1];
	const code = eventId === undefined ? ROOM_PATH.exec(url.pathname)?.[1] : undefined;
	if (eventId !== undefined ? !isEventId(eventId) : !code || !isRoomCode(code)) {
		return new Response(eventId !== undefined ? "Unknown event" : "Unknown room code", { status: 400 });
	}
	if (!originOk) return new Response("Forbidden", { status: 403 });

	if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
		return new Response("Expected a WebSocket", { status: 426 });
	}

	// Each connection can hand out TURN credentials or join an event, so cap how often one address can open them.
	if (env.ROOM_LIMITER) {
		const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
		const { success } = await env.ROOM_LIMITER.limit({ key: ip });
		if (!success) return new Response("Too many connections. Try again in a minute.", { status: 429 });
	}

	// The same code or id always reaches the same Durable Object, wherever the device is.
	const namespace = eventId !== undefined ? env.EVENTS : env.ROOMS;
	const target = namespace.get(namespace.idFromName((eventId ?? code) as string) as never);
	return target.fetch(request);
}

/**
 * POST /api/events {hostHash}: make a new event and return its id. The
 * browser keeps the key and the host token; the event only gets the token's hash.
 */
async function createEvent(request: Request, env: RoomRouterEnv): Promise<Response> {
	if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		body = null;
	}
	const hostHash = typeof body === "object" && body !== null ? (body as Record<string, unknown>).hostHash : undefined;
	if (typeof hostHash !== "string" || !HOST_HASH.test(hostHash)) return new Response("Bad request", { status: 400 });

	const eventId = newEventId();
	const event = env.EVENTS.get(env.EVENTS.idFromName(eventId) as never);
	const created = await event.fetch(
		new Request("https://event.internal/create", { method: "POST", body: JSON.stringify({ eventId, hostHash }) }),
	);
	if (created.status !== 201) return new Response("Could not create the event", { status: 500 });
	return Response.json({ eventId }, { status: 201 });
}

function allowedOrigins(env: RoomRouterEnv): Set<string> {
	return new Set(
		env.ALLOWED_ORIGINS.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
	);
}
