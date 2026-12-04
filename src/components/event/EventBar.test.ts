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
		plan: "free",
		notice: "",
		files: "stored",
		refusal: null,
		attempt: 0,
		endReason: null,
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

	it("tells a refusal apart from a dropped connection, and offers Try now", async () => {
		const bar = mountBar({ status: "refused", refusal: "too-many" });
		expect(bar.find("[data-test=event-status]").text()).toMatch(/too many connection attempts/i);

		await bar.find("[data-test=retry-now]").trigger("click");

		expect(bar.emitted("retry")).toHaveLength(1);
		expect(mountBar({ status: "refused", refusal: "not-allowed" }).find("[data-test=event-status]").text()).toMatch(/isn't allowed/i);
	});

	it("shows which reconnect attempt it is on", () => {
		expect(mountBar({ status: "reconnecting", attempt: 2 }).find("[data-test=event-status]").text()).toMatch(/attempt 2/i);
		expect(mountBar({ status: "reconnecting", attempt: 2 }).find("[data-test=retry-now]").exists()).toBe(true);
	});

	it("while live, says the delete date is only if the host never ends it", () => {
		expect(mountBar().find("[data-test=expires]").text()).toMatch(/if the host doesn't end it/i);
		expect(mountBar({ event: "ended" }).find("[data-test=expires]").text()).not.toMatch(/if the host/i);
	});

	it("says when posts couldn't be opened, which means the link is wrong or cut short", () => {
		const bar = mount(EventBar, {
			props: { link: { eventId: link.eventId, key: link.key }, origin: ORIGIN, state: { status: "connected", host: false, event: "live", expiresAt: 1, attendees: 1, plan: "free", notice: "", files: "stored", refusal: null, attempt: 0, endReason: null }, unreadable: 3 },
		});

		expect(bar.find("[data-test=unreadable]").text()).toMatch(/3 posts couldn't be opened.*full link/i);
	});

	it("says when the event has ended", () => {
		expect(mountBar({ event: "ended" }).find("[data-test=event-status]").text()).toMatch(/ended/i);
	});

	it.each([
		["deleted", /the host deleted this event/i],
		["timed-out", /this event's time is up/i],
		["taken-down", /taken down.*acceptable use/i],
	] as const)("says why an expired event ended (%s)", (endReason, text) => {
		expect(mountBar({ status: "expired", event: "expired", endReason }).find("[data-test=event-status]").text()).toMatch(text);
	});

	it("says an unknown event may have ended long ago", () => {
		expect(mountBar({ status: "not-found" }).find("[data-test=event-status]").text()).toMatch(/doesn't exist, or it ended more than 30 days ago/i);
	});

	it("says the event's things have expired, and hides the QR code and the deletion date", () => {
		const bar = mountBar({ status: "expired", event: "expired" });

		expect(bar.find("[data-test=event-status]").text()).toMatch(/resources have expired/i);
		expect(bar.find("[data-test=expires]").exists()).toBe(false);
		expect(bar.find("[data-test=qr]").exists()).toBe(false);
	});

	it("lets the host end the event, then delete it after confirming", async () => {
		const bar = mountBar();
		await bar.find("[data-test=end-event]").trigger("click");
		expect(bar.emitted("end")).toHaveLength(1);

		const confirm = vi.fn(() => false);
		vi.stubGlobal("confirm", confirm);
		await bar.find("[data-test=delete-event]").trigger("click");
		expect(bar.emitted("delete")).toBeUndefined();
		confirm.mockReturnValue(true);
		await bar.find("[data-test=delete-event]").trigger("click");
		expect(bar.emitted("delete")).toHaveLength(1);
	});

	it("hides End once ended, and both buttons from attendees", () => {
		expect(mountBar({ event: "ended" }).find("[data-test=end-event]").exists()).toBe(false);
		expect(mountBar({ event: "ended" }).find("[data-test=delete-event]").exists()).toBe(true);
		const attendee = mountBar({}, false);
		expect(attendee.find("[data-test=end-event]").exists()).toBe(false);
		expect(attendee.find("[data-test=delete-event]").exists()).toBe(false);
	});

	it("shows why the event refused something", () => {
		expect(mountBar({ notice: "This event can't take more posts." }).find("[data-test=event-notice]").text()).toMatch(/more posts/);
		expect(mountBar().find("[data-test=event-notice]").exists()).toBe(false);
	});

	it("offers attendees a report link with only the event id, never the key", () => {
		const bar = mount(EventBar, {
			props: { link: { eventId: link.eventId, key: link.key }, origin: ORIGIN, state: { status: "connected", host: false, event: "live", expiresAt: 1, attendees: 1, plan: "free", notice: "", files: "stored", refusal: null, attempt: 0, endReason: null }, reportEmail: "reports@pastedeck.example" },
		});
		const href = bar.find("[data-test=report-event]").attributes("href") ?? "";

		expect(href).toMatch(/^mailto:reports@pastedeck\.example\?subject=/);
		expect(decodeURIComponent(href)).toContain(link.eventId);
		expect(href).not.toContain(link.key);
		expect(bar.find("[data-test=acceptable-use]").attributes("href")).toBe("/acceptable-use.html");
	});

	it("has no report link when no address is set up", () => {
		expect(mountBar({}, false).find("[data-test=report-event]").exists()).toBe(false);
	});

	it("tells the host when files only reach people connected right now", () => {
		expect(mountBar({ files: "live" }).find("[data-test=live-files]").text()).toMatch(/only.*connected/i);
		expect(mountBar({ files: "stored" }).find("[data-test=live-files]").exists()).toBe(false);
		expect(mountBar({ files: "live" }, false).find("[data-test=live-files]").exists()).toBe(false);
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

		await bar.setProps({ state: { status: "connected", host: true, event: "live", expiresAt: 1, attendees: 0, plan: "free", notice: "", files: "stored", refusal: null, attempt: 0, endReason: null } });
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

	it("says so when the attendee link can't be copied", async () => {
		vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
		const bar = mountBar();

		await bar.find("[data-test=copy-attendee-link]").trigger("click");
		await flushPromises();

		expect(bar.find("[data-test=copy-attendee-link]").text()).toMatch(/couldn't copy/i);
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
