import { describe, expect, it } from "vitest";
import { newEventId, newSecret } from "../../shared/eventIds";
import { phraseId } from "../../shared/phrase";
import { attendeeLink, eventFromHash, eventRoute, eventLink, eventSocketUrl, isEventHash, resolveEventLink } from "./links";
import { namedEvent } from "./nameKey";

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

describe("named event links", () => {
	const name = "gdg-ke-2027-speaker1";

	it("gives attendees a link with just the name", async () => {
		const named = await namedEvent(name);

		expect(eventLink("https://p.example", { ...named, name })).toBe("https://p.example/#e=gdg-ke-2027-speaker1");
		expect(eventLink("https://p.example", { ...named, name: "café-ñ" })).toBe("https://p.example/#e=caf%C3%A9-%C3%B1");
	});

	it("keeps the host link's id, key and token, with the name after them", async () => {
		const named = await namedEvent(name);

		const link = eventLink("https://p.example", { ...named, hostToken, name });

		expect(link).toBe(`https://p.example/#event=${named.eventId}.${named.key}.${hostToken}&n=${name}`);
		expect(eventFromHash(new URL(link).hash)).toEqual({ ...named, hostToken, name });
	});

	it("works the id and key out from a name link", async () => {
		expect(await resolveEventLink("#e=gdg-ke-2027-speaker1")).toEqual({ ...(await namedEvent(name)), name });
		expect(await resolveEventLink("#e=GDG%20KE%202027%20SPEAKER1")).toEqual({ ...(await namedEvent(name)), name });
	});

	it("still reads random-event links", async () => {
		expect(await resolveEventLink(`#event=${id}.${key}`)).toEqual({ eventId: id, key });
		expect(await resolveEventLink(`#event=${id}.${key}.${hostToken}`)).toEqual({ eventId: id, key, hostToken });
	});

	it("drops a name that isn't this event's, so a link can't show the wrong name", async () => {
		const named = await namedEvent(name);

		expect(await resolveEventLink(`#event=${named.eventId}.${named.key}.${hostToken}&n=${name}`)).toMatchObject({ name });
		expect(await resolveEventLink(`#event=${id}.${key}.${hostToken}&n=${name}`)).toEqual({ eventId: id, key, hostToken });
		expect(await phraseId("event", name)).toBe(named.eventId);
	});

	it("ignores names that aren't names, and room links", async () => {
		expect(await resolveEventLink("#e=")).toBeNull();
		expect(await resolveEventLink("#e=a-b-c-d-e-f-g")).toBeNull();
		expect(await resolveEventLink("#e=%E0%A4%A")).toBeNull();
		expect(await resolveEventLink("#maple-river-tiger-cloud")).toBeNull();
		expect(eventFromHash("#e=gdg")).toBeNull();
	});
});

describe("attendeeLink", () => {
	it("never carries the host token, and is just the name for a named event", () => {
		expect(attendeeLink("https://p.example", { eventId: id, key, hostToken })).toBe(`https://p.example/#event=${id}.${key}`);
		expect(attendeeLink("https://p.example", { eventId: id, key, hostToken, name: "gdg-ke" })).toBe("https://p.example/#e=gdg-ke");
	});
});

describe("eventRoute", () => {
	it("marks a named event's paths with n/", () => {
		expect(eventRoute({ eventId: id, key })).toBe(id);
		expect(eventRoute({ eventId: id, key, name: "gdg-ke" })).toBe(`n/${id}`);
	});
});

describe("isEventHash", () => {
	it("tells event links from room links before any work", () => {
		expect(isEventHash("#e=gdg-ke")).toBe(true);
		expect(isEventHash(`#event=${id}.${key}`)).toBe(true);
		expect(isEventHash("#maple-river-tiger-cloud")).toBe(false);
		expect(isEventHash("#events-team")).toBe(false);
		expect(isEventHash("")).toBe(false);
	});
});

describe("eventSocketUrl", () => {
	it("uses the page's own host, with wss on https", () => {
		expect(eventSocketUrl({ protocol: "https:", host: "p.example" }, id)).toBe(`wss://p.example/ws/event/${id}`);
		expect(eventSocketUrl({ protocol: "http:", host: "localhost:5173" }, id)).toBe(`ws://localhost:5173/ws/event/${id}`);
	});
});
