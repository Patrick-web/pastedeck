/** A stand-in for the event file API (worker/event.ts), keeping files in memory. */
export function fakeFileServer() {
	const files = new Map<string, { parts: Map<number, Uint8Array>; done: boolean }>();
	const calls: string[] = [];
	let refuseWith = 0;

	const fetcher = async (path: string, init: RequestInit = {}): Promise<Response> => {
		const method = init.method ?? "GET";
		calls.push(`${method} ${path}`);
		const match = /^\/api\/events\/(?:n\/)?[^/]+\/files(?:\/([^/]+)(?:\/(?:parts\/(\d+)|(complete)))?)?$/.exec(path);
		if (!match) return new Response(null, { status: 404 });
		const [, fileId, part, complete] = match;
		if (method !== "GET" && refuseWith) return new Response(null, { status: refuseWith });
		if (method === "POST" && !fileId) {
			const body = JSON.parse(String(init.body)) as { fileId: string };
			files.set(body.fileId, { parts: new Map(), done: false });
			return new Response(null, { status: 201 });
		}
		const file = fileId ? files.get(fileId) : undefined;
		if (!file) return new Response(null, { status: 404 });
		if (method === "PUT" && part) {
			file.parts.set(Number(part), new Uint8Array(init.body as Uint8Array));
			return new Response(null, { status: 200 });
		}
		if (method === "POST" && complete) {
			file.done = true;
			return new Response(null, { status: 200 });
		}
		const ordered = [...file.parts.entries()].sort(([a], [b]) => a - b).map(([, bytes]) => bytes);
		const body = new Uint8Array(ordered.reduce((n, bytes) => n + bytes.length, 0));
		let at = 0;
		for (const bytes of ordered) {
			body.set(bytes, at);
			at += bytes.length;
		}
		return new Response(body);
	};

	return {
		fetcher,
		calls,
		/** Answer every upload request with this status (403 by default). */
		refuseUploads: (status = 403) => (refuseWith = status),
	};
}
