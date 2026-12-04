import { isRoomCode } from "../shared/roomCode";

/**
 * The parts of the Worker's environment that routing needs. Kept minimal so
 * it can be tested with plain objects; the real bindings satisfy it.
 */
export interface RoomRouterEnv {
	/** Comma-separated origins allowed to open a room WebSocket. */
	ALLOWED_ORIGINS: string;
	/** Cloudflare rate limiter for room connections, keyed by IP address. Optional. */
	ROOM_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
	ROOMS: {
		idFromName(name: string): unknown;
		get(id: never): { fetch(request: Request): Promise<Response> };
	};
	ASSETS: { fetch(request: Request): Promise<Response> };
}

const ROOM_PATH = /^\/ws\/([^/]+)$/;

/**
 * Route a request. `/ws/<room-code>` opens a WebSocket to that room's Durable
 * Object; everything else is the app's static files.
 */
export async function handleRequest(request: Request, env: RoomRouterEnv): Promise<Response> {
	const url = new URL(request.url);
	if (!url.pathname.startsWith("/ws/")) return env.ASSETS.fetch(request);

	const code = ROOM_PATH.exec(url.pathname)?.[1];
	if (!code || !isRoomCode(code)) return new Response("Unknown room code", { status: 400 });

	// Browsers don't apply CORS to WebSockets, so check the page's origin here.
	// Pages this Worker serves itself are always allowed; ALLOWED_ORIGINS adds others (the Vite dev server).
	const origin = request.headers.get("Origin");
	if (!origin || (origin !== url.origin && !allowedOrigins(env).has(origin))) {
		return new Response("Forbidden", { status: 403 });
	}

	if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
		return new Response("Expected a WebSocket", { status: 426 });
	}

	// Each room connection can hand out TURN credentials, so cap how often one address can open them.
	if (env.ROOM_LIMITER) {
		const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
		const { success } = await env.ROOM_LIMITER.limit({ key: ip });
		if (!success) return new Response("Too many connections. Try again in a minute.", { status: 429 });
	}

	// The same code always reaches the same Durable Object, wherever the device is.
	const room = env.ROOMS.get(env.ROOMS.idFromName(code) as never);
	return room.fetch(request);
}

function allowedOrigins(env: RoomRouterEnv): Set<string> {
	return new Set(
		env.ALLOWED_ORIGINS.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
	);
}
