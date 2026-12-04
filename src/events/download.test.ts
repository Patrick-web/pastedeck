import { describe, expect, it } from "vitest";
import { newEventId, newSecret } from "../../shared/eventIds";
import { importEventKey } from "./crypto";
import { downloadEventFile } from "./download";
import { encryptFileParts, newFileSecrets } from "./fileCrypto";

const eventId = newEventId();

/** An encrypted 3000-byte file, as the event would serve it. */
async function sealedFile() {
	const key = await importEventKey(newSecret());
	const data = new Uint8Array(3000).map((_, i) => i % 251);
	const file = { ...newFileSecrets(), size: data.length };
	const parts: Uint8Array[] = [];
	for await (const part of encryptFileParts(key, file, data)) parts.push(part);
	const sealed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
	parts.reduce((at, p) => (sealed.set(p, at), at + p.length), 0);
	return { key, file, data, sealed };
}

const serve = (body: Uint8Array | null, status = 200) => async () => new Response(body ? new Uint8Array(body) : null, { status });

describe("downloadEventFile", () => {
	it("downloads and decrypts the file", async () => {
		const { key, file, data, sealed } = await sealedFile();

		const result = await downloadEventFile({ eventId, key, file, fetcher: serve(sealed) });

		expect(result).toEqual({ ok: true, bytes: data });
	});

	it.each([404, 410])("says the file is gone when the event answers %i", async (status) => {
		const { key, file } = await sealedFile();

		expect(await downloadEventFile({ eventId, key, file, fetcher: serve(null, status) })).toEqual({ ok: false, error: "gone" });
	});

	it("stops when cancelled, part way through, and says so", async () => {
		const { key, file, sealed } = await sealedFile();
		const controller = new AbortController();
		// Serve the first half, then hang, as a slow connection would.
		const slow = async () =>
			new Response(
				new ReadableStream<Uint8Array>({
					start(c) {
						c.enqueue(sealed.slice(0, 1000));
					},
				}),
			);

		const result = downloadEventFile({ eventId, key, file, fetcher: slow, signal: controller.signal }, () => {});
		await new Promise((r) => setTimeout(r, 10));
		controller.abort();

		expect(await result).toEqual({ ok: false, error: "cancelled" });
	});

	it("says the network failed when the request fails or the server has trouble", async () => {
		const { key, file } = await sealedFile();
		const offline = async (): Promise<Response> => {
			throw new TypeError("Failed to fetch");
		};

		expect(await downloadEventFile({ eventId, key, file, fetcher: offline })).toEqual({ ok: false, error: "network" });
		expect(await downloadEventFile({ eventId, key, file, fetcher: serve(null, 503) })).toEqual({ ok: false, error: "network" });
	});

	it("says the file is damaged when it was changed or is the wrong size", async () => {
		const { key, file, sealed } = await sealedFile();
		const changed = sealed.slice();
		changed[10] = (changed[10] ?? 0) ^ 1;

		expect(await downloadEventFile({ eventId, key, file, fetcher: serve(changed) })).toEqual({ ok: false, error: "damaged" });
		expect(await downloadEventFile({ eventId, key, file, fetcher: serve(sealed.slice(0, -5)) })).toEqual({ ok: false, error: "damaged" });
	});
});
