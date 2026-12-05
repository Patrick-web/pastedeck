import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import FilePreview from "./FilePreview.vue";

const pdf = vi.hoisted(() => ({ pages: 7, drawn: [] as Array<{ page: number; width: number }>, closed: 0 }));
vi.mock("./pdf", () => ({
	openPdf: vi.fn(async () => ({
		pages: pdf.pages,
		draw: vi.fn(async (page: number, _canvas: HTMLCanvasElement, width: number) => void pdf.drawn.push({ page, width })),
		close: () => void pdf.closed++,
	})),
}));

function serveBytes(bytes: Uint8Array<ArrayBuffer> | string) {
	vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob([bytes]) })));
}
function serve(text: string) {
	vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob([text]) })));
}
const show = (name: string, mime = "", size = 100) =>
	mount(FilePreview, { props: { url: "blob:x", name, mime, size } });

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = "";
});

describe("FilePreview", () => {
	it("plays a video in place", () => {
		const video = show("trip.mp4", "video/mp4").find("video");
		expect(video.attributes("src")).toBe("blob:x");
		expect(video.attributes("controls")).toBeDefined();
		expect(video.attributes("preload")).toBe("metadata");
	});

	it("plays audio in place", () => {
		expect(show("song.mp3", "audio/mpeg").find("audio").attributes("src")).toBe("blob:x");
	});

	it("shows the first lines of a code file, highlighted, and the rest on request", async () => {
		serve(Array.from({ length: 60 }, (_, i) => `const line${i} = ${i};`).join("\n"));
		const wrapper = show("main.ts");
		await vi.waitFor(() => expect(wrapper.find("[data-test=preview-code]").exists()).toBe(true));
		const code = () => wrapper.find("[data-test=preview-code] code").text();
		expect(code()).toContain("line39");
		expect(code()).not.toContain("line40");
		await wrapper.find("[data-test=preview-more]").trigger("click");
		expect(code()).toContain("line59");
	});

	it("shows the start of a text file", async () => {
		serve("first\nsecond");
		const wrapper = show("notes.txt", "text/plain");
		await vi.waitFor(() => expect(wrapper.find("[data-test=preview-text]").exists()).toBe(true));
		expect(wrapper.find("[data-test=preview-text]").text()).toBe("first\nsecond");
		expect(wrapper.find("[data-test=preview-more]").exists()).toBe(false);
	});

	it("shows a CSV as a table", async () => {
		serve("name,age\nAmy,30\nBo,41");
		const wrapper = show("people.csv", "text/csv");
		await vi.waitFor(() => expect(wrapper.find("[data-test=preview-table]").exists()).toBe(true));
		const cells = wrapper.findAll("[data-test=preview-table] tr").map((r) => r.findAll("th,td").map((c) => c.text()));
		expect(cells).toEqual([["name", "age"], ["Amy", "30"], ["Bo", "41"]]);
	});

	it("shows nothing for kinds it can't preview", () => {
		expect(show("setup.exe").find("[data-test=file-preview]").exists()).toBe(false);
	});

	it("doesn't read a text file bigger than it would show", async () => {
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		show("huge.log", "text/plain", 200 * 1024 * 1024);
		await flushPromises();
		expect(fetch).not.toHaveBeenCalled();
	});

	describe("PDF", () => {
		/** Mount a PDF preview in a card `width` px wide. */
		async function showPdf(pages: number, width = 600) {
			pdf.pages = pages;
			pdf.drawn = [];
			pdf.closed = 0;
			vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
			serveBytes("%PDF-1.7");
			const wrapper = mount(FilePreview, { props: { url: "blob:x", name: "paper.pdf", mime: "application/pdf", size: 100 }, attachTo: document.body });
			await vi.waitFor(() => expect(wrapper.find("[data-test=preview-pages]").exists()).toBe(true));
			await flushPromises();
			return wrapper;
		}
		const viewer = () => document.querySelector("[data-test=pdf-viewer]");
		afterEach(() => vi.restoreAllMocks());

		it("shows as many pages as fill the card, and how many there are", async () => {
			const wrapper = await showPdf(20, 600);
			expect(wrapper.findAll("[data-test=pdf-page]")).toHaveLength(4);
			expect(pdf.drawn.map((d) => d.page)).toEqual([1, 2, 3, 4]);
			expect(pdf.drawn.every((d) => d.width === 144)).toBe(true);
			expect(wrapper.find("[data-test=pdf-pages]").classes()).not.toContain("few");
			expect(wrapper.find("[data-test=preview-pages]").text()).toBe("20 pages");
		});

		it("centres the pages of a short PDF", async () => {
			const wrapper = await showPdf(2, 600);
			expect(wrapper.findAll("[data-test=pdf-page]")).toHaveLength(2);
			expect(wrapper.find("[data-test=pdf-pages]").classes()).toContain("few");
		});

		it("opens a page full screen when tapped, pages through, and closes with Escape", async () => {
			const wrapper = await showPdf(20, 600);
			await wrapper.findAll("[data-test=pdf-page]")[2]!.trigger("click");
			await flushPromises();
			expect(viewer()?.textContent).toContain("3 / 20");
			expect(pdf.drawn.at(-1)?.page).toBe(3);

			document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
			await flushPromises();
			expect(viewer()?.textContent).toContain("4 / 20");
			expect(pdf.drawn.at(-1)?.page).toBe(4);

			(document.querySelector("[data-test=pdf-prev]") as HTMLButtonElement).click();
			await flushPromises();
			expect(viewer()?.textContent).toContain("3 / 20");

			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
			await flushPromises();
			expect(viewer()).toBeNull();
		});

		it("lets go of the PDF when the card goes", async () => {
			const wrapper = await showPdf(3);
			wrapper.unmount();
			expect(pdf.closed).toBe(1);
		});
	});

	it("lists what's inside a zip", async () => {
		// An empty zip: just the end record.
		const end = new Uint8Array(22);
		new DataView(end.buffer).setUint32(0, 0x06054b50, true);
		serveBytes(end);
		const wrapper = show("backup.zip", "application/zip");
		await vi.waitFor(() => expect(wrapper.find("[data-test=preview-zip]").exists()).toBe(true));
		expect(wrapper.find("[data-test=preview-zip]").text()).toContain("Empty");
	});

	it("draws an SVG only as an image, from a copy typed as SVG", async () => {
		serveBytes("<svg xmlns='http://www.w3.org/2000/svg'/>");
		const made: Blob[] = [];
		URL.createObjectURL = vi.fn((b: Blob) => (made.push(b), "blob:svg"));
		URL.revokeObjectURL = vi.fn();
		const wrapper = show("logo.svg", "image/svg+xml");
		await vi.waitFor(() => expect(wrapper.find("img").exists()).toBe(true));
		expect(wrapper.find("img").attributes("src")).toBe("blob:svg");
		expect(made[0]!.type).toBe("image/svg+xml");
		wrapper.unmount();
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:svg");
	});

	it("leaves out a font preview where fonts can't be loaded", () => {
		expect(show("Inter.woff2").find("[data-test=preview-font]").exists()).toBe(false);
	});
});
