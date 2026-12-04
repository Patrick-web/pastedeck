/**
 * Sharing into Paste Deck from other apps (manifest share_target, Android and desktop Chromium).
 *
 * The system POSTs the shared text and files to /share. The service worker reads them
 * (readShareForm), keeps them in a cache on this device for a moment (storeShare) and sends
 * the window to /?share=<id>; the app takes them (takeShare), which deletes them, and puts
 * them in the composer. Nothing goes to the server, and nothing is sent until the person
 * presses Send.
 */
export interface Shared {
	text: string;
	files: File[];
}

export const MAX_SHARED_FILES = 20;
export const MAX_SHARED_TEXT = 100_000;
export const SHARE_CACHE = "pd-share";

const field = (form: FormData, name: string): string => {
	const value = form.get(name);
	return typeof value === "string" ? value.trim() : "";
};

/** Text, link and title as one text: the link added unless the text already has it, the title only alone. */
export function sharedText({ title, text, url }: { title: string; text: string; url: string }): string {
	const parts = [text];
	if (url && !text.includes(url)) parts.push(url);
	const joined = parts.filter(Boolean).join("\n");
	return joined || title;
}

/** What another app shared, checked: strings and files only, capped. */
export function readShareForm(form: FormData): Shared {
	const text = sharedText({ title: field(form, "title"), text: field(form, "text"), url: field(form, "url") }).slice(0, MAX_SHARED_TEXT);
	const files = form.getAll("files").filter((f): f is File => typeof f !== "string" && typeof (f as File).name === "string").slice(0, MAX_SHARED_FILES);
	return { text, files };
}

/** The parts of CacheStorage used here (the service worker's and the page's are the same). */
export interface CacheStorageLike {
	open(name: string): Promise<{ put(key: string, value: Response): Promise<void>; match(key: string): Promise<Response | undefined> }>;
	delete(name: string): Promise<boolean>;
}

interface Meta {
	text: string;
	files: { name: string; type: string }[];
}

const metaKey = (id: string) => `/__share/${encodeURIComponent(id)}/meta`;
const fileKey = (id: string, i: number) => `/__share/${encodeURIComponent(id)}/${i}`;

export async function storeShare(caches: CacheStorageLike, id: string, shared: Shared): Promise<void> {
	const cache = await caches.open(SHARE_CACHE);
	await Promise.all(shared.files.map((file, i) => cache.put(fileKey(id, i), new Response(file))));
	const meta: Meta = { text: shared.text, files: shared.files.map((f) => ({ name: f.name, type: f.type })) };
	await cache.put(metaKey(id), new Response(JSON.stringify(meta)));
}

/** The share with this id, once: everything shared is deleted from the device as it is taken. */
export async function takeShare(caches: CacheStorageLike, id: string): Promise<Shared | null> {
	try {
		const cache = await caches.open(SHARE_CACHE);
		const metaResponse = await cache.match(metaKey(id));
		if (!metaResponse) return null;
		const meta = (await metaResponse.json()) as Meta;
		const files: File[] = [];
		for (const [i, info] of meta.files.entries()) {
			const body = await cache.match(fileKey(id, i));
			if (body) files.push(new File([await body.blob()], info.name, { type: info.type }));
		}
		return { text: typeof meta.text === "string" ? meta.text : "", files };
	} catch {
		return null;
	} finally {
		await caches.delete(SHARE_CACHE).catch(() => false);
	}
}
