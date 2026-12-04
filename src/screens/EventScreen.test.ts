import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { newEventId, newSecret } from "../../shared/eventIds";
import type { EventConnectionState } from "../events/connection";
import type { RemoteFile } from "../events/session";
import { createTimeline, type Timeline } from "../timeline/timeline";
import { fakeUrls } from "../test/fakes";
import EventScreen from "./EventScreen.vue";
import { fakeEventSession } from "./event/fakeSession";
import { EVENT_PEER } from "./event/hostPost";
import { savedKey } from "./event/EventHost.vue";
import { stubResize } from "./event/testing";

const hostLink = { eventId: newEventId(), key: newSecret(), hostToken: newSecret() };
const attendeeLink = { eventId: hostLink.eventId, key: hostLink.key };
const ORIGIN = "https://pastedeck.example";
const ATTENDEE_URL = `${ORIGIN}/#event=${hostLink.eventId}.${hostLink.key}`;

let timeline: Timeline;

function mountScreen(
	state: Partial<EventConnectionState> = {},
	{ host = true, reportEmail = null as string | null, saved = true, connected = true, unreadable = 0 } = {},
) {
	if (saved) localStorage.setItem(savedKey(hostLink.eventId), "1");
	const session = fakeEventSession({ host, connected: connected && host, unreadable, ...state });
	const screen = mount(EventScreen, {
		props: { link: host ? hostLink : attendeeLink, session, timeline, origin: ORIGIN, reportEmail },
		attachTo: document.body,
	});
	return { screen, session };
}

beforeEach(() => {
	stubResize(1200, 800);
	timeline = createTimeline({ urls: fakeUrls() });
	localStorage.clear();
});
afterEach(() => {
	vi.unstubAllGlobals();
	document.body.replaceChildren();
});

async function ready(...args: Parameters<typeof mountScreen>) {
	const mounted = mountScreen(...args);
	await flushPromises();
	return mounted;
}

const status = (screen: ReturnType<typeof mountScreen>["screen"]) => screen.find("[data-test=event-status]").text();

/** Opens the host's Manage sheet, where the rare actions live. */
async function openManage(screen: ReturnType<typeof mountScreen>["screen"]) {
	await screen.find("[data-test=manage]").trigger("click");
	return screen.find("[data-test=manage-sheet]");
}

