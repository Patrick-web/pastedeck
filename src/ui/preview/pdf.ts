/**
 * A PDF's first page, drawn into a canvas with pdf.js. This module is only ever loaded with
 * `import()`, so pdf.js (and its worker) download the first time a PDF is shown, not before.
 * Only page 1 is drawn to a canvas: no text layer, no links, no forms, and the PDF's scripts never run
 * (scripting is a pdf.js viewer feature this doesn't load).
 */
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Draws page 1 at `width` CSS pixels wide; returns the number of pages. */
export async function renderFirstPage(data: ArrayBuffer, canvas: HTMLCanvasElement, width: number): Promise<number> {
	const pdf = await getDocument({ data, enableXfa: false }).promise;
	try {
		const page = await pdf.getPage(1);
		const base = page.getViewport({ scale: 1 });
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const viewport = page.getViewport({ scale: (width / base.width) * dpr });
		canvas.width = Math.floor(viewport.width);
		canvas.height = Math.floor(viewport.height);
		await page.render({ canvas, viewport }).promise;
		return pdf.numPages;
	} finally {
		void pdf.cleanup();
	}
}
