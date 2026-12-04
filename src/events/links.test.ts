import { describe, expect, it } from "vitest";
import { newEventId, newSecret } from "../../shared/eventIds";
import { eventFromHash, eventLink, eventSocketUrl } from "./links";

const id = newEventId();
const key = newSecret();
const hostToken = newSecret();

describe("event links", () => {
	it("puts the event id and key in the #fragment, never in the path", () => {
		const link = eventLink("https://pastedeck.example", { eventId: id, key });

		expect(link).toBe(`https://pastedeck.example/#event=${id}.${key}`);
		expect(new URL(link).pathname).toBe("/");
	});

	it("adds the host token only to the host link", () => {
		expect(eventLink("https://p.example", { eventId: id, key, hostToken })).toBe(
			`https://p.example/#event=${id}.${key}.${hostToken}`,
		);
	});

	it("reads attendee and host links back", () => {
		expect(eventFromHash(`#event=${id}.${key}`)).toEqual({ eventId: id, key });
		expect(eventFromHash(`#event=${id}.${key}.${hostToken}`)).toEqual({ eventId: id, key, hostToken });
	});

	it("ignores room codes and malformed links", () => {
		expect(eventFromHash("#maple-river-tiger-cloud")).toBeNull();
		expect(eventFromHash(`#event=${id}`)).toBeNull();
		expect(eventFromHash(`#event=${id}.short`)).toBeNull();
		expect(eventFromHash(`#event=${id}.${key}.${hostToken}.extra`)).toBeNull();
		expect(eventFromHash("")).toBeNull();
	});
});

describe("eventSocketUrl", () => {
	it("uses the page's own host, with wss on https", () => {
		expect(eventSocketUrl({ protocol: "https:", host: "p.example" }, id)).toBe(`wss://p.example/ws/event/${id}`);
		expect(eventSocketUrl({ protocol: "http:", host: "localhost:5173" }, id)).toBe(`ws://localhost:5173/ws/event/${id}`);
	});
});