describe("EventScreen status", () => {
	it("says the event is live and how many are connected", async () => {
		const { screen } = await ready();
		await flushPromises();
		expect(status(screen)).toMatch(/live.*003 connected/i);
		expect(screen.find("[data-test=event-led]").attributes("data-state")).toBe("live");
	});

	it("lights the LED from the connection and the event", async () => {
		const led = async (...args: Parameters<typeof mountScreen>) => (await ready(...args)).screen.find("[data-test=event-led]").attributes("data-state");
		expect(await led({ status: "connecting" })).toBe("connecting");
		expect(await led({ status: "reconnecting" })).toBe("offline");
		expect(await led({ event: "ended" })).toBe("ended");
		expect(await led({ event: "ended" }, { host: false })).toBe("ended");
	});

	it.each([
		["connecting", /connecting/i],
		["reconnecting", /reconnecting/i],
	] as const)("describes the %s state", async (s, wording) => {
		expect(status((await ready({ status: s })).screen)).toMatch(wording);
	});

	it.each([
		["wrong-host-link", /host link doesn't match/i],
		["not-found", /no event at this link/i],
		["full", /full/i],
	] as const)("replaces the screen for %s, with a way out", async (s, wording) => {
		const { screen } = await ready({ status: s });
		const panel = screen.find(`[data-test=event-${s}]`);
		expect(panel.text()).toMatch(wording);
		await panel.find("[data-test=leave-event]").trigger("click");
		expect(screen.emitted("leave")).toHaveLength(1);
		expect(screen.find("[data-test=qr]").exists()).toBe(false);
	});

	it("offers the attendee view when the host link doesn't match, without the host token", async () => {
		const { screen } = await ready({ status: "wrong-host-link" });
		expect(screen.find("[data-test=open-as-attendee]").attributes("href")).toBe(ATTENDEE_URL);
		expect(screen.html()).not.toContain(hostLink.hostToken);
	});

	it("tells a refusal apart from a dropped connection, and offers Try now", async () => {
		const { screen, session } = await ready({ status: "refused", refusal: "too-many" });
		expect(status(screen)).toMatch(/too many/i);
		await screen.find("[data-test=retry-now]").trigger("click");
		expect(session.calls).toContain("retry");
		expect(status((await ready({ status: "refused", refusal: "not-allowed" })).screen)).toMatch(/can't open events/i);
	});

	it("shows which reconnect attempt it is on, in one place only", async () => {
		const { screen } = await ready({ status: "reconnecting", attempt: 2 }, { connected: false });
		expect(status(screen)).toMatch(/attempt 2/i);
		expect(screen.find("[data-test=retry-now]").exists()).toBe(true);
		expect(screen.find("[data-test=composer-status]").exists()).toBe(false);
		expect(screen.text().match(/attempt 2/gi)).toHaveLength(1);
	});

	it("says when the event has ended, and replaces the composer", async () => {
		const { screen } = await ready({ event: "ended" });
		expect(status(screen)).toMatch(/ended/i);
		expect(screen.find("[data-test=ended]").text()).toMatch(/ended/i);
		expect(screen.find("[data-test=composer]").exists()).toBe(false);
	});

	it("replaces everything once deleted, without the QR code or the deletion date", async () => {
		const { screen } = await ready({ status: "expired", event: "expired" });
		expect(screen.find("[data-test=event-deleted]").exists()).toBe(true);
		expect(screen.find("[data-test=expires]").exists()).toBe(false);
		expect(screen.find("[data-test=qr]").exists()).toBe(false);

		const attendee = (await ready({ event: "expired" }, { host: false })).screen;
		expect(attendee.find("[data-test=event-expired]").text()).toMatch(/saved are still on this device/i);
	});

	it("shows when everything will be deleted: in Manage for the host, unless it's soon", async () => {
		const { screen } = await ready();
		expect(screen.find("[data-test=expires]").exists()).toBe(false);
		expect((await openManage(screen)).find("[data-test=manage-expires]").text()).toMatch(/deleted 24 hours after it ends/i);
		const soon = (await ready({ event: "ended", expiresAt: Date.now() + 10 * 60_000 })).screen;
		expect(soon.find("[data-test=expires]").text()).toMatch(/deleted in 10 min/i);
		expect((await ready({}, { host: false })).screen.find("[data-test=expires]").text()).toMatch(/deleted/i);
	});

	it("shows why the event refused something, on the status line", async () => {
		expect((await ready({ notice: "No more posts fit in this event." })).screen.find("[data-test=event-notice]").text()).toMatch(/more posts/);
		expect((await ready()).screen.find("[data-test=event-notice]").exists()).toBe(false);
	});
});

describe("EventScreen host", () => {
	it("asks to save the host link first, and remembers it per event", async () => {
		const writeText = vi.fn(async () => {});
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const { screen } = await ready({}, { saved: false });

		expect(screen.find("[data-test=save-host-link]").exists()).toBe(true);
		expect(screen.find("[data-test=save-continue]").attributes("disabled")).toBeDefined();
		await screen.find("[data-test=save-copy]").trigger("click");
		await flushPromises();
		expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/#event=${hostLink.eventId}.${hostLink.key}.${hostLink.hostToken}`);
		await screen.find("[data-test=save-continue]").trigger("click");

		expect(screen.find("[data-test=save-host-link]").exists()).toBe(false);
		expect(localStorage.getItem(savedKey(hostLink.eventId))).toBe("1");
	});

	it("lets the Saved tick alone continue", async () => {
		const { screen } = await ready({}, { saved: false });
		await screen.find("[data-test=save-tick]").setValue(true);
		expect(screen.find("[data-test=save-continue]").attributes("disabled")).toBeUndefined();
	});

	it("gives the host a QR code and the attendee link, without the host token", async () => {
		const { screen } = await ready();
		await flushPromises();

		expect(screen.find("[data-test=attendee-link]").exists()).toBe(false);
		// The QR fills the panel; under it, labelled buttons share the row.
		expect(screen.find("[data-test=copy-attendee-link]").text()).toBe("Copy link");
		expect(screen.find("[data-test=qr] + .link-btns [data-test=copy-attendee-link]").exists()).toBe(true);
		expect(screen.find("[data-test=qr] svg").exists()).toBe(true);
		expect(screen.html()).not.toContain(hostLink.hostToken);
		// The host link's warning sits where the host link is: in Manage, which still never draws the link.
		expect(screen.find("[data-test=host-warning]").exists()).toBe(false);
		expect((await openManage(screen)).find("[data-test=host-warning]").text()).toMatch(/post as you/i);
		expect(screen.html()).not.toContain(hostLink.hostToken);
	});

	it("draws the QR code once the event confirms host rights", async () => {
		const { screen, session } = await ready({ status: "connecting", host: false }, { connected: false });
		await flushPromises();
		expect(screen.find("[data-test=qr]").exists()).toBe(false);

		Object.assign(session.state, { status: "connected", host: true });
		await flushPromises();

		expect(screen.find("[data-test=qr] svg").exists()).toBe(true);
	});

	it("opens the panel in a sheet on a narrow screen", async () => {
		stubResize(400, 800);
		const { screen } = await ready();
		await flushPromises();
		expect(screen.find("[data-test=qr]").exists()).toBe(false);
		await screen.find("[data-test=open-panel]").trigger("click");
		expect(screen.find("[data-test=panel-sheet] [data-test=qr]").exists()).toBe(true);
	});

	it("puts the posts in the centre with the composer under them, and the board as a thin strip", async () => {
		const { screen } = await ready();
		await flushPromises();
		expect(screen.find("[data-test=event-stage]").classes()).toContain("v-line");
		const posts = screen.find("[data-test=posts-col]");
		expect(posts.find("[data-test=posts]").exists()).toBe(true);
		expect(posts.find("[data-test=composer]").exists()).toBe(true);
		// The panel stays on the left.
		expect(screen.find("aside.panel [data-test=qr]").exists()).toBe(true);
	});

	it("uses the same strip and column on a phone", async () => {
		stubResize(390, 800);
		const { screen } = await ready();
		await flushPromises();
		expect(screen.find("[data-test=event-stage]").classes()).toContain("v-line");
		expect(screen.find("[data-test=posts-col] [data-test=composer]").exists()).toBe(true);
	});

	it("closes the phone sheet with Escape from anywhere, and returns focus to its button", async () => {
		stubResize(400, 800);
		const { screen } = await ready();
		await flushPromises();
		const opener = screen.find("[data-test=open-panel]");
		(opener.element as HTMLElement).focus();
		await opener.trigger("click");
		expect(screen.find("[data-test=panel-sheet]").exists()).toBe(true);

		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await flushPromises();
		expect(screen.find("[data-test=panel-sheet]").exists()).toBe(false);
		expect(document.activeElement).toBe(opener.element);
	});

	it("copies the attendee link, and says so when it can't", async () => {
		const writeText = vi.fn(async () => {});
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const { screen } = await ready();
		await screen.find("[data-test=copy-attendee-link]").trigger("click");
		await flushPromises();
		expect(writeText).toHaveBeenCalledWith(ATTENDEE_URL);
		expect(screen.find("[data-test=event-notice]").text()).toMatch(/attendee link copied/i);

		vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
		await screen.find("[data-test=copy-attendee-link]").trigger("click");
		await flushPromises();
		expect(screen.find("[data-test=event-notice]").text()).toMatch(/couldn’t copy/i);
	});

	it("puts the status in a strip along the bottom of the app, not in the header", async () => {
		const { screen } = await ready();
		const strip = screen.find("[data-test=status-strip]");
		expect(strip.find("[data-test=event-status]").text()).toMatch(/live.*003 connected/i);
		expect(strip.find("[data-test=event-led]").exists()).toBe(true);
		expect(screen.find("header [data-test=event-status]").exists()).toBe(false);
		// Below everything else, the panel included.
		expect(screen.find("[data-test=posts-col] [data-test=status-strip]").exists()).toBe(false);

		const low = (await ready({ attendees: 190 })).screen;
		expect(low.find("[data-test=status-strip] [data-test=usage-warning]").text()).toMatch(/10 places left/i);
		const trouble = (await ready({ status: "reconnecting", attempt: 2 }, { connected: false })).screen;
		expect(trouble.find("[data-test=status-strip] [data-test=retry-now]").exists()).toBe(true);
	});

	it("keeps the main screen to the name, the posts, the composer and sharing", async () => {
		const { screen } = await ready({ files: "live" });
		for (const t of ["usage-row", "storage-note", "copy-host-link", "phone", "end-event", "delete-event", "leave-event", "expires", "live-files", "post-count"]) {
			expect(screen.find(`[data-test=${t}]`).exists(), t).toBe(false);
		}
		expect(screen.find("[data-test=qr]").exists()).toBe(true);
		expect(screen.find("[data-test=present]").exists()).toBe(true);
		expect(screen.find("[data-test=manage]").exists()).toBe(true);
	});

	it("opens Manage from the phone sheet too", async () => {
		stubResize(400, 800);
		const { screen } = await ready();
		await flushPromises();
		await screen.find("[data-test=open-panel]").trigger("click");
		await screen.find("[data-test=panel-sheet] [data-test=manage]").trigger("click");
		expect(screen.find("[data-test=panel-sheet]").exists()).toBe(false);
		expect(screen.find("[data-test=manage-sheet] [data-test=end-event]").exists()).toBe(true);
	});

	it("doesn't label every post as the host's on the host's own screen", async () => {
		const { screen } = await ready();
		timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "hello" }, "host", "Host");
		await flushPromises();
		expect(screen.find("[data-test=post] [data-test=sender]").exists()).toBe(false);
	});

	it("tells the host files are live only when a file is attached, and in Manage", async () => {
		const { screen } = await ready({ files: "live" });
		const input = screen.find("[data-test=file-input]");
		Object.defineProperty(input.element, "files", { value: [new File(["x"], "a.pdf")], configurable: true });
		await input.trigger("change");
		expect(screen.find("[data-test=file-note]").text()).toMatch(/live only/i);
		expect((await openManage(screen)).find("[data-test=live-files]").text()).toMatch(/live only/i);
		const stored = (await ready({ files: "stored" })).screen;
		expect((await openManage(stored)).find("[data-test=live-files]").exists()).toBe(false);
		expect((await ready({ files: "live" }, { host: false })).screen.find("[data-test=live-files]").exists()).toBe(false);
	});

	it("warns on the main screen only when posts or places are running out", async () => {
		expect((await ready({ attendees: 100 })).screen.find("[data-test=usage-warning]").exists()).toBe(false);
		expect((await ready({ attendees: 190 })).screen.find("[data-test=usage-warning]").text()).toMatch(/10 places left/i);
	});

	it("meters posts and people against the plan in 20 steps, and says storage use isn't reported", async () => {
		const { screen } = await ready({ attendees: 100 });
		await openManage(screen);
		const rows = screen.findAll("[data-test=usage-row]");
		expect(rows.map((r) => r.text())).toEqual([expect.stringMatching(/posts.*000\/500/i), expect.stringMatching(/connected.*100\/200/i)]);
		expect(rows[1]?.find("[role=meter]").attributes("aria-valuetext")).toBe("100 of 200");
		expect(rows[1]?.findAll(".meter span")).toHaveLength(20);
		expect(rows[1]?.findAll(".meter span.on")).toHaveLength(10);
		expect(screen.find("[data-test=storage-note]").text()).toMatch(/not reported/i);
	});

	it("ends the event only after confirming, with the real deletion date", async () => {
		const { screen, session } = await ready();
		await openManage(screen);
		await screen.find("[data-test=end-event]").trigger("click");
		expect(screen.find("[data-test=confirm]").text()).toMatch(/end the event\?.*deleted/i);
		await screen.find("[data-test=confirm-cancel]").trigger("click");
		expect(session.calls).not.toContain("end");

		await openManage(screen);
		await screen.find("[data-test=end-event]").trigger("click");
		await screen.find("[data-test=confirm-end]").trigger("click");
		expect(session.calls).toContain("end");
	});

	it("deletes the event only after confirming", async () => {
		const { screen, session } = await ready();
		await openManage(screen);
		await screen.find("[data-test=delete-event]").trigger("click");
		await screen.find("[data-test=confirm-cancel]").trigger("click");
		expect(session.calls).not.toContain("delete");

		await openManage(screen);
		await screen.find("[data-test=delete-event]").trigger("click");
		await screen.find("[data-test=confirm-delete]").trigger("click");
		expect(session.calls).toContain("delete");
	});

	it("hides End once ended, but keeps Delete", async () => {
		const { screen } = await ready({ event: "ended" });
		await openManage(screen);
		expect(screen.find("[data-test=end-event]").exists()).toBe(false);
		expect(screen.find("[data-test=delete-event]").exists()).toBe(true);
	});

	it("keeps End and Delete visible but disabled while reconnecting", async () => {
		const { screen, session } = await ready({ status: "reconnecting" }, { connected: false });
		await openManage(screen);
		await screen.find("[data-test=end-event]").trigger("click");
		expect(screen.find("[data-test=confirm]").exists()).toBe(false);
		expect(session.calls).not.toContain("end");
	});

	it("emits leave", async () => {
		const { screen } = await ready();
		await openManage(screen);
		await screen.find("[data-test=leave-event]").trigger("click");
		expect(screen.emitted("leave")).toHaveLength(1);
	});

	it("opens settings from a labelled button at the bottom of the panel, not the header", async () => {
		const { screen } = await ready();
		expect(screen.find("header [data-test=settings]").exists()).toBe(false);
		const btn = screen.find("aside.panel [data-test=settings]");
		expect(btn.text()).toBe("Settings");
		await btn.trigger("click");
		expect(screen.emitted("settings")).toHaveLength(1);
	});

	it("opens settings from the phone's Event sheet", async () => {
		stubResize(400, 800);
		const { screen } = await ready();
		await flushPromises();
		expect(screen.find("[data-test=settings]").exists()).toBe(false);
		await screen.find("[data-test=open-panel]").trigger("click");
		await screen.find("[data-test=panel-sheet] [data-test=settings]").trigger("click");
		expect(screen.emitted("settings")).toHaveLength(1);
	});

	it("posts from the composer as your own entry, newest first", async () => {
		const { screen, session } = await ready();
		const empty = screen.find("[data-test=empty]");
		expect(empty.element.tagName).toBe("P");
		expect(empty.text()).toBe("Post below. Everyone who joins sees it.");
		await screen.find("[data-test=composer-text]").setValue("Slides are up");
		await screen.find("[data-test=composer]").trigger("submit");
		await flushPromises();

		expect(session.sent).toHaveLength(1);
		expect(timeline.items[0]).toMatchObject({ from: "me" });
		expect(timeline.items[0]?.delivery?.[EVENT_PEER]?.state).toBe("sent");
		expect(screen.findAll("[data-test=post]")).toHaveLength(1);
		await openManage(screen);
		expect(screen.find("[data-test=usage-row]").text()).toMatch(/001\/500/);
	});

	it("presents with P, showing the attendee QR and never the host link", async () => {
		const { screen } = await ready();
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "p" }));
		await flushPromises();

		const presenter = screen.find("[data-test=presenter]");
		expect(presenter.exists()).toBe(true);
		expect(presenter.html()).not.toContain(hostLink.hostToken);
		expect(presenter.find("[data-test=presenter-cta]").text()).toBe("Scan to get everything I share");
		expect(presenter.find("[data-test=presenter-count]").text()).toMatch(/3\s*connected/);
		expect(presenter.find("[data-test=presenter-host]").exists()).toBe(false);

		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
		await flushPromises();
		expect(screen.find("[data-test=presenter]").exists()).toBe(false);
	});

	it("says 0 connected on the projector, and doesn't show posts there", async () => {
		const { screen } = await ready({ attendees: 0 });
		timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "# Agenda\nmore" }, "host", "Host");
		await screen.find("[data-test=present]").trigger("click");
		expect(screen.find("[data-test=presenter-count]").text()).toMatch(/^0\s*connected/);
		expect(screen.find("[data-test=presenter]").text()).not.toContain("Agenda");
	});

	it("shows the host link QR for a phone only after a warning", async () => {
		const { screen } = await ready();
		await openManage(screen);
		await screen.find("[data-test=phone]").trigger("click");
		expect(screen.find("[data-test=phone-qr]").exists()).toBe(false);
		await screen.find("[data-test=phone-reveal]").trigger("click");
		expect(screen.find("[data-test=phone-qr]").exists()).toBe(true);
		expect(screen.find("[data-test=phone-left]").text()).toBe("01:00");
		expect(screen.find("[data-test=phone-dialog] [role=meter]").attributes("aria-valuenow")).toBe("60");
	});
});

