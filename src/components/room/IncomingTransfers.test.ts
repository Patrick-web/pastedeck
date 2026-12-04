import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import IncomingTransfers from "./IncomingTransfers.vue";
import type { Progress } from "../../transfer/receive";

const transfer = (over: Partial<Progress>): Progress => ({
	id: crypto.randomUUID(),
	name: "video.mp4",
	size: 1000,
	received: 0,
	done: false,
	failed: false,
	...over,
});

describe("IncomingTransfers", () => {
	it("shows each file that is arriving, with how far along it is", () => {
		const wrapper = mount(IncomingTransfers, {
			props: { transfers: [transfer({ received: 400 }), transfer({ name: "b.zip", failed: true })] },
		});

		const rows = wrapper.findAll("[data-test=incoming]");
		expect(rows[0]?.text()).toMatch(/video\.mp4.*40%/);
		expect(rows[0]?.find("progress").attributes("value")).toBe("400");
		expect(rows[1]?.text()).toMatch(/b\.zip.*didn't arrive/i);
	});

	it("says when a file stopped because the sending device disconnected", () => {
		const wrapper = mount(IncomingTransfers, { props: { transfers: [transfer({ failed: true, reason: "disconnected" })] } });

		expect(wrapper.find("[data-test=incoming]").text()).toMatch(/the sending device disconnected/i);
	});

	it("shows nothing when nothing is arriving", () => {
		expect(mount(IncomingTransfers, { props: { transfers: [] } }).find("[data-test=incoming]").exists()).toBe(false);
	});
});
