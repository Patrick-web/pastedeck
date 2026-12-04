import { describe, expect, it } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach } from "vitest";
import WordInput from "./WordInput.vue";

enableAutoUnmount(afterEach);

/** Mount with v-model wired up, as a parent would. */
function setup(props: Record<string, unknown> = {}) {
	const wrapper = mount(WordInput, {
		props: {
			modelValue: [] as string[],
			label: "Join a room",
			"onUpdate:modelValue": (words: string[]) => wrapper.setProps({ modelValue: words }),
			...props,
		},
		attachTo: document.body,
	});
	return wrapper;
}

const draft = (wrapper: ReturnType<typeof setup>) => wrapper.find<HTMLInputElement>("[data-test=word-draft]");
const boxes = (wrapper: ReturnType<typeof setup>) => wrapper.findAll("[data-test=word]").map((w) => w.find(".text").text());
const value = (wrapper: ReturnType<typeof setup>) => wrapper.props("modelValue") as string[];

/** Type text the way a keyboard does: a keydown per key, an input event per character. */
async function type(wrapper: ReturnType<typeof setup>, text: string) {
	for (const key of text) {
		const input = draft(wrapper);
		const down = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true });
		input.element.dispatchEvent(down);
		if (!down.defaultPrevented) {
			input.element.value += key;
			await input.trigger("input");
		}
		await wrapper.vm.$nextTick();
	}
}

async function press(wrapper: ReturnType<typeof setup>, key: string) {
	await draft(wrapper).trigger("keydown", { key });
}

