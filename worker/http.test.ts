import { describe, expect, it } from "vitest";
import { handleRequest, type RoomRouterEnv } from "./http";

const CODE = "abandon-ability-able-about";

function fakeEnv(allowed = "https://pastedeck.example,http://localhost:5173", limit = Infinity) {
	const roomsAsked: string[] = [];
	const limiterKeys: string[] = [];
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
		ASSETS: { fetch: async () => new Response("static asset") },
	};
	return { env, roomsAsked, limiterKeys };
}

function wsRequest(path: string, headers: Record<string, string> = {}) {
	return new Request(`https://pastedeck.example${path}`, {
		headers: { Upgrade: "websocket", Origin: "https://pastedeck.example", ...headers },
	});
}

describe("handleRequest", () => {
	it("sends a WebSocket for a room to that room's Durable Object", async () => {
		const { env, roomsAsked } = fakeEnv();

		const response = await handleRequest(wsRequest(`/ws/${CODE}`), env);

		expect(await response.text()).toBe(`room ${CODE}`);
		expect(roomsAsked).toEqual([CODE]);
	});

	it("refuses other sites", async () => {
		const { env, roomsAsked } = fakeEnv();

		const response = await handleRequest(wsRequest(`/ws/${CODE}`, { Origin: "https://evil.example" }), env);

		expect(response.status).toBe(403);
		expect(roomsAsked).toEqual([]);
	});

	it("refuses connections without an Origin", async () => {
		const { env } = fakeEnv();
		const request = new Request(`https://pastedeck.example/ws/${CODE}`, { headers: { Upgrade: "websocket" } });

		expect((await handleRequest(request, env)).status).toBe(403);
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

	it("refuses room codes that aren't four words from the list", async () => {
		const { env, roomsAsked } = fakeEnv();

		for (const path of ["/ws/abc", "/ws/Abandon-ability-able-about", `/ws/${CODE}/x`, "/ws/"]) {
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

		const statuses = [];
		for (const ip of ["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]) statuses.push((await handleRequest(from(ip), env)).status);

		expect(statuses).toEqual([200, 200, 429, 200]);
		expect(roomsAsked).toHaveLength(3);
		expect(limiterKeys).toEqual(["1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2"]);
	});

	it("doesn't count requests it refuses anyway", async () => {
		const { env, limiterKeys } = fakeEnv();

		await handleRequest(wsRequest("/ws/abc"), env);
		await handleRequest(wsRequest(`/ws/${CODE}`, { Origin: "https://evil.example" }), env);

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
