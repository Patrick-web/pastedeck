/**
 * PDF pages drawn into canvases with pdf.js. This module is only ever loaded with `import()`,
 * so pdf.js (and its worker) download the first time a PDF is shown, not before.
 * Pages are only drawn to canvases: no text layer, no links, no forms, and the PDF's scripts
 * never run (scripting is a pdf.js viewer feature this doesn't load).
 */
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfDoc {
	/** How many pages it has. */
	readonly pages: number;
	/**
	 * Draw page `page` (from 1) at `width` CSS pixels wide, or smaller so it is at most
	 * `maxHeight` tall. A canvas still being drawn is stopped and drawn again.
	 */
	draw(page: number, canvas: HTMLCanvasElement, width: number, maxHeight?: number): Promise<void>;
	/** Let go of the document. */
	close(): void;
}

/** What each canvas is being drawn with, so a newer draw can stop it. */
const drawing = new WeakMap<HTMLCanvasElement, RenderTask>();

export async function openPdf(data: ArrayBuffer): Promise<PdfDoc> {
	const loading = getDocument({ data, enableXfa: false });
	const pdf: PDFDocumentProxy = await loading.promise;
	return {
		pages: pdf.numPages,
		async draw(number, canvas, width, maxHeight = Infinity) {
			const page = await pdf.getPage(number);
			const base = page.getViewport({ scale: 1 });
			const dpr = Math.min(2, window.devicePixelRatio || 1);
			const scale = Math.min(width / base.width, maxHeight / base.height);
			const viewport = page.getViewport({ scale: scale * dpr });
			drawing.get(canvas)?.cancel();
			canvas.width = Math.floor(viewport.width);
			canvas.height = Math.floor(viewport.height);
			canvas.style.width = `${Math.floor(base.width * scale)}px`;
			const task = page.render({ canvas, viewport });
			drawing.set(canvas, task);
			try {
				await task.promise;
			} catch (error) {
				// Stopped by a newer draw of the same canvas: that one finishes the job.
				if ((error as { name?: string } | null)?.name !== "RenderingCancelledException") throw error;
			} finally {
				if (drawing.get(canvas) === task) drawing.delete(canvas);
			}
		},
		close() {
			// Ends the document and its worker side.
			void loading.destroy();
		},
	};
}