describe("EventScreen attendee", () => {
	it("shows attendees no host tools", async () => {
		const { screen } = await ready({}, { host: false });
		await flushPromises();
		expect(screen.find("[data-test=qr]").exists()).toBe(false);
		expect(screen.find("[data-test=attendee-link]").exists()).toBe(false);
		expect(screen.find("[data-test=composer]").exists()).toBe(false);
		expect(screen.find("[data-test=end-event]").exists()).toBe(false);
		expect(screen.find("[data-test=delete-event]").exists()).toBe(false);
	});

	it.each([390, 1200])("shows the board as a thin strip at %ipx", async (w) => {
		stubResize(w, 800);
		const { screen } = await ready({}, { host: false });
		await flushPromises();
		expect(screen.find("[data-test=event-stage]").classes()).toContain("v-line");
	});

	it("tells attendees when posts can't be opened with their link", async () => {
		expect((await ready({}, { host: false })).screen.find("[data-test=unreadable]").exists()).toBe(false);
		const { screen } = await ready({}, { host: false, unreadable: 2 });
		const alert = screen.find("[data-test=unreadable]");
		expect(alert.attributes("role")).toBe("alert");
		expect(alert.text()).toMatch(/2 posts couldn't be opened.*full link/i);
	});

	it("says why a deleted event ended", async () => {
		const { screen } = await ready({ event: "expired", endReason: "taken-down" }, { host: false });
		expect(screen.find("[data-test=end-reason]").text()).toMatch(/taken down/i);
		const host = (await ready({ status: "expired", event: "expired", endReason: "timed-out" })).screen;
		expect(host.find("[data-test=end-reason]").text()).toMatch(/time is up/i);
	});

	it("tells the host in words when nobody has joined yet, rather than a 000 count", async () => {
		expect(status((await ready({ attendees: 0 })).screen)).toBe("Live No one has joined yet");
	});

	it("labels the host's Event button in sentence case, like Add device in a room", async () => {
		stubResize(400, 800);
		const { screen } = await ready();
		await flushPromises();
		expect(screen.find("[data-test=open-panel]").classes()).not.toContain("pd-caps");
	});

	it("says Live without a count when nobody else is connected", async () => {
		expect(status((await ready({ attendees: 0 }, { host: false })).screen)).toBe("Live");
	});

	it("offers a report link with only the event id, never the key", async () => {
		const { screen } = await ready({}, { host: false, reportEmail: "reports@pastedeck.example" });
		await screen.find("[data-test=event-menu]").trigger("click");
		const href = screen.find("[data-test=report-event]").attributes("href") ?? "";

		expect(href).toMatch(/^mailto:reports@pastedeck\.example\?subject=/);
		expect(decodeURIComponent(href)).toContain(hostLink.eventId);
		expect(href).not.toContain(hostLink.key);
		expect(screen.find("[data-test=acceptable-use]").attributes("href")).toBe("/acceptable-use.html");
	});

	it("has no report link when no address is set up", async () => {
		const { screen } = await ready({}, { host: false });
		await screen.find("[data-test=event-menu]").trigger("click");
		expect(screen.find("[data-test=report-event]").exists()).toBe(false);
		expect(screen.html()).not.toMatch(/report this event/i);
	});

	it("shows the attendee's status in the strip along the bottom, like the room and the host", async () => {
		const { screen } = await ready({ status: "reconnecting" }, { host: false });
		expect(screen.find("[data-test=status-strip] [data-test=event-status]").text()).toMatch(/reconnecting/i);
		expect(screen.find("[data-test=status-strip] [data-test=retry-now]").exists()).toBe(true);
		expect(screen.find(".top [data-test=event-status]").exists()).toBe(false);
	});

	it("opens settings from the attendee's menu, not a separate header button", async () => {
		const { screen } = await ready({}, { host: false });
		expect(screen.find("[data-test=settings]").exists()).toBe(false);
		await screen.find("[data-test=event-menu]").trigger("click");
		const item = screen.find("[data-test=settings]");
		expect(item.text()).toBe("Settings");
		await item.trigger("click");
		expect(screen.emitted("settings")).toHaveLength(1);
		expect(screen.find("[role=menu]").exists()).toBe(false);
	});

	it.each([true, false])("writes the event's name as typed, not in capitals (host: %s)", async (host) => {
		const { screen } = await ready({}, { host });
		expect(screen.find("[data-test=event-title]").classes()).not.toContain("pd-caps");
	});

	it("leaves from the menu", async () => {
		const { screen } = await ready({}, { host: false });
		await screen.find("[data-test=event-menu]").trigger("click");
		await screen.find("[data-test=leave-event]").trigger("click");
		expect(screen.emitted("leave")).toHaveLength(1);
	});

	it("lists the host's posts newest first", async () => {
		const { screen } = await ready({}, { host: false });
		expect(screen.find("[data-test=empty]").element.tagName).toBe("P");
		expect(screen.find("[data-test=empty]").text()).toBe("Nothing posted yet. New posts show up here.");
		timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "first" }, "host", "Host");
		timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "second" }, "host", "Host");
		await flushPromises();
		const posts = screen.findAll("[data-test=post]");
		expect(posts.map((p) => p.text())).toEqual([expect.stringContaining("second"), expect.stringContaining("first")]);
	});

	it("lists posted files and downloads on request", async () => {
		const { screen, session } = await ready({}, { host: false });
		const file: RemoteFile = {
			id: crypto.randomUUID(),
			kind: "file",
			name: "talk.pdf",
			mime: "application/pdf",
			size: 4 * 1024 * 1024,
			status: "missed",
			received: 0,
			file: { fileId: crypto.randomUUID(), prefix: "AAAAAAAAAAA", size: 4 * 1024 * 1024 },
			live: true,
			at: 1,
		};
		session.files.push(file, { ...file, id: crypto.randomUUID(), status: "waiting", live: false });
		await flushPromises();
		const [missed, waiting] = screen.findAll("[data-test=event-file]");
		expect(missed?.text()).toMatch(/shared live, not kept/i);
		await waiting?.find("[data-test=download-file]").trigger("click");
		expect(session.calls).toContain(`download:${session.files[1]?.id}`);
	});

	it("counts new posts in a pill when scrolled away, after the history is in", async () => {
		vi.useFakeTimers();
		try {
			const { screen } = mountScreen({}, { host: false });
			timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "history" }, "host", "Host");
			await vi.advanceTimersByTimeAsync(2000);
			const feed = screen.find(".feed");
			(feed.element as HTMLElement).scrollTop = 200;
			await feed.trigger("scroll");
			timeline.addReceived({ id: crypto.randomUUID(), live_paste: true, paste_type: "text", text_content: "new" }, "host", "Host");
			await vi.advanceTimersByTimeAsync(0);
			expect(screen.find("[data-test=new-posts]").text()).toMatch(/1 new post/);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("EventScreen named event", () => {
	const name = "gdg-ke-2027";
	const named = { ...hostLink, name };

	function mountNamed(host = true) {
		localStorage.setItem(savedKey(named.eventId), "1");
		const session = fakeEventSession({ host, connected: host });
		return mount(EventScreen, {
			props: { link: host ? named : { eventId: named.eventId, key: named.key, name }, session, timeline, origin: ORIGIN, reportEmail: "r@pastedeck.example" },
			attachTo: document.body,
		});
	}

	it("shows the name as words in the header", async () => {
		const screen = mountNamed();
		await flushPromises();

		expect(screen.find("[data-test=event-title]").text()).toBe("gdg ke 2027");
	});

	it("gives attendees the name link", async () => {
		const writeText = vi.fn(async () => {});
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		const screen = mountNamed();
		await flushPromises();

		await screen.find("[data-test=copy-attendee-link]").trigger("click");
		await flushPromises();

		expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/#e=gdg-ke-2027`);
	});

	it("shows the name on the projector", async () => {
		const screen = mountNamed();
		await flushPromises();

		await screen.find("[data-test=present]").trigger("click");
		await flushPromises();

		expect(screen.find("[data-test=presenter-name]").text()).toBe("gdg ke 2027");
	});

	it("shows attendees the name, and reports the event by its named route", async () => {
		const screen = mountNamed(false);
		await flushPromises();

		expect(screen.find("[data-test=event-title]").text()).toBe("gdg ke 2027");
		expect(decodeURIComponent(screen.find('a[href^="mailto:"]').attributes("href") ?? "")).toContain(`Event id: n/${named.eventId}`);
	});
});
