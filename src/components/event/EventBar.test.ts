import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { newEventId, newSecret } from "../../../shared/eventIds";
import type { EventConnectionState } from "../../events/connection";
import EventBar from "./EventBar.vue";

const link = { eventId: newEventId(), key: newSecret(), hostToken: newSecret() };
const ORIGIN = "https://pastedeck.example";

function mountBar(state: Partial<EventConnectionState> = {}, host = true) {
	const full: EventConnectionState = {
		status: "connected",
		host,
		event: "live",
		expiresAt: Date.UTC(2026, 11, 11, 9, 0),
		attendees: 3,
		...state,
	};
	return mount(EventBar, { props: { link: host ? link : { eventId: link.eventId, key: link.key }, origin: ORIGIN, state: full } });
}

afterEach(() => vi.unstubAllGlobals());

describe("EventBar", () => {
	it("says the event is live and how many are watching", () => {
		expect(mountBar().find("[data-test=event-status]").text()).toMatch(/live.*3 watching/i);
	});

	it.each([
		["connecting", /connecting/i],
		["reconnecting", /reconnecting/i],
		["wrong-host-link", /host link isn't valid/i],
		["not-found", /doesn't exist/i],
		["full", /full/i],
	] as const)("describes the %s state", (status, text) => {
		expect(mountBar({ status }).find("[data-test=event-status]").text()).toMatch(text);
	});

	it("shows when everything will be deleted", () => {
		expect(mountBar().find("[data-test=expires]").text()).toMatch(/deleted/i);
	});

	it("gives the host a QR code and the attendee link, without the host token", async () => {
		const bar = mountBar();
		await flushPromises();

		const attendeeLink = `${ORIGIN}/#event=${link.eventId}.${link.key}`;
		expect(bar.find<HTMLInputElement>("[data-test=attendee-link]").element.value).toBe(attendeeLink);
		expect(bar.find("[data-test=qr] svg").exists()).toBe(true);
		expect(bar.html()).not.toContain(link.hostToken);
		expect(bar.find("[data-test=host-warning]").text()).toMatch(/private/i);
	});

	it("draws the QR code once the event confirms host rights", async () => {
		const bar = mountBar({ status: "connecting", host: false });
		await flushPromises();
		expect(bar.find("[data-test=qr]").exists()).toBe(false);

		await bar.setProps({ state: { status: "connected", host: true, event: "live", expiresAt: 1, attendees: 0 } });
		await flushPromises();

		expect(bar.find("[data-test=qr] svg").exists()).toBe(true);
	});

	it("copies the attendee link", async () => {
		const writeText = vi.fn(async () => {});
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const bar = mountBar();

		await bar.find("[data-test=copy-attendee-link]").trigger("click");

		expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/#event=${link.eventId}.${link.key}`);
	});

	it("shows attendees no host tools", async () => {
		const bar = mountBar({}, false);
		await flushPromises();

		expect(bar.find("[data-test=qr]").exists()).toBe(false);
		expect(bar.find("[data-test=attendee-link]").exists()).toBe(false);
	});

	it("emits leave", async () => {
		const bar = mountBar();
		await bar.find("[data-test=leave-event]").trigger("click");
		expect(bar.emitted("leave")).toHaveLength(1);
	});
});
