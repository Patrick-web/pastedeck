import { describe, expect, it } from "vitest";
import { isEventId, isSecret } from "../../shared/eventIds";
import { phraseId } from "../../shared/phrase";
import { eventKeyFromName, namedEvent } from "./nameKey";

describe("eventKeyFromName", () => {
	it("derives the same 256-bit key from the same name, every time", async () => {
		const key = await eventKeyFromName("gdg-ke-2027-speaker1");

		expect(isSecret(key)).toBe(true);
		expect(await eventKeyFromName("gdg-ke-2027-speaker1")).toBe(key);
	});

	it("gives different names different keys, and never the event id", async () => {
		const key = await eventKeyFromName("gdg-ke-2027-speaker1");

		expect(await eventKeyFromName("gdg-ke-2027-speaker2")).not.toBe(key);
		expect(key.startsWith(await phraseId("event", "gdg-ke-2027-speaker1"))).toBe(false);
	});
});

describe("namedEvent", () => {
	it("gives a normalized name's event id and key", async () => {
		const event = await namedEvent("gdg-ke-2027-speaker1");

		expect(event).toEqual({ eventId: await phraseId("event", "gdg-ke-2027-speaker1"), key: await eventKeyFromName("gdg-ke-2027-speaker1") });
		expect(isEventId(event.eventId)).toBe(true);
	});
});