describe("WordInput", () => {
	it("breaks each word off into its own box on space, dash or Enter, keeping its capitals", async () => {
		const wrapper = setup();

		await type(wrapper, "GDG KE-2027");
		await press(wrapper, "Enter");

		expect(boxes(wrapper)).toEqual(["GDG", "KE", "2027"]);
		expect(draft(wrapper).element.value).toBe("");
		expect(value(wrapper)).toEqual(["GDG", "KE", "2027"]);
		expect(wrapper.emitted("submit")).toBeUndefined();
	});

	it("includes the word being typed in its value", async () => {
		const wrapper = setup();

		await type(wrapper, "maple riv");

		expect(value(wrapper)).toEqual(["maple", "riv"]);
	});

	it("submits on Enter in an empty box, or after the last word", async () => {
		const wrapper = setup();
		await type(wrapper, "maple ");
		await press(wrapper, "Enter");
		expect(wrapper.emitted("submit")).toHaveLength(1);

		const full = setup({ max: 2 });
		await type(full, "a b");
		await press(full, "Enter");
		expect(value(full)).toEqual(["a", "b"]);
		expect(full.emitted("submit")).toHaveLength(1);
	});

	it("takes no more than max words", async () => {
		const wrapper = setup({ max: 2 });

		await type(wrapper, "a b c");

		expect(value(wrapper)).toEqual(["a", "b"]);
		expect(draft(wrapper).element.value).toBe("");
	});

	it("says so when words were left out, and stops saying it once there is room", async () => {
		const wrapper = setup({ max: 2 });
		expect(wrapper.find("[data-test=words-dropped]").exists()).toBe(false);

		await type(wrapper, "a b c");
		const note = wrapper.find("[data-test=words-dropped]");
		expect(note.text()).toMatch(/2 words at most/i);
		expect(note.attributes("role")).toBe("status");

		await press(wrapper, "Backspace");
		expect(wrapper.find("[data-test=words-dropped]").exists()).toBe(false);
	});

	it("says so when a pasted name had too many words", async () => {
		const wrapper = setup({ max: 3 });
		await draft(wrapper).trigger("paste", { clipboardData: { getData: () => "one two three four five" } });

		expect(value(wrapper)).toEqual(["one", "two", "three"]);
		expect(wrapper.find("[data-test=words-dropped]").text()).toMatch(/3 words at most/i);
	});

	it("moves between words with the arrow keys", async () => {
		const wrapper = setup();
		await type(wrapper, "a b c ");

		// At the start of the box, Left goes into the word before, caret at its end.
		await press(wrapper, "ArrowLeft");
		expect(boxes(wrapper)).toEqual(["a", "b"]);
		expect(draft(wrapper).element.value).toBe("c");
		expect(draft(wrapper).element.selectionStart).toBe(1);

		draft(wrapper).element.setSelectionRange(0, 0);
		await press(wrapper, "ArrowLeft");
		expect(boxes(wrapper)).toEqual(["a", "c"]);
		expect(draft(wrapper).element.value).toBe("b");

		// At the end of the word, Right goes into the next one, caret at its start.
		draft(wrapper).element.setSelectionRange(1, 1);
		await press(wrapper, "ArrowRight");
		expect(boxes(wrapper)).toEqual(["a", "b"]);
		expect(draft(wrapper).element.value).toBe("c");
		expect(draft(wrapper).element.selectionStart).toBe(0);
		expect(value(wrapper)).toEqual(["a", "b", "c"]);
	});

	it("leaves the arrow keys alone inside a word", async () => {
		const wrapper = setup();
		await type(wrapper, "a bc");
		draft(wrapper).element.setSelectionRange(1, 1);

		await press(wrapper, "ArrowLeft");
		await press(wrapper, "ArrowRight");

		expect(boxes(wrapper)).toEqual(["a"]);
		expect(draft(wrapper).element.value).toBe("bc");
	});

	it("goes back into the previous word on Backspace in an empty box", async () => {
		const wrapper = setup();
		await type(wrapper, "maple river ");

		await press(wrapper, "Backspace");

		expect(boxes(wrapper)).toEqual(["maple"]);
		expect(draft(wrapper).element.value).toBe("river");
		expect(value(wrapper)).toEqual(["maple", "river"]);
	});

	it("splits words that arrive in one go, as on-screen keyboards and autocomplete send them", async () => {
		const wrapper = setup();
		const input = draft(wrapper);

		input.element.value = "maple river ti";
		await input.trigger("input");

		expect(boxes(wrapper)).toEqual(["maple", "river"]);
		expect(draft(wrapper).element.value).toBe("ti");
	});

	it("fills every box from a pasted name, dashed name or full link", async () => {
		for (const [text, words] of [
			["GDG-KE-2027-SPEAKER1", ["GDG", "KE", "2027", "SPEAKER1"]],
			["maple river  tiger", ["maple", "river", "tiger"]],
			["https://pastedeck.example/#gdg-ke-caf%C3%A9", ["gdg", "ke", "café"]],
		] as const) {
			const wrapper = setup({ modelValue: ["old"] });
			await draft(wrapper).trigger("paste", { clipboardData: { getData: () => text } });
			expect(value(wrapper)).toEqual(words);
			expect(boxes(wrapper)).toEqual(words);
		}
	});

	it("lets you type over pre-filled words, or keep them with Enter", async () => {
		const keep = setup({ modelValue: ["maple", "river", "tiger", "cloud"] });
		expect(boxes(keep)).toEqual(["maple", "river", "tiger", "cloud"]);
		await press(keep, "Enter");
		expect(keep.emitted("submit")).toHaveLength(1);

		const replace = setup({ modelValue: ["maple", "river", "tiger", "cloud"] });
		await type(replace, "gdg");
		expect(value(replace)).toEqual(["gdg"]);
	});

	it("starts again when its value is replaced from outside (new random words)", async () => {
		const wrapper = setup({ modelValue: ["a", "b"] });

		await wrapper.setProps({ modelValue: ["c", "d", "e"] });

		expect(boxes(wrapper)).toEqual(["c", "d", "e"]);
	});

	it("edits a word you click", async () => {
		const wrapper = setup({ modelValue: ["maple", "river", "tiger"] });

		await wrapper.findAll("[data-test=word]")[1]!.trigger("click");

		expect(boxes(wrapper)).toEqual(["maple", "tiger"]);
		expect(draft(wrapper).element.value).toBe("river");
		expect(value(wrapper)).toEqual(["maple", "river", "tiger"]);
	});

	it("marks a word that isn't allowed, tersely", async () => {
		const wrapper = setup();

		await type(wrapper, "ok a#b ");

		const [ok, bad] = wrapper.findAll("[data-test=word]");
		expect(ok!.classes()).not.toContain("invalid");
		expect(bad!.classes()).toContain("invalid");
		expect(wrapper.find("[data-test=word-error]").text()).toMatch(/#/);
	});

	it("is one labelled group that reads out the whole name", async () => {
		const wrapper = setup({ modelValue: ["gdg", "ke"] });
		const group = wrapper.find("[role=group]");
		const labelId = group.attributes("aria-labelledby");

		expect(wrapper.find(`#${labelId}`).text()).toBe("Join a room");
		const described = draft(wrapper).attributes("aria-describedby")!;
		expect(wrapper.find(`#${described.split(" ")[0]}`).text()).toBe("gdg ke");
		expect(draft(wrapper).attributes("aria-label")).toBe("Word 3");
	});

	it("turns off autocorrect, autocapitalize and spellcheck", () => {
		const input = draft(setup());

		expect(input.attributes("autocapitalize")).toBe("none");
		expect(input.attributes("autocorrect")).toBe("off");
		expect(input.attributes("spellcheck")).toBe("false");
	});

	it("marks the whole name invalid when asked", () => {
		expect(draft(setup({ invalid: true })).attributes("aria-invalid")).toBe("true");
	});
});
