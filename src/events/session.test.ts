import { beforeEach, describe, expect, it } from "vitest";
import { newEventId, newSecret } from "../../shared/eventIds";
import { MAX_ITEM_DATA } from "../../shared/eventMessages";
import type { Paste } from "../pastes/types";
import { FakeSocket } from "../test/roomSocket";
import { decryptJson, encryptJson, importEventKey } from "./crypto";
import { createEventSession } from "./session";

const link = { eventId: newEventId(), key: newSecret(), hostToken: newSecret() };
let sockets: FakeSocket[];
let received: Paste[];
const socket = () => sockets.at(-1) as FakeSocket;
const say = (message: object) => socket().receive(JSON.stringify(message));

function open(host = true) {
	const session = createEventSession({
		url: "ws://x/ws/event/abc",
		link: host ? link : { eventId: link.eventId, key: link.key },
		maxBytes: 1_000_000,
		onPaste: (paste) => received.push(paste),
		openSocket: (url) => {
			const s = new FakeSocket(url);
			sockets.push(s);
			return s;
		},
	});
	socket().open();
	say({ type: "welcome", host, state: "live", expiresAt: 1, attendees: 0 });
	return session;
}

const text = (text_content: string): Paste => ({ id: crypto.randomUUID(), paste_type: "text", text_content, live_paste: true });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
	sockets = [];
	received = [];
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
		await settle();

		expect(received.map((p) => p.text_content)).toEqual(["one", "two", "three"]);
	});

	it("lets only the host send", async () => {
		const attendee = open(false);
		expect(attendee.connected).toBe(false);
		expect(await attendee.send(text("hi"))).toBe("not-connected");
	});

	it("says too-big for a text that won't fit in one post", async () => {
		const session = open();
		expect(await session.send(text("x".repeat(MAX_ITEM_DATA)))).toBe("too-big");
	});
});
