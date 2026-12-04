import { describe, expect, it } from "vitest";
import { hashToken, newSecret } from "../shared/eventIds";
import { encryptedSize, PART_BYTES } from "../shared/eventFiles";
import { type EventMeta, newEvent } from "./eventLogic";
import { checkPart, checkUpload, downloadable, finishFile, startFile, type FileStore, type StoredFile } from "./eventFiles";
import { planLimits } from "../shared/plans";

const HOST = newSecret();
const MB = 1024 * 1024;

async function setup() {
	let meta: EventMeta | undefined = newEvent(await hashToken(HOST), 0);
	const files = new Map<string, StoredFile>();
	const store: FileStore = {
		getMeta: () => meta,
		getFile: (id) => files.get(id),
		putFile: (id, file) => void files.set(id, file),
		listFiles: () => [...files.values()],
	};
	return { store, files, setMeta: (m: EventMeta | undefined) => (meta = m) };
}

describe("starting an upload", () => {
	it("lets the host reserve space for a file", async () => {
		const { store, files } = await setup();
		const fileId = crypto.randomUUID();

		const result = await startFile(store, { hostToken: HOST, fileId, size: encryptedSize(5 * MB) }, 1000);

		expect(result).toEqual({ ok: true });
		expect(files.get(fileId)).toEqual({ size: encryptedSize(5 * MB), uploadId: null, done: false });
	});

	it("refuses anyone without the host token", async () => {
		const { store } = await setup();
		const result = await startFile(store, { hostToken: newSecret(), fileId: crypto.randomUUID(), size: 100 }, 0);
		expect(result).toEqual({ ok: false, status: 403 });
	});

	it("refuses files over the plan's file size, and past the event's total", async () => {
		const { store } = await setup();
		const { maxFileSize, maxEventStorage } = planLimits("free");

		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: encryptedSize(maxFileSize) + 1 }, 0)).toEqual({
			ok: false,
			status: 413,
		});
		const filesThatFit = Math.floor(maxEventStorage / maxFileSize);
		for (let i = 0; i < filesThatFit; i++) {
			expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: encryptedSize(maxFileSize) }, 0)).toEqual({ ok: true });
		}
		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: encryptedSize(1 * MB) }, 0)).toEqual({
			ok: false,
			status: 507,
		});
	});

	it("refuses a file id that is taken or isn't a UUID, and events that are gone", async () => {
		const { store, setMeta } = await setup();
		const fileId = crypto.randomUUID();
		await startFile(store, { hostToken: HOST, fileId, size: 100 }, 0);

		expect(await startFile(store, { hostToken: HOST, fileId, size: 100 }, 0)).toEqual({ ok: false, status: 409 });
		expect(await startFile(store, { hostToken: HOST, fileId: "../../x", size: 100 }, 0)).toEqual({ ok: false, status: 400 });
		const expiresAt = (store.getMeta() as EventMeta).expiresAt;
		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: 100 }, expiresAt)).toEqual({ ok: false, status: 410 });
		setMeta(undefined);
		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: 100 }, 0)).toEqual({ ok: false, status: 404 });
	});
});

