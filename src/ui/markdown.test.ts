import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import { renderMarkdown } from "./markdown";

function render(source: string) {
	return mount(defineComponent({ render: () => h("div", renderMarkdown(source)) }));
}

describe("renderMarkdown", () => {
	it("renders headings, lists, emphasis and code", () => {
		const html = render("# Title\n- **bold** and *em*\n- `x`\n1. one").html();
		expect(html).toContain("<h3>Title</h3>");
		expect(html).toContain("<strong>bold</strong>");
		expect(html).toContain("<em>em</em>");
		expect(html).toContain("<code>x</code>");
		expect(html).toContain("<ol>");
	});

	it("never turns text into elements", () => {
		const wrapper = render("<img src=x onerror=alert(1)> **hi**");
		expect(wrapper.find("img").exists()).toBe(false);
		expect(wrapper.text()).toContain("<img src=x onerror=alert(1)>");
	});

	it("links only to http(s) addresses, opened safely", () => {
		const wrapper = render("[ok](https://example.com) [bad](javascript:alert(1))");
		const links = wrapper.findAll("a");
		expect(links).toHaveLength(1);
		expect(links[0]!.attributes("href")).toBe("https://example.com/");
		expect(links[0]!.attributes("rel")).toBe("noopener noreferrer");
		expect(wrapper.text()).toContain("[bad](javascript:alert(1))");
	});
});
