import { describe, expect, it } from "vitest";
import { defineComponent, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import { highlightjs } from "./highlight";
import directiveSource from "./highlight.ts?raw";

const CodeBlock = defineComponent({
	directives: { highlightjs },
	props: { code: { type: String, required: true } },
	template: `<pre v-highlightjs><code>{{ code }}</code></pre>`,
});

const tokens = (el: Element) => el.querySelectorAll("code [class^=hljs-]").length;

describe("v-highlightjs", () => {
	it("tells common languages apart", async () => {
		const { default: hljs } = await import("./languages");
		const guess = (code: string) => hljs.highlightAuto(code).language;
		expect(guess('def greet(name):\n    """Say hello."""\n    return f"Hello, {name}"\n')).toBe("python");
		expect(guess("package main\nimport \"fmt\"\nfunc main() {\n\tfmt.Println(\"hi\")\n}")).toBe("go");
		expect(guess("fn main() {\n    let mut v: Vec<i32> = Vec::new();\n    println!(\"{:?}\", v);\n}")).toBe("rust");
		expect(guess("{\n  \"name\": \"pastedeck\",\n  \"version\": 2\n}")).toBe("json");
		expect(guess("SELECT id, name FROM users WHERE created_at > NOW() - INTERVAL '1 day' ORDER BY id;")).toBe("sql");
	});

	it("highlights code once the highlighter has loaded", async () => {
		const wrapper = mount(CodeBlock, { props: { code: "function add(a, b) {\n  return a + b;\n}" } });

		await expect.poll(() => tokens(wrapper.element)).toBeGreaterThan(0);
		expect(wrapper.find("code").text()).toBe("function add(a, b) {\n  return a + b;\n}");
	});

	it("highlights again when the code changes", async () => {
		const code = ref("let x = 1;");
		const wrapper = mount(defineComponent({ components: { CodeBlock }, setup: () => ({ code }), template: `<CodeBlock :code="code" />` }));
		await expect.poll(() => tokens(wrapper.element)).toBeGreaterThan(0);

		code.value = "def greet(name):\n    return f'hi {name}'";
		await nextTick();

		await expect.poll(() => wrapper.find("code").text()).toContain("def greet");
		await expect.poll(() => tokens(wrapper.element)).toBeGreaterThan(0);
	});

	it("doesn't put highlight.js in the first download: it is imported only when needed", () => {
		expect(directiveSource).not.toMatch(/^\s*import\s(?!type\s)[^;]*["']highlight\.js/m);
		expect(directiveSource).not.toMatch(/^\s*import\s(?!type\s)[^;]*["']\.\/languages/m);
		expect(directiveSource).toMatch(/import\(\s*["']\.\/languages["']\s*\)/);
	});
});