describe("uploading parts", () => {
	async function started(size: number) {
		const s = await setup();
		const fileId = crypto.randomUUID();
		await startFile(s.store, { hostToken: HOST, fileId, size }, 0);
		return { ...s, fileId };
	}

	it("accepts full-size parts and an exactly-sized last part", async () => {
		const size = PART_BYTES * 2 + 123;
		const { store, fileId } = await started(size);

		expect(await checkPart(store, { hostToken: HOST, fileId, part: 1, length: PART_BYTES }, 0)).toEqual({ ok: true });
		expect(await checkPart(store, { hostToken: HOST, fileId, part: 3, length: 123 }, 0)).toEqual({ ok: true });
	});

	it("refuses wrong sizes, part numbers past the end, and other people", async () => {
		const { store, fileId } = await started(PART_BYTES + 10);

		expect(await checkPart(store, { hostToken: HOST, fileId, part: 1, length: PART_BYTES - 1 }, 0)).toEqual({ ok: false, status: 400 });
		expect(await checkPart(store, { hostToken: HOST, fileId, part: 2, length: 11 }, 0)).toEqual({ ok: false, status: 400 });
		expect(await checkPart(store, { hostToken: HOST, fileId, part: 3, length: 10 }, 0)).toEqual({ ok: false, status: 400 });
		expect(await checkPart(store, { hostToken: HOST, fileId, part: 0, length: 10 }, 0)).toEqual({ ok: false, status: 400 });
		expect(await checkPart(store, { hostToken: newSecret(), fileId, part: 2, length: 10 }, 0)).toEqual({ ok: false, status: 403 });
		expect(await checkPart(store, { hostToken: HOST, fileId: crypto.randomUUID(), part: 1, length: 10 }, 0)).toEqual({ ok: false, status: 404 });
	});
});

describe("finishing and downloading", () => {
	it("marks the file done only if R2 has exactly the reserved size, then allows downloads", async () => {
		const { store, files } = await setup();
		const fileId = crypto.randomUUID();
		await startFile(store, { hostToken: HOST, fileId, size: 500 }, 0);

		expect(downloadable(store, fileId, 0)).toBe(false);
		expect(await finishFile(store, { hostToken: HOST, fileId, actualSize: 501 }, 0)).toEqual({ ok: false, status: 400 });
		expect(await finishFile(store, { hostToken: HOST, fileId, actualSize: 500 }, 0)).toEqual({ ok: true });

		expect(files.get(fileId)?.done).toBe(true);
		expect(downloadable(store, fileId, 0)).toBe(true);
	});

	it("doesn't allow downloads once the event has expired", async () => {
		const { store } = await setup();
		const fileId = crypto.randomUUID();
		await startFile(store, { hostToken: HOST, fileId, size: 500 }, 0);
		await finishFile(store, { hostToken: HOST, fileId, actualSize: 500 }, 0);

		expect(downloadable(store, fileId, (store.getMeta() as EventMeta).expiresAt)).toBe(false);
	});
});

describe("checkUpload (before completing in R2)", () => {
	it("is ok only for the host, for a started file that isn't finished", async () => {
		const { store, files } = await setup();
		const fileId = crypto.randomUUID();
		await startFile(store, { hostToken: HOST, fileId, size: 500 }, 0);
		files.set(fileId, { size: 500, uploadId: "u1", done: false });

		expect(await checkUpload(store, { hostToken: HOST, fileId }, 0)).toEqual({ ok: true });
		expect(await checkUpload(store, { hostToken: newSecret(), fileId }, 0)).toEqual({ ok: false, status: 403 });
		expect(await checkUpload(store, { hostToken: HOST, fileId: crypto.randomUUID() }, 0)).toEqual({ ok: false, status: 404 });
		files.set(fileId, { size: 500, uploadId: "u1", done: true });
		expect(await checkUpload(store, { hostToken: HOST, fileId }, 0)).toEqual({ ok: false, status: 404 });
	});
});

describe("file limits at their exact boundaries", () => {
	const { maxFileSize, maxEventLifetime } = planLimits("free");

	it("takes a file of exactly the plan's size, and not one byte more", async () => {
		const { store } = await setup();
		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: encryptedSize(maxFileSize) }, 0)).toEqual({ ok: true });
		expect(await startFile(store, { hostToken: HOST, fileId: crypto.randomUUID(), size: encryptedSize(maxFileSize + 1) }, 0)).toEqual({
			ok: false,
			status: 413,
		});
	});

	it("serves downloads until the last millisecond before expiry", async () => {
		const { store, files } = await setup();
		const fileId = crypto.randomUUID();
		files.set(fileId, { size: 100, uploadId: "u", done: true });

		expect(downloadable(store, fileId, maxEventLifetime - 1)).toBe(true);
		expect(downloadable(store, fileId, maxEventLifetime)).toBe(false);
	});
});
