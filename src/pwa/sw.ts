/// <reference lib="webworker" />
/**
 * Paste Deck's service worker: the app opens at once and works offline, updates wait for the
 * person to choose Reload, and other apps can share into it. It keeps only the app's own
 * files (and a share, for the moment between the share sheet and the app taking it). It never
 * touches rooms, events, the API or other sites (swRoutes.ts), so no paste passes through it.
 *
 * Built on its own by scripts/serviceWorker.ts, which fills in the two constants below.
 */
import { readShareForm, storeShare } from "./share";
import { routeFor, shareAllowed } from "./swRoutes";

declare const self: ServiceWorkerGlobalScope;
/** Every file of this build to keep on the device, from the bundle. */
declare const __PD_PRECACHE__: string[];
/** Changes with every build, so each version gets its own cache. */
declare const __PD_VERSION__: string;

const CACHE = `pd-app-${__PD_VERSION__}`;
/** The app's page: every route is the same single-page app. */
const PAGE = "/";

self.addEventListener("install", (event) => {
	event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([PAGE, ...__PD_PRECACHE__])));
	// No skipWaiting here: a new version waits until the person picks Reload (or every tab closes).
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			const names = await caches.keys();
			await Promise.all(names.filter((n) => n.startsWith("pd-app-") && n !== CACHE).map((n) => caches.delete(n)));
			// Start the page's network request while the worker wakes up.
			await self.registration.navigationPreload?.enable();
			await self.clients.claim();
		})(),
	);
});

self.addEventListener("message", (event) => {
	if (event.data === "skip-waiting") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
	const route = routeFor(event.request, self.location.origin);
	if (route === "share") event.respondWith(takeShare(event.request));
	else if (route === "page") event.respondWith(page(event));
	else if (route === "file") event.respondWith(file(event.request));
});

/** Network first, so a new version shows at once; the saved page when offline. */
async function page(event: FetchEvent): Promise<Response> {
	const cache = await caches.open(CACHE);
	try {
		const preloaded = (await event.preloadResponse) as Response | undefined;
		const response = preloaded ?? (await fetch(event.request));
		const path = new URL(event.request.url).pathname;
		if (response.ok && path === PAGE) await cache.put(PAGE, response.clone());
		return response;
	} catch {
		return (await cache.match(event.request, { ignoreSearch: true })) ?? (await cache.match(PAGE)) ?? Response.error();
	}
}

/** The app's own files: from the device, else the network (and kept for next time). */
async function file(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	const saved = await cache.match(request);
	if (saved) return saved;
	const response = await fetch(request);
	if (response.ok && new URL(request.url).pathname.startsWith("/assets/")) await cache.put(request, response.clone());
	return response;
}

/** Another app shared something: keep it on the device for the app to take, and open the app. */
async function takeShare(request: Request): Promise<Response> {
	if (!shareAllowed(request.headers)) return Response.redirect("/?share=failed", 303);
	try {
		const id = crypto.randomUUID();
		await storeShare(caches, id, readShareForm(await request.formData()));
		return Response.redirect(`/?share=${id}`, 303);
	} catch {
		return Response.redirect("/?share=failed", 303);
	}
}
