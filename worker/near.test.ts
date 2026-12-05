import { describe, expect, it } from "vitest";
import { neighbourhoodId, networkOf } from "./near";
import { isEventId } from "../shared/eventIds";

describe("networkOf", () => {
	it("keeps an IPv4 address whole, also when written as IPv6", () => {
		expect(networkOf("203.0.113.7")).toBe("v4:203.0.113.7");
		expect(networkOf("::ffff:203.0.113.7")).toBe("v4:203.0.113.7");
		expect(networkOf(" 203.0.113.7 ")).toBe("v4:203.0.113.7");
	});

	it("cuts an IPv6 address to its /64, the network a home router hands out", () => {
		expect(networkOf("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("v6:2001:db8:1:2");
		expect(networkOf("2001:0DB8:0001:0002::1")).toBe("v6:2001:db8:1:2");
		expect(networkOf("2001:db8::1")).toBe("v6:2001:db8:0:0");
		expect(networkOf("::1")).toBe("v6:0:0:0:0");
	});

	it("puts two devices in one /64 together, and other /64s apart", () => {
		expect(networkOf("2001:db8:1:2::10")).toBe(networkOf("2001:db8:1:2:ffff::20"));
		expect(networkOf("2001:db8:1:2::10")).not.toBe(networkOf("2001:db8:1:3::10"));
	});

	it("rejects what isn't an address", () => {
		for (const junk of ["", "unknown", "1.2.3", "1.2.3.256", "1.2.3.4.5", "2001:db8::1::2", "2001:db8:zz::1", "1:2:3:4:5:6:7:8:9"]) {
			expect(networkOf(junk), junk).toBeNull();
		}
	});
});

describe("neighbourhoodId", () => {
	it("is a room-shaped id, the same for one network and salt", async () => {
		const a = await neighbourhoodId("v4:203.0.113.7", "salt");
		expect(isEventId(a)).toBe(true);
		expect(await neighbourhoodId("v4:203.0.113.7", "salt")).toBe(a);
	});

	it("differs for another network or another salt", async () => {
		const a = await neighbourhoodId("v4:203.0.113.7", "salt");
		expect(await neighbourhoodId("v4:203.0.113.8", "salt")).not.toBe(a);
		expect(await neighbourhoodId("v4:203.0.113.7", "pepper")).not.toBe(a);
	});

	it("doesn't contain the address", async () => {
		expect(await neighbourhoodId("v4:203.0.113.7", "salt")).not.toContain("203");
	});
});
