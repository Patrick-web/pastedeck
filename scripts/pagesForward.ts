/**
 * pastedeck.pages.dev serves the app itself (the Pages project builds `main`), and its
 * Functions (functions/ws, functions/api) pass rooms, events and the API to the Worker
 * through the service binding PASTEDECK, set on the Pages project.
 *
 * The request goes through unchanged: the Worker sees pages.dev as both the page's origin
 * and the request's, so its origin check passes as it does for pages it serves itself, and
 * CF-Connecting-IP still names the visitor for the rate limits. WebSocket upgrades pass
 * through the same way.
 */
export interface ForwardEnv {
	PASTEDECK?: { fetch(request: Request): Promise<Response> };
}

export async function forward({ request, env }: { request: Request; env: ForwardEnv }): Promise<Response> {
	if (!env.PASTEDECK) return new Response("Rooms aren't set up on this address", { status: 503 });
	return env.PASTEDECK.fetch(request);
}
