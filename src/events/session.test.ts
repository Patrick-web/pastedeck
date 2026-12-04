import { beforeEach, describe, expect, it, vi } from "vitest";
import { newEventId, newSecret } from "../../shared/eventIds";
import { MAX_ITEM_DATA } from "../../shared/eventMessages";
import { planLimits } from "../../shared/plans";
import { type FilePaste, isFilePaste, type Paste } from "../pastes/types";
import { FakeSocket } from "../test/roomSocket";
import { fakeFileServer } from "../test/eventFiles";
import { decryptJson, encryptJson, importEventKey, makeKeyCheck } from "./crypto";
import { createEventSession } from "./session";

const link = { eventId: newEventId(), key: newSecret(), hostToken: newSecret() };
let sockets: FakeSocket[];
let received: Paste[];
/** When each received post was made, by paste id. */
let times: Map<string, number | undefined>;
let server: ReturnType<typeof fakeFileServer>;
const socket = () => sockets.at(-1) as FakeSocket;
const say = (message: object) => socket().receive(JSON.stringify(message));

function open(host = true, files: "stored" | "live" = "stored", name?: string, keyCheck?: string) {
	const session = createEventSession({
		url: "ws://x/ws/event/abc",
		link: { ...(host ? link : { eventId: link.eventId, key: link.key }), ...(name ? { name } : {}) },
		maxBytes: 1_000_000,
		onPaste: (paste, at) => {
			received.push(paste);
			times.set(paste.id, at);
		},
		fetcher: server.fetcher,
		openSocket: (url) => {
			const s = new FakeSocket(url);
			// Like the event: every accepted post goes back to everyone, the host included.
			s.onSend = (m) => {
				if (m.type === "post") queueMicrotask(() => s.receive(JSON.stringify({ type: "item", item: { ...(m.item as object), at: 1 } })));
			};
			sockets.push(s);
			return s;
		},
		frameGapMs: 0,
	});
	socket().open();
	say({ type: "welcome", host, state: "live", expiresAt: 1, attendees: 0, files, ...(keyCheck ? { keyCheck } : {}) });
	return session;
}

const text = (text_content: string): Paste => ({ id: crypto.randomUUID(), paste_type: "text", text_content, live_paste: true });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
	sockets = [];
	received = [];
	times = new Map();
	server = fakeFileServer();
});

