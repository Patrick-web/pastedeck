import { reactive } from "vue";

export interface SelectedItem {
	id: string;
	file: File;
	/** True when the file would take the total over the limit; it won't be sent. */
	skipped: boolean;
	/** Set only when the selection was created with `previews`. */
	previewUrl: string | null;
}

export interface Selection {
	/** In the order they were picked. */
	items: SelectedItem[];
	/** True when at least one item is skipped. */
	exceeded: boolean;
	/** Total size of the items that will be sent. */
	bytesToSend: number;
	add(files: Iterable<File> | ArrayLike<File>): void;
	remove(id: string): void;
	/** Removes every item and frees its preview. */
	clear(): void;
	filesToSend(): File[];
}

export interface PreviewUrls {
	create(file: File): string;
	revoke(url: string): void;
}

/**
 * The files a user has picked to send. One list is the single source of
 * truth: what is shown is what gets sent.
 *
 * Files are kept in the order they were picked. Any file that would take the
 * running total over `maxBytes` is marked `skipped` and isn't sent. Skips are
 * worked out again after every change, so removing a big file can make room
 * for one that was skipped.
 *
 * Pass `previews` (normally URL.createObjectURL and URL.revokeObjectURL) to
 * give each item a `previewUrl`. Previews are freed when their item is
 * removed or the selection is cleared.
 */
export function createSelection({
	maxBytes = Infinity,
	previews = null,
}: { maxBytes?: number; previews?: PreviewUrls | null } = {}): Selection {
	const selection: Selection = reactive({
		items: [],
		exceeded: false,
		bytesToSend: 0,

		add(files) {
			for (const file of Array.from(files)) {
				selection.items.push({
					id: crypto.randomUUID(),
					file,
					skipped: false,
					previewUrl: previews ? previews.create(file) : null,
				});
			}
			updateSkips();
		},

		remove(id) {
			const item = selection.items.find((i) => i.id === id);
			if (!item) return;
			freePreview(item);
			selection.items = selection.items.filter((i) => i.id !== id);
			updateSkips();
		},

		clear() {
			selection.items.forEach(freePreview);
			selection.items = [];
			updateSkips();
		},

		filesToSend() {
			return selection.items.filter((item) => !item.skipped).map((item) => item.file);
		},
	});

	function freePreview(item: SelectedItem) {
		if (previews && item.previewUrl) previews.revoke(item.previewUrl);
	}

	function updateSkips() {
		let total = 0;
		for (const item of selection.items) {
			item.skipped = total + item.file.size > maxBytes;
			if (!item.skipped) total += item.file.size;
		}
		selection.bytesToSend = total;
		selection.exceeded = selection.items.some((item) => item.skipped);
	}

	return selection;
}
