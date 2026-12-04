import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import EventStage from "./EventStage.vue";
import { stubResize } from "./testing";

beforeEach(() => stubResize());
afterEach(() => vi.unstubAllGlobals());

async function mountStage(p: Record<string, unknown>) {
	const stage = mount(EventStage, { props: { ...props, ...p } });
	await flushPromises();
	return stage;
}

const props = { capacity: 200, phase: "live" as const, attendees: 3, kept: 2 };

describe("EventStage", () => {
	it("draws one LED per seat, lit for each person connected", async () => {
		const stage = await mountStage({});
		expect(stage.findAll(".led")).toHaveLength(200);
		expect(stage.findAll(".led.on")).toHaveLength(3);
		expect(stage.find(".kept").text()).toBe("2");
	});

	it("describes the event for screen readers", async () => {
		const label = (await mountStage({ liveFiles: true })).attributes("aria-label");
		expect(label).toMatch(/2 posts kept/);
		expect(label).toMatch(/3 people connected/);
		expect(label).toMatch(/live and aren’t kept/);
	});

	it("counts a stored file's upload in 8 MB parts", async () => {
		const MB = 1024 * 1024;
		const stage = await mountStage({ upload: { title: "talk.mp4", bytes: 9 * MB, total: 24 * MB, stored: true } });
		expect(stage.find("[data-test=stage-step]").text()).toBe("PART 2/3");
		expect(stage.findAll(".seg")).toHaveLength(3);
		expect(stage.findAll(".seg.lit")).toHaveLength(1);
	});

	it("shows a text post's progress as a percentage", async () => {
		const stage = await mountStage({ upload: { title: "hi", bytes: 0, total: 2, stored: false } });
		expect(stage.find("[data-test=stage-step]").text()).toBe("POSTING 0%");
	});

	it("says REFUSED when a post is refused", async () => {
		const stage = await mountStage({});
		await stage.setProps({ refusedKey: 1 });
		expect(stage.find("[data-test=stage-step]").text()).toBe("REFUSED");
	});

	it("turns everything off once deleted", async () => {
		const stage = await mountStage({ phase: "expired" });
		expect(stage.findAll(".led.on")).toHaveLength(0);
		expect(stage.find(".kept").exists()).toBe(false);
		expect(stage.attributes("aria-label")).toMatch(/deleted/i);
	});

	it("draws the line strip without grid, silkscreen or step word", async () => {
		const MB = 1024 * 1024;
		const stage = await mountStage({ variant: "line", upload: { title: "talk.mp4", bytes: 9 * MB, total: 24 * MB, stored: true } });
		expect(stage.classes()).toContain("v-line");
		expect(stage.find(".silk").exists()).toBe(false);
		expect(stage.find("[data-test=stage-step]").exists()).toBe(false);
		// The trace still steps while a post goes up.
		expect(stage.findAll(".seg.lit")).toHaveLength(1);
	});

	it("shows only the people connected on the line strip, not every empty seat", async () => {
		const stage = await mountStage({ variant: "line" });
		expect(stage.findAll(".led")).toHaveLength(3);
		expect(stage.findAll(".led.on")).toHaveLength(3);
		// No one yet: no LEDs and no wire out to them, rather than a lone empty square.
		const empty = await mountStage({ variant: "line", attendees: 0 });
		expect(empty.findAll(".led")).toHaveLength(0);
		expect(empty.find(".bus").exists()).toBe(false);
	});
});