describe("event session", () => {
	it("posts a text paste encrypted with the event key", async () => {
		const session = open();
		const paste = text("slides: example.com/talk");

		expect(await session.send(paste)).toBe("sent");

		const posted = socket().sent.at(-1) as { type: string; item: { id: string; data: string } };
		expect(posted.type).toBe("post");
		expect(posted.item.id).toBe(paste.id);
		expect(posted.item.data).not.toContain("slides");
		const key = await importEventKey(link.key);
		expect(await decryptJson(key, posted.item.data)).toEqual({ paste_type: "text", text_content: "slides: example.com/talk" });
	});

	it("decrypts posts and shows them as pastes, checked like any incoming paste", async () => {
		open(false);
		const key = await importEventKey(link.key);
		const id = crypto.randomUUID();
		say({ type: "items", items: [{ id, data: await encryptJson(key, { paste_type: "code", text_content: "ls -la" }), at: 1 }] });
		await settle();

		expect(received).toEqual([{ id, paste_type: "code", text_content: "ls -la", live_paste: true }]);
	});

	it("passes on when the event got each post, for text and files alike", async () => {
		open(false);
		const key = await importEventKey(link.key);
		const id = crypto.randomUUID();
		say({ type: "items", items: [{ id, data: await encryptJson(key, { paste_type: "text", text_content: "hi" }), at: 1234 }] });
		await settle();

		expect(times.get(id)).toBe(1234);
	});

	it("drops posts it can't decrypt or that aren't valid pastes", async () => {
		open(false);
		const key = await importEventKey(link.key);
		const otherKey = await importEventKey(newSecret());
		say({
			type: "items",
			items: [
				{ id: crypto.randomUUID(), data: await encryptJson(otherKey, { paste_type: "text", text_content: "x" }), at: 1 },
				{ id: crypto.randomUUID(), data: await encryptJson(key, { paste_type: "text", text_content: "" }), at: 1 },
				{ id: crypto.randomUUID(), data: await encryptJson(key, { paste_type: "image", file_url: "https://evil" }), at: 1 },
			],
		});
		await settle();

		expect(received).toEqual([]);
	});

	it("keeps the order of posts even though decrypting is async", async () => {
		open(false);
		const key = await importEventKey(link.key);
		const items = await Promise.all(
			["one", "two", "three"].map(async (t) => ({ id: crypto.randomUUID(), data: await encryptJson(key, { paste_type: "text", text_content: t }), at: 1 })),
		);
		for (const item of items) say({ type: "item", item });
		await vi.waitFor(() => expect(received).toHaveLength(3));

		expect(received.map((p) => p.text_content)).toEqual(["one", "two", "three"]);
	});

	it("lets only the host send", async () => {
		const attendee = open(false);
		expect(attendee.connected).toBe(false);
		expect(await attendee.send(text("hi"))).toBe("not-connected");
	});

	it("says Sent only once the event has the post, and why not when it refuses", async () => {
		const host = open();
		socket().onSend = (m) => {
			if (m.type === "post") queueMicrotask(() => say({ type: "error", error: "event-ended" }));
		};

		expect(await host.send(text("too late"))).toBe("ended");
		expect(host.state.notice).toBe("");
	});

	it("knows at once when the link's key isn't the event's, before any post", async () => {
		const right = await makeKeyCheck(await importEventKey(link.key));
		const session = open(false, "stored", undefined, right);
		await settle();
		expect(session.wrongKey).toBe(false);

		const other = await makeKeyCheck(await importEventKey(newSecret()));
		const wrong = open(false, "stored", undefined, other);
		await settle();
		expect(wrong.wrongKey).toBe(true);
	});

	it("counts posts it can't open, so a link with the wrong key doesn't just look empty", async () => {
		const attendee = open(false);
		const otherKey = await importEventKey(newSecret());
		const items = await Promise.all(
			["one", "two"].map(async (t) => ({ id: crypto.randomUUID(), data: await encryptJson(otherKey, { paste_type: "text", text_content: t }), at: 1 })),
		);
		say({ type: "items", items });

		await vi.waitFor(() => expect(attendee.unreadable).toBe(2));
		expect(received).toEqual([]);
	});

	it("says too-big for a text that won't fit in one post", async () => {
		const session = open();
		expect(await session.send(text("x".repeat(MAX_ITEM_DATA)))).toBe("too-big");
	});

	it("says full once the event holds the plan's number of posts", async () => {
		const host = open();
		const key = await importEventKey(link.key);
		const data = await encryptJson(key, { paste_type: "text", text_content: "x" });
		const items = Array.from({ length: planLimits("free").maxPosts }, () => ({ id: crypto.randomUUID(), data, at: 1 }));
		say({ type: "items", items });
		// Let every post decrypt, so none spill into the next test.
		await vi.waitFor(() => expect(received).toHaveLength(items.length), { timeout: 10_000 });
		const before = socket().sent.length;

		expect(await host.send(text("one more"))).toBe("full");
		expect(socket().sent.length).toBe(before);
	}, 15_000);

	it("lets the host end and delete the event", () => {
		const host = open();
		expect(host.end()).toBe(true);
		expect(host.deleteEvent()).toBe(true);
		expect(socket().sent.slice(-2)).toEqual([{ type: "end" }, { type: "delete" }]);
	});

	it("forgets posted files once the event expires", async () => {
		const attendee = open(false);
		const key = await importEventKey(link.key);
		const meta = { paste_type: "file", file_name: "x.pdf", file_type: "application/pdf", file_size: 10, file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 10 } };
		say({ type: "item", item: { id: crypto.randomUUID(), data: await encryptJson(key, meta), at: 1 } });
		await settle();
		expect(attendee.files).toHaveLength(1);

		say({ type: "state", state: "expired", expiresAt: 1 });
		await settle();

		expect(attendee.files).toEqual([]);
	});

	describe("files", () => {
		const filePaste = (size: number, type: "image" | "file" = "file", mime = "application/pdf"): Paste => ({
			id: crypto.randomUUID(),
			paste_type: type,
			text_content: "talk.pdf",
			file_name: type === "image" ? "slide.png" : "talk.pdf",
			file_type: mime,
			file_size: size,
			file_buffer: new Uint8Array(size).map((_, i) => i % 251).buffer,
			live_paste: true,
		});

		/** Pass what the host posted to an attendee session, as the event would. */
		async function hostPosts(paste: Paste) {
			const host = open();
			const progress: number[] = [];
			expect(await host.send(paste, (bytes) => progress.push(bytes))).toBe("sent");
			const posted = socket().sent.at(-1) as { item: { id: string; data: string } };
			// The event echoed the post back to the host; these tests are about what attendees get.
			await settle();
			received.length = 0;
			return { posted, progress };
		}

		it("uploads the file encrypted, then posts where to find it, encrypted too", async () => {
			const paste = filePaste(3000);
			const { posted, progress } = await hostPosts(paste);

			expect(server.calls.map((c) => c.split(" ")[0])).toEqual(["POST", "PUT", "POST"]);
			expect(progress.at(-1)).toBe(3000);
			const meta = await decryptJson(await importEventKey(link.key), posted.item.data);
			expect(meta).toMatchObject({ paste_type: "file", file_name: "talk.pdf", file_type: "application/pdf", file_size: 3000 });
			expect(posted.item.data).not.toContain("talk.pdf");
		});

		it("uploads a named event's files under its named route", async () => {
			const host = open(true, "stored", "gdg-ke");

			expect(await host.send(filePaste(10))).toBe("sent");

			expect(server.calls[0]).toBe(`POST /api/events/n/${link.eventId}/files`);
			// Let the echoed post land here, not in the next test.
			await vi.waitFor(() => expect(received).toHaveLength(1));
		});

		it("says too-big for a file over the plan's limit, without uploading anything", async () => {
			const host = open();
			const paste = { ...filePaste(10), file_size: planLimits("free").maxFileSize + 1 };

			expect(await host.send(paste)).toBe("too-big");
			expect(server.calls).toEqual([]);
		});

		it.each([
			[413, "too-big"],
			[507, "full"],
			[410, "ended"],
			[403, "not-allowed"],
		] as const)("says %s from the event as %s", async (status, result) => {
			server.refuseUploads(status);
			expect(await open().send(filePaste(10))).toBe(result);
		});

		it("says failed, and posts nothing, if the upload is refused for another reason", async () => {
			server.refuseUploads(500);
			const host = open();
			const before = socket().sent.length;

			expect(await host.send(filePaste(10))).toBe("failed");
			expect(socket().sent.length).toBe(before);
		});

		it("shows the host's own file straight away, without downloading it back", async () => {
			const paste = filePaste(3000);
			const host = open();

			// The event sends the post back to the host, who already has the file.
			expect(await host.send(paste)).toBe("sent");
			await vi.waitFor(() => expect(received).toHaveLength(1));

			expect(received).toMatchObject([{ id: paste.id, paste_type: "file", file_name: "talk.pdf", file_size: 3000 }]);
			expect(server.calls.some((c) => c.startsWith("GET"))).toBe(false);
		});

		it("lists a file for attendees and downloads it when asked", async () => {
			const paste = filePaste(3000);
			const { posted } = await hostPosts(paste);
			const attendee = open(false);
			say({ type: "item", item: { ...posted.item, at: 777 } });
			await vi.waitFor(() => expect(attendee.files).toHaveLength(1));

			expect(attendee.files).toMatchObject([{ id: paste.id, name: "talk.pdf", size: 3000, status: "waiting", at: 777 }]);
			expect(received).toEqual([]);

			await attendee.download(paste.id);
			expect(times.get(paste.id)).toBe(777);

			expect(attendee.files).toEqual([]);
			const [got] = received;
			if (!got || !isFilePaste(got) || !isFilePaste(paste)) throw new Error("expected a file paste");
			expect(new Uint8Array(got.file_buffer)).toEqual(new Uint8Array(paste.file_buffer));
		});

		it("can cancel a download, leaving the file to download later", async () => {
			const paste = filePaste(3000);
			const { posted } = await hostPosts(paste);
			const attendee = open(false);
			say({ type: "item", item: { ...posted.item, at: 1 } });
			await vi.waitFor(() => expect(attendee.files).toHaveLength(1));

			const downloading = attendee.download(paste.id);
			attendee.cancelDownload(paste.id);
			await downloading;

			expect(attendee.files).toMatchObject([{ id: paste.id, status: "waiting", received: 0 }]);
			expect(attendee.files[0]).not.toHaveProperty("error");
			expect(received).toEqual([]);
		});

		it("downloads small images by itself", async () => {
			const paste = filePaste(2000, "image", "image/png");
			const { posted } = await hostPosts(paste);
			open(false);
			say({ type: "item", item: { ...posted.item, at: 1 } });
			await vi.waitFor(() => expect(received).toHaveLength(1));

			expect(received[0]).toMatchObject({ paste_type: "image", file_name: "slide.png" });
		});

		it("says why a download failed: gone from the event", async () => {
			const attendee = open(false);
			const key = await importEventKey(link.key);
			const meta = { paste_type: "file", file_name: "x.pdf", file_type: "application/pdf", file_size: 10, file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 10 } };
			const id = crypto.randomUUID();
			say({ type: "item", item: { id, data: await encryptJson(key, meta), at: 1 } });
			await vi.waitFor(() => expect(attendee.files).toHaveLength(1));

			// The fake file server has never heard of this file: 404.
			await attendee.download(id);

			expect(attendee.files).toMatchObject([{ id, status: "failed", error: "gone" }]);
		});

		it("drops file posts whose details don't check out", async () => {
			const attendee = open(false);
			const key = await importEventKey(link.key);
			const bad = { paste_type: "file", file_name: "x", file_type: "a", file_size: 10, file: { fileId: "nope", prefix: "AAAAAAAAAAA", size: 10 } };
			say({ type: "item", item: { id: crypto.randomUUID(), data: await encryptJson(key, bad), at: 1 } });
			await settle();

			expect(attendee.files).toEqual([]);
			expect(received).toEqual([]);
		});
	});

	describe("live files (no file storage)", () => {
		const SIZE = 200 * 1024;
		const livePaste = (size = SIZE): FilePaste => ({
			id: crypto.randomUUID(),
			paste_type: "file",
			text_content: "notes.pdf",
			file_name: "notes.pdf",
			file_type: "application/pdf",
			file_size: size,
			file_buffer: new Uint8Array(size).map((_, i) => (i * 7) % 256).buffer,
			live_paste: true,
		});

		/** The host sends a live file; returns the post and the binary frames it sent. */
		async function hostSendsLive(paste: Paste) {
			const host = open(true, "live");
			const hostSocket = socket();
			const progress: number[] = [];
			expect(await host.send(paste, (bytes) => progress.push(bytes))).toBe("sent");
			await settle();
			received.length = 0;
			const post = hostSocket.sent.find((m) => (m as { type?: string }).type === "post") as { item: { id: string; data: string } };
			const frames = hostSocket.sent.filter((m): m is Uint8Array => m instanceof Uint8Array);
			return { post, frames, progress, hostSocket };
		}

		it("posts the encrypted details first, then the file in frames, uploading nothing", async () => {
			const paste = livePaste();
			const { post, frames, progress, hostSocket } = await hostSendsLive(paste);

			expect(hostSocket.sent.findIndex((m) => m instanceof Uint8Array)).toBeGreaterThan(hostSocket.sent.indexOf(post));
			expect(frames).toHaveLength(Math.ceil(SIZE / (64 * 1024)));
			expect(server.calls).toEqual([]);
			expect(progress.at(-1)).toBe(SIZE);
			const meta = await decryptJson(await importEventKey(link.key), post.item.data);
			expect(meta).toMatchObject({ file_name: "notes.pdf", file: { live: true, size: SIZE } });
		});

		it("says too-big over the plan's live file size", async () => {
			const host = open(true, "live");
			expect(await host.send({ ...livePaste(10), file_size: planLimits("free").maxLiveFileSize + 1 })).toBe("too-big");
		});

		it("gives attendees connected now the file, decrypted and checked", async () => {
			const paste = livePaste();
			const { post, frames } = await hostSendsLive(paste);
			const attendee = open(false, "live");
			say({ type: "item", item: { ...post.item, at: 1 } });
			for (const frame of frames) socket().receiveBinary(frame.slice().buffer);

			await vi.waitFor(() => expect(received).toHaveLength(1));
			const [got] = received;
			if (!got || !isFilePaste(got) || !isFilePaste(paste)) throw new Error("expected a file paste");
			expect(new Uint8Array(got.file_buffer)).toEqual(new Uint8Array(paste.file_buffer));
			expect(attendee.files).toEqual([]);
		});

		it("shows progress while frames arrive", async () => {
			const { post, frames } = await hostSendsLive(livePaste());
			const attendee = open(false, "live");
			say({ type: "item", item: { ...post.item, at: 1 } });
			const [first] = frames;
			if (first) socket().receiveBinary(first.slice().buffer);

			await vi.waitFor(() => expect(attendee.files).toMatchObject([{ status: "downloading", received: 64 * 1024, live: true }]));
		});

		it("tells late joiners the file was shared live and not kept", async () => {
			const { post } = await hostSendsLive(livePaste());
			const attendee = open(false, "live");
			say({ type: "items", items: [{ ...post.item, at: 1 }] });

			await vi.waitFor(() => expect(attendee.files).toMatchObject([{ name: "notes.pdf", status: "missed", live: true }]));
			expect(received).toEqual([]);
		});

		it("drops a file whose frames were tampered with", async () => {
			const { post, frames } = await hostSendsLive(livePaste());
			const attendee = open(false, "live");
			say({ type: "item", item: { ...post.item, at: 1 } });
			const bad = frames.map((f) => f.slice());
			const second = bad[1];
			if (second) second[40] = (second[40] ?? 0) ^ 1;
			for (const frame of bad) socket().receiveBinary(frame.buffer);

			await vi.waitFor(() => expect(attendee.files).toMatchObject([{ status: "failed" }]));
			expect(received).toEqual([]);
		});

		it("ignores frames for files it doesn't know", async () => {
			const attendee = open(false, "live");
			const { frames } = await hostSendsLive(livePaste());
			for (const frame of frames) sockets[0]?.receiveBinary(frame.slice().buffer);
			await settle();

			expect(attendee.files).toEqual([]);
			expect(received).toEqual([]);
		});
	});
});
